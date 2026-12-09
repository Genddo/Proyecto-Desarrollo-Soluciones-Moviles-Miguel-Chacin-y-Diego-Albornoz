const {
  Trip,
  TripLocation,
  Vehicle,
  StopRequest,
  TripLink,
  RouteStop,
  Stop,
} = require('../models');
const { Op } = require('sequelize');

// Tiempo máximo (en ms) sin nueva ubicación antes de marcar info atrasada
const STALE_LOCATION_MS = 30000;

// Calcula distancia aproximada en metros entre dos coordenadas (Haversine)
function distanceMeters(lat1, lon1, lat2, lon2) {
  const values = [lat1, lon1, lat2, lon2].map(Number);
  if (values.some((n) => !Number.isFinite(n))) return null;

  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(values[2] - values[0]);
  const dLon = toRad(values[3] - values[1]);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(values[0])) *
      Math.cos(toRad(values[2])) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

class PassengerTripService {
  // VIA-01: Vinculación del pasajero a un vehículo mediante código o QR
  async linkToVehicle(data) {
    const { codigo_vehiculo, id_usuario, metodo_vinculacion } = data;

    const vehicle = await Vehicle.findOne({
      where: {
        [Op.or]: [
          { identificador: codigo_vehiculo },
          { patente: codigo_vehiculo },
          ...(Number(codigo_vehiculo)
            ? [{ id_vehiculo: Number(codigo_vehiculo) }]
            : []),
        ],
      },
    });

    if (!vehicle) {
      throw new Error(
        `El vehículo con código '${codigo_vehiculo}' no existe en la base de datos.`
      );
    }

    // Buscar viaje en curso asignado a ese vehículo (con respaldo a cualquier viaje en curso)
    let activeTrip = await Trip.findOne({
      where: { id_vehiculo: vehicle.id_vehiculo, estado: 'en_curso' },
    });
    if (!activeTrip) {
      activeTrip = await Trip.findOne({ where: { estado: 'en_curso' } });
    }
    if (!activeTrip) {
      throw new Error('No hay ningún viaje en curso actualmente.');
    }

    // Desactivar vinculaciones previas activas de este usuario
    if (id_usuario) {
      await TripLink.update(
        { activa: 0 },
        { where: { id_usuario, activa: 1 } }
      );
    }

    const tripLink = await TripLink.create({
      id_usuario: id_usuario || 1,
      id_viaje: activeTrip.id_viaje,
      metodo_vinculacion: metodo_vinculacion || 'QR',
      activa: 1,
      fecha_vinculacion: new Date().toISOString(),
    });

    return tripLink;
  }

  // VIA-02: Selección de destino y solicitud digital de parada
  async requestStop(data) {
    const { id_vinculacion, id_paradero } = data;

    const link = await TripLink.findByPk(id_vinculacion);
    if (!link || link.activa !== 1) {
      throw new Error(
        'La vinculación del pasajero no existe o ya no está activa.'
      );
    }

    // Evitar solicitudes duplicadas abiertas para la misma vinculación
    const existingOpen = await StopRequest.findOne({
      where: {
        id_vinculacion,
        estado: ['enviada', 'proxima'],
      },
    });
    if (existingOpen) {
      throw new Error(
        'Ya tienes una solicitud de parada activa en este viaje.'
      );
    }

    const stopRequest = await StopRequest.create({
      id_vinculacion,
      id_paradero: Number(id_paradero),
      fecha_hora: new Date().toISOString(),
      estado: 'enviada',
      motivo_cierre: null,
    });

    return stopRequest;
  }

