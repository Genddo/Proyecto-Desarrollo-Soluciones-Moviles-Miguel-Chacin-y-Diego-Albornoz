
const { Op } = require('sequelize');

const {
  Trip,
  TripLink,
  StopRequest,
  Stop,
  Shift,
  User,
  Vehicle,
  Route,
  Line,
  VehicleIncident,
} = require('../models');

const GPS_DELAY_SECONDS = 60;

// Evalúa la antigüedad de la última ubicación
function gpsStatus(dateValue) {
  if (!dateValue) {
    return {
      estado: 'sin_ubicacion',
      segundos: null,
      mensaje: 'Sin ubicación registrada',
    };
  }

  const time = new Date(dateValue).getTime();

  if (!Number.isFinite(time)) {
    return {
      estado: 'sin_ubicacion',
      segundos: null,
      mensaje: 'Fecha GPS no válida',
    };
  }

  const seconds = Math.max(
    0,
    Math.floor((Date.now() - time) / 1000)
  );

  if (seconds > GPS_DELAY_SECONDS) {
    return {
      estado: 'atrasada',
      segundos: seconds,
      mensaje: 'Ubicación desactualizada',
    };
  }

  return {
    estado: 'actualizada',
    segundos: seconds,
    mensaje: 'Ubicación reciente',
  };
}

// Recupera las solicitudes pendientes del viaje
async function pendingStops(tripId) {
  const links = await TripLink.findAll({
    where: { id_viaje: tripId },
    attributes: ['id_vinculacion'],
  });

  const ids = links.map((link) => link.id_vinculacion);

  if (!ids.length) return [];

  const requests = await StopRequest.findAll({
    where: {
      id_vinculacion: { [Op.in]: ids },
      estado: { [Op.in]: ['enviada', 'proxima'] },
    },
    include: [
      {
        model: Stop,
        attributes: [
          'id_paradero',
          'codigo',
          'nombre',
        ],
        required: false,
      },
    ],
    order: [['fecha_hora', 'DESC']],
  });

  return requests.map((request) => {
    const item = request.get({ plain: true });
    const stop = item.Paradero ?? item.ParaderoParada ??
      request.Paradero ?? null;

    return {
      id_solicitud: item.id_solicitud,
      id_paradero: item.id_paradero,
      codigo: stop?.codigo ?? null,
      nombre: stop?.nombre ?? 'Paradero',
      estado: item.estado,
      fecha_hora: item.fecha_hora,
    };
  });
}

// Recupera incidencias del viaje y de su turno
async function incidentsForTrip(trip) {
  const conditions = [
    { id_viaje: trip.id_viaje },
  ];

  if (trip.id_turno) {
    conditions.push({ id_turno: trip.id_turno });
  }

  const incidents = await VehicleIncident.findAll({
    where: {
      id_vehiculo: trip.id_vehiculo,
      [Op.or]: conditions,
    },
    order: [['fecha_registro', 'DESC']],
    limit: 10,
  });

  return incidents.map((incident) => ({
    id_incidencia: incident.id_incidencia,
    tipo: incident.tipo,
    descripcion: incident.descripcion,
    estado_reportado: incident.estado_reportado,
    fecha_registro: incident.fecha_registro,
  }));
}

// Consulta únicamente viajes en circulación
async function getOperation() {
  const trips = await Trip.findAll({
    where: { estado: 'en_curso' },
    include: [
      {
        model: Vehicle,
        as: 'vehiculo',
        required: true,
      },
      {
        model: Route,
        as: 'recorrido',
        required: true,
        include: [
          {
            model: Line,
            as: 'linea',
            required: false,
          },
        ],
      },
      {
        model: Shift,
        as: 'turno',
        required: false,
        include: [
          {
            model: User,
            as: 'conductor',
            required: false,
            attributes: [
              'id_usuario',
              'nombre',
              'correo',
              'estado',
            ],
          },
        ],
      },
    ],
    order: [['id_viaje', 'DESC']],
  });

  const vehicles = await Promise.all(
    trips.map(async (trip) => {
      const item = trip.get({ plain: true });

      const latitude =
        item.ultima_latitud === null
          ? null
          : Number(item.ultima_latitud);

      const longitude =
        item.ultima_longitud === null
          ? null
          : Number(item.ultima_longitud);

      const hasLocation =
        latitude !== null &&
        longitude !== null &&
        Number.isFinite(latitude) &&
        Number.isFinite(longitude);

      const [solicitudes, incidencias] = await Promise.all([
        pendingStops(item.id_viaje),
        incidentsForTrip(item),
      ]);

      return {
        id_viaje: item.id_viaje,
        estado_viaje: item.estado,
        id_turno: item.id_turno,
        conductor: item.turno?.conductor ?? null,
        turno: item.turno
          ? {
              id_turno: item.turno.id_turno,
              fecha_turno: item.turno.fecha_turno,
              hora_inicio_plan:
                item.turno.hora_inicio_plan,
              hora_fin_plan:
                item.turno.hora_fin_plan,
              hora_inicio_real:
                item.turno.hora_inicio_real,
              estado_turno:
                item.turno.estado_turno,
              tolerancia_minutos:
                item.turno.tolerancia_minutos,
            }
          : null,
        vehiculo: {
          id_vehiculo: item.vehiculo.id_vehiculo,
          identificador: item.vehiculo.identificador,
          patente: item.vehiculo.patente,
          estado_operativo:
            item.vehiculo.estado_operativo,
        },
        linea: item.recorrido.linea
          ? {
              id_linea:
                item.recorrido.linea.id_linea,
              codigo: item.recorrido.linea.codigo,
              nombre: item.recorrido.linea.nombre,
              color: item.recorrido.linea.color,
            }
          : null,
        recorrido: {
          id_recorrido: item.recorrido.id_recorrido,
          sentido: item.recorrido.sentido,
        },
        ubicacion: {
          latitud: hasLocation ? latitude : null,
          longitud: hasLocation ? longitude : null,
          ultima_actualizacion:
            item.fecha_ultima_ubicacion,
          ...gpsStatus(item.fecha_ultima_ubicacion),
        },
        solicitudes_pendientes: solicitudes,
        incidencias,
      };
    })
  );

  return {
    fecha_consulta: new Date().toISOString(),
    ubicacion_simulada: true,
    umbral_gps_segundos: GPS_DELAY_SECONDS,
    resumen: {
      viajes_en_curso: vehicles.length,
      gps_actualizados: vehicles.filter(
        (item) =>
          item.ubicacion.estado === 'actualizada'
      ).length,
      gps_atrasados: vehicles.filter(
        (item) =>
          item.ubicacion.estado === 'atrasada'
      ).length,
      sin_ubicacion: vehicles.filter(
        (item) =>
          item.ubicacion.estado === 'sin_ubicacion'
      ).length,
      solicitudes_pendientes: vehicles.reduce(
        (total, item) =>
          total + item.solicitudes_pendientes.length,
        0
      ),
    },
    vehiculos: vehicles,
  };
}

module.exports = { getOperation };
