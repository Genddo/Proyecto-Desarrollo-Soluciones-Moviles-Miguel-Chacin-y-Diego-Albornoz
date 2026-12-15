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

// Tiempo máximo sin ubicación antes de considerarla atrasada.
const STALE_LOCATION_MS = 30000;

// Calcula la distancia aproximada entre dos coordenadas.
function distanceMeters(lat1, lon1, lat2, lon2) {
  const values = [lat1, lon1, lat2, lon2].map(Number);

  if (values.some((n) => !Number.isFinite(n))) {
    return null;
  }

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

  const c = 2 * Math.atan2(
    Math.sqrt(a),
    Math.sqrt(1 - a)
  );

  return R * c;
}

class PassengerTripService {
  // Consulta la vinculación activa del pasajero si existe.
  async getActiveLink(id_usuario) {
    const passengerId = Number(id_usuario);
    if (!Number.isInteger(passengerId) || passengerId <= 0) {
      return null;
    }

    const activeLink = await TripLink.findOne({
      where: {
        id_usuario: passengerId,
        activa: 1,
      },
      order: [['id_vinculacion', 'DESC']],
    });

    if (!activeLink) {
      return null;
    }

    const trip = await Trip.findByPk(activeLink.id_viaje);
    if (!trip || trip.estado !== 'en_curso') {
      activeLink.activa = 0;
      activeLink.fecha_hora_fin = new Date().toISOString();
      await activeLink.save();
      return null;
    }

    const vehicle = Vehicle
      ? await Vehicle.findByPk(trip.id_vehiculo)
      : null;

    return {
      ...activeLink.toJSON(),
      codigo_vehiculo:
        vehicle?.identificador || `Viaje #${trip.id_viaje}`,
    };
  }

  // VIA-01: Vincula al pasajero únicamente con el vehículo solicitado.
  async linkToVehicle(data) {
    const {
      codigo_vehiculo,
      id_usuario,
      metodo_vinculacion,
    } = data;

    const vehicleCode = String(
      codigo_vehiculo || ''
    ).trim();

    if (!vehicleCode) {
      throw new Error(
        'Debes ingresar el código del vehículo.'
      );
    }

    const numericVehicleId = Number(vehicleCode);

    // Permite buscar por identificador, patente o ID.
    const searchConditions = [
      { identificador: vehicleCode },
      { patente: vehicleCode },
    ];

    if (
      vehicleCode !== '' &&
      Number.isInteger(numericVehicleId) &&
      numericVehicleId > 0
    ) {
      searchConditions.push({
        id_vehiculo: numericVehicleId,
      });
    }

    const vehicle = await Vehicle.findOne({
      where: {
        [Op.or]: searchConditions,
      },
    });

    if (!vehicle) {
      throw new Error(
        `El vehículo con código '${vehicleCode}' no existe en la base de datos.`
      );
    }

    // Busca exclusivamente viajes activos del vehículo indicado.
    const activeTrip = await Trip.findOne({
      where: {
        id_vehiculo: vehicle.id_vehiculo,
        estado: 'en_curso',
      },
      order: [['id_viaje', 'DESC']],
    });

    if (!activeTrip) {
      throw new Error(
        `El vehículo ${vehicle.identificador} no tiene un viaje en curso actualmente.`
      );
    }

    // Identifica al pasajero; los invitados pueden permanecer sin usuario.
    const passengerId =
      id_usuario !== null &&
      id_usuario !== undefined &&
      id_usuario !== ''
        ? Number(id_usuario)
        : null;

    if (
      passengerId !== null &&
      (!Number.isInteger(passengerId) || passengerId <= 0)
    ) {
      throw new Error(
        'El identificador del pasajero no es válido.'
      );
    }

    // VIA-01: Cada pasajero solo puede tener una vinculación activa a la vez.
    if (passengerId !== null) {
      const existingActiveLink = await TripLink.findOne({
        where: {
          id_usuario: passengerId,
          activa: 1,
        },
        order: [['id_vinculacion', 'DESC']],
      });

      if (existingActiveLink) {
        const existingTrip = await Trip.findByPk(
          existingActiveLink.id_viaje
        );
        if (existingTrip && existingTrip.estado === 'en_curso') {
          const existingVehicle = await Vehicle.findByPk(
            existingTrip.id_vehiculo
          );
          const currentBusLabel =
            existingVehicle?.identificador ||
            `viaje #${existingTrip.id_viaje}`;
          throw new Error(
            `Ya tienes una vinculación activa en ${currentBusLabel}. Debes desvincular el viaje actual antes de vincularte a otro vehículo.`
          );
        }

        await TripLink.update(
          {
            activa: 0,
            fecha_hora_fin: new Date().toISOString(),
          },
          {
            where: {
              id_vinculacion: existingActiveLink.id_vinculacion,
            },
          }
        );
      }
    }

    // Registra la vinculación con los campos reales del modelo.
    const tripLink = await TripLink.create({
      id_usuario: passengerId,
      id_viaje: activeTrip.id_viaje,
      metodo_vinculacion:
        metodo_vinculacion || 'QR',
      activa: 1,
      fecha_hora_inicio: new Date().toISOString(),
    });

    return {
      ...tripLink.toJSON(),
      codigo_vehiculo: vehicle.identificador,
      patente: vehicle.patente,
    };
  }

