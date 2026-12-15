const {
  Trip,
  TripLocation,
  Vehicle,
  StopRequest,
  TripLink,
  RouteStop,
  Stop,
} = require('../models');

class TripService {
  // VEH-01: Inicia únicamente viajes que están planificados.
  async startTrip(id_viaje) {
    const trip = await Trip.findByPk(id_viaje);

    if (!trip) {
      throw new Error('El viaje especificado no existe.');
    }

    // Evita iniciar nuevamente viajes activos o finalizados.
    if (trip.estado === 'en_curso') {
      throw new Error(
        'Este viaje ya está en curso y no puede iniciarse nuevamente.'
      );
    }

    if (trip.estado === 'finalizado') {
      throw new Error(
        'Este viaje ya fue finalizado y no puede volver a iniciarse.'
      );
    }

    if (trip.estado !== 'planificado') {
      throw new Error(
        `No se puede iniciar un viaje con estado '${trip.estado}'.`
      );
    }

    // Comprueba que el vehículo esté disponible.
    const vehicle = await Vehicle.findByPk(trip.id_vehiculo);

    if (
      vehicle &&
      ['fuera_de_servicio', 'fuera_servicio'].includes(
        vehicle.estado_operativo
      )
    ) {
      throw new Error(
        'El vehículo está fuera de servicio y no puede iniciar nuevos viajes.'
      );
    }

    // Si aún no tiene coordenadas iniciales, parte en el primer paradero del recorrido.
    if (
      !Number.isFinite(Number(trip.ultima_latitud)) ||
      !Number.isFinite(Number(trip.ultima_longitud))
    ) {
      const firstRouteStop = await RouteStop.findOne({
        where: { id_recorrido: trip.id_recorrido },
        include: [
          {
            model: Stop,
            as: 'paradero',
            attributes: ['latitud', 'longitud'],
          },
        ],
        order: [['orden', 'ASC']],
      });

      const stopLat = Number(firstRouteStop?.paradero?.latitud);
      const stopLng = Number(firstRouteStop?.paradero?.longitud);

      if (Number.isFinite(stopLat) && Number.isFinite(stopLng)) {
        trip.ultima_latitud = stopLat;
        trip.ultima_longitud = stopLng;
        trip.fecha_ultima_ubicacion = new Date().toISOString();
      }
    }

    // Registra el inicio real del viaje.
    trip.estado = 'en_curso';
    trip.hora_inicio_real = new Date().toISOString();

    await trip.save();

    return trip;
  }

  // VEH-01: Actualiza la ubicación GPS de un viaje activo.
  async updateLocation(id_viaje, latitud, longitud) {
    const trip = await Trip.findByPk(id_viaje);

    if (!trip || trip.estado !== 'en_curso') {
      throw new Error(
        'El viaje no existe o no está en curso.'
      );
    }

    const fecha_hora = new Date().toISOString();

    // Mantiene la última posición conocida del vehículo.
    trip.ultima_latitud = latitud;
    trip.ultima_longitud = longitud;
    trip.fecha_ultima_ubicacion = fecha_hora;

    await trip.save();

    // Conserva el historial de ubicaciones GPS.
    await TripLocation.create({
      id_viaje,
      latitud,
      longitud,
      fecha_hora,
    });

    return {
      latitud,
      longitud,
      fecha_hora,
    };
  }

  // VEH-01: Finaliza únicamente viajes que están en curso.
  async endTrip(id_viaje) {
    const trip = await Trip.findByPk(id_viaje);

    if (!trip) {
      throw new Error('El viaje no existe.');
    }

    // Impide modificar la hora de término de viajes finalizados.
    if (trip.estado === 'finalizado') {
      throw new Error(
        'Este viaje ya fue finalizado anteriormente.'
      );
    }

    // Impide finalizar viajes que todavía no comienzan.
    if (trip.estado === 'planificado') {
      throw new Error(
        'No se puede finalizar un viaje que todavía no ha comenzado.'
      );
    }

    if (trip.estado !== 'en_curso') {
      throw new Error(
        `No se puede finalizar un viaje con estado '${trip.estado}'.`
      );
    }

    // Registra el término real del viaje.
    trip.estado = 'finalizado';
    trip.hora_fin_real = new Date().toISOString();

    await trip.save();

    return trip;
  }

  // VEH-02: Obtiene las solicitudes de parada pendientes.
  async getPendingStopAlerts(id_viaje) {
    const trip = await Trip.findByPk(id_viaje);

    if (!trip) {
      throw new Error('Viaje no encontrado.');
    }

    // Recupera solicitudes asociadas a vinculaciones activas.
    const alerts = await StopRequest.findAll({
      include: [
        {
          model: TripLink,
          where: {
            id_viaje,
            activa: 1,
          },
          attributes: [],
        },
      ],
      where: {
        estado: ['enviada', 'proxima'],
      },
    });

    // Agrupa las solicitudes por paradero.
    const stopCounts = {};

    alerts.forEach((request) => {
      const paraderoId = request.id_paradero;

      if (!stopCounts[paraderoId]) {
        stopCounts[paraderoId] = {
          id_paradero: paraderoId,
          total_solicitudes: 0,
        };
      }

      stopCounts[paraderoId].total_solicitudes += 1;
    });

    return Object.values(stopCounts);
  }
}

module.exports = new TripService();