  // VIA-03: Evaluar y obtener el seguimiento de la solicitud de parada
  async getStopRequestStatus(id_vinculacion) {
    const link = await TripLink.findByPk(id_vinculacion);
    if (!link) {
      throw new Error('Vinculación no encontrada.');
    }

    const trip = await Trip.findByPk(link.id_viaje);
    if (!trip) {
      throw new Error('Viaje asociado no encontrado.');
    }

    // Buscar la última solicitud asociada a esta vinculación
    const requests = await StopRequest.findAll({
      where: { id_vinculacion },
      order: [['id_solicitud', 'DESC']],
      limit: 1,
    });

    const request = requests[0] || null;

    // Evaluar si la ubicación del viaje está atrasada
    let ubicacionAtrasada = false;
    let avisoUbicacion = null;
    if (trip.estado === 'en_curso') {
      if (!trip.fecha_ultima_ubicacion) {
        ubicacionAtrasada = true;
        avisoUbicacion =
          'Aún no se recibe ubicación GPS del vehículo. Mostrando último estado conocido.';
      } else {
        const lastMs = new Date(trip.fecha_ultima_ubicacion).getTime();
        if (!Number.isNaN(lastMs) && Date.now() - lastMs > STALE_LOCATION_MS) {
          ubicacionAtrasada = true;
          avisoUbicacion =
            'Información de ubicación atrasada: no se ha actualizado recientemente la posición del vehículo.';
        }
      }
    }

    if (!request) {
      return {
        solicitud: null,
        estado_viaje: trip.estado,
        ubicacion_atrasada: ubicacionAtrasada,
        aviso_ubicacion: avisoUbicacion,
        ultima_actualizacion: trip.fecha_ultima_ubicacion || null,
      };
    }

    const stop = Stop ? await Stop.findByPk(request.id_paradero) : null;

    // Obtener paraderos ordenados del recorrido del viaje
    const routeStops = RouteStop
      ? await RouteStop.findAll({
          where: { id_recorrido: trip.id_recorrido },
          order: [['orden', 'ASC']],
        })
      : [];

    // Determinar paradero más cercano a la ubicación actual del bus para estimar avance
    let currentStopIndex = -1;
    if (
      routeStops.length > 0 &&
      Stop &&
      Number.isFinite(Number(trip.ultima_latitud)) &&
      Number.isFinite(Number(trip.ultima_longitud))
    ) {
      let bestIdx = -1;
      let bestDist = Infinity;

      for (let i = 0; i < routeStops.length; i++) {
        const st = await Stop.findByPk(routeStops[i].id_paradero);
        if (!st) continue;
        const dist = distanceMeters(
          trip.ultima_latitud,
          trip.ultima_longitud,
          st.latitud,
          st.longitud
        );
        if (dist !== null && dist < bestDist) {
          bestDist = dist;
          bestIdx = i;
        }
      }

      // Consideramos que alcanzó/superó el paradero si está a <= 80m o es el más cercano
      if (bestIdx !== -1 && bestDist <= 120) {
        currentStopIndex = bestIdx;
      }
    }

    const targetIdx = routeStops.findIndex(
      (rs) => Number(rs.id_paradero) === Number(request.id_paradero)
    );

    let nextEstado = request.estado;
    let nextMotivo = request.motivo_cierre;

    // Si el viaje finalizó, cerrar solicitudes abiertas sin afirmar bajada confirmada
    if (trip.estado === 'finalizado' && request.estado !== 'cerrada') {
      nextEstado = 'cerrada';
      nextMotivo = 'Viaje finalizado antes de completar la solicitud';
    } else if (
      request.estado !== 'cerrada' &&
      targetIdx !== -1 &&
      currentStopIndex !== -1
    ) {
      if (currentStopIndex > targetIdx) {
        nextEstado = 'cerrada';
        nextMotivo = 'El vehículo superó el paradero solicitado';
      } else if (targetIdx === currentStopIndex + 1) {
        nextEstado = 'proxima';
        nextMotivo = null;
      } else {
        nextEstado = 'enviada';
        nextMotivo = null;
      }
    }

    if (
      nextEstado !== request.estado ||
      (nextMotivo && nextMotivo !== request.motivo_cierre)
    ) {
      request.estado = nextEstado;
      request.motivo_cierre = nextMotivo;
      await request.save();
    }

    return {
      solicitud: {
        id_solicitud: request.id_solicitud,
        id_vinculacion: request.id_vinculacion,
        id_paradero: request.id_paradero,
        codigo_paradero: stop?.codigo || '',
        nombre_paradero:
          stop?.nombre || `Paradero #${request.id_paradero}`,
        orden_paradero: targetIdx !== -1 ? routeStops[targetIdx].orden : null,
        fecha_hora: request.fecha_hora,
        estado: request.estado, // 'enviada' | 'proxima' | 'cerrada'
        motivo_cierre: request.motivo_cierre || null,
      },
      estado_viaje: trip.estado,
      ubicacion_atrasada: ubicacionAtrasada,
      aviso_ubicacion: avisoUbicacion,
      ultima_actualizacion: trip.fecha_ultima_ubicacion || null,
    };
  }
}

module.exports = new PassengerTripService();