  // VIA-01: Finaliza/desvincula una vinculación activa del pasajero.
  async unlinkFromTrip(id_vinculacion) {
    const linkId = Number(id_vinculacion);
    if (!Number.isInteger(linkId) || linkId <= 0) {
      throw new Error('Identificador de vinculación no válido.');
    }

    const link = await TripLink.findByPk(linkId);
    if (!link) {
      throw new Error('Vinculación no encontrada.');
    }

    if (Number(link.activa) === 1) {
      link.activa = 0;
      link.fecha_hora_fin = new Date().toISOString();
      await link.save();
    }

    return {
      id_vinculacion: link.id_vinculacion,
      activa: 0,
      fecha_hora_fin: link.fecha_hora_fin,
    };
  }

  // VIA-02: Registra una solicitud digital de parada.
  async requestStop(data) {
    const { id_vinculacion, id_paradero } = data;

    const link = await TripLink.findByPk(id_vinculacion);

    if (!link || Number(link.activa) !== 1) {
      throw new Error(
        'La vinculación del pasajero no existe o ya no está activa.'
      );
    }

    // Evita solicitar paradas en un viaje que ya terminó.
    const trip = await Trip.findByPk(link.id_viaje);

    if (!trip || trip.estado !== 'en_curso') {
      throw new Error(
        'No puedes solicitar una parada porque el viaje ya no está en curso.'
      );
    }

    const stopId = Number(id_paradero);
    if (!Number.isInteger(stopId) || stopId <= 0) {
      throw new Error('Debes indicar un paradero válido.');
    }

    if (Stop) {
      const stopExists = await Stop.findByPk(stopId);
      if (!stopExists) {
        throw new Error(`El paradero #${stopId} no existe.`);
      }
    }

    // Evita solicitudes pendientes duplicadas.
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
      id_paradero: stopId,
      fecha_hora: new Date().toISOString(),
      estado: 'enviada',
      motivo_cierre: null,
    });

    return stopRequest;
  }

  // VIA-03: Consulta el seguimiento de una solicitud de parada.
  async getStopRequestStatus(id_vinculacion) {
    const link = await TripLink.findByPk(
      id_vinculacion
    );

    if (!link) {
      throw new Error(
        'Vinculación no encontrada.'
      );
    }

    const trip = await Trip.findByPk(
      link.id_viaje
    );

    if (!trip) {
      throw new Error(
        'Viaje asociado no encontrado.'
      );
    }

    const vehicle = Vehicle
      ? await Vehicle.findByPk(trip.id_vehiculo)
      : null;

    if (trip.estado === 'finalizado' && Number(link.activa) === 1) {
      link.activa = 0;
      link.fecha_hora_fin = new Date().toISOString();
      await link.save();
    }

    // Obtiene la última solicitud de esta vinculación.
    const requests = await StopRequest.findAll({
      where: { id_vinculacion },
      order: [['id_solicitud', 'DESC']],
      limit: 1,
    });

    const request = requests[0] || null;

    // Comprueba si el GPS dejó de actualizarse.
    let ubicacionAtrasada = false;
    let avisoUbicacion = null;

    if (trip.estado === 'en_curso') {
      if (!trip.fecha_ultima_ubicacion) {
        ubicacionAtrasada = true;
        avisoUbicacion =
          'Aún no se recibe ubicación GPS del vehículo. Mostrando último estado conocido.';
      } else {
        const lastMs = new Date(
          trip.fecha_ultima_ubicacion
        ).getTime();

        if (
          !Number.isNaN(lastMs) &&
          Date.now() - lastMs > STALE_LOCATION_MS
        ) {
          ubicacionAtrasada = true;
          avisoUbicacion =
            'Información de ubicación atrasada: no se ha actualizado recientemente la posición del vehículo.';
        }
      }
    }

    if (!request) {
      return {
        solicitud: null,
        id_vinculacion: link.id_vinculacion,
        vinculacion_activa: Number(link.activa) === 1,
        codigo_vehiculo: vehicle?.identificador || '',
        estado_viaje: trip.estado,
        ubicacion_atrasada: ubicacionAtrasada,
        aviso_ubicacion: avisoUbicacion,
        ultima_actualizacion:
          trip.fecha_ultima_ubicacion || null,
      };
    }

    const stop = Stop
      ? await Stop.findByPk(request.id_paradero)
      : null;

    // Obtiene los paraderos en orden dentro del recorrido.
    const routeStops = RouteStop
      ? await RouteStop.findAll({
          where: {
            id_recorrido: trip.id_recorrido,
          },
          order: [['orden', 'ASC']],
        })
      : [];

    // Identifica el paradero más cercano al vehículo.
    let currentStopIndex = -1;

    if (
      routeStops.length > 0 &&
      Stop &&
      trip.ultima_latitud !== null &&
      trip.ultima_longitud !== null &&
      Number.isFinite(Number(trip.ultima_latitud)) &&
      Number.isFinite(Number(trip.ultima_longitud))
    ) {
      let bestIdx = -1;
      let bestDist = Infinity;

      for (let i = 0; i < routeStops.length; i++) {
        const st = await Stop.findByPk(
          routeStops[i].id_paradero
        );

        if (!st) continue;

        const dist = distanceMeters(
          trip.ultima_latitud,
          trip.ultima_longitud,
          st.latitud,
          st.longitud
        );

        if (
          dist !== null &&
          dist < bestDist
        ) {
          bestDist = dist;
          bestIdx = i;
        }
      }

      if (
        bestIdx !== -1 &&
        bestDist <= 120
      ) {
        currentStopIndex = bestIdx;
      }
    }

    const targetIdx = routeStops.findIndex(
      (rs) =>
        Number(rs.id_paradero) ===
        Number(request.id_paradero)
    );

    let nextEstado = request.estado;
    let nextMotivo = request.motivo_cierre;

    // Cierra solicitudes pendientes si el viaje terminó.
    if (
      trip.estado === 'finalizado' &&
      request.estado !== 'cerrada'
    ) {
      nextEstado = 'cerrada';
      nextMotivo =
        'Viaje finalizado antes de completar la solicitud';
    } else if (
      request.estado !== 'cerrada' &&
      targetIdx !== -1 &&
      currentStopIndex !== -1
    ) {
      if (currentStopIndex > targetIdx) {
        nextEstado = 'cerrada';
        nextMotivo =
          'El vehículo superó el paradero solicitado';
      } else if (
        targetIdx === currentStopIndex + 1
      ) {
        nextEstado = 'proxima';
        nextMotivo = null;
      } else {
        nextEstado = 'enviada';
        nextMotivo = null;
      }
    }

    if (
      nextEstado !== request.estado ||
      (
        nextMotivo &&
        nextMotivo !== request.motivo_cierre
      )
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
          stop?.nombre ||
          `Paradero #${request.id_paradero}`,
        orden_paradero:
          targetIdx !== -1
            ? routeStops[targetIdx].orden
            : null,
        fecha_hora: request.fecha_hora,
        estado: request.estado,
        motivo_cierre:
          request.motivo_cierre || null,
      },
      id_vinculacion: link.id_vinculacion,
      vinculacion_activa: Number(link.activa) === 1,
      codigo_vehiculo: vehicle?.identificador || '',
      estado_viaje: trip.estado,
      ubicacion_atrasada: ubicacionAtrasada,
      aviso_ubicacion: avisoUbicacion,
      ultima_actualizacion:
        trip.fecha_ultima_ubicacion || null,
    };
  }
}

module.exports = new PassengerTripService();