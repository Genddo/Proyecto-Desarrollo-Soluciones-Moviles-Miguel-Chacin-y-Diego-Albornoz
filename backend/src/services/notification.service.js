const { Op } = require('sequelize');
const {
  Notification,
  TripLink,
  StopRequest,
  Trip,
  Route,
  Line,
  Stop,
  RouteStop,
  StopFavorite,
  VehicleIncident,
  Shift,
  Vehicle,
} = require('../models');

const GPS_STALE_MS = 25000;
const SHIFT_PROXIMITY_MS = 30 * 60000; // 30 minutos antes del inicio planificado

function parseShiftStartDate(fechaTurno, horaInicioPlan) {
  if (!horaInicioPlan) return null;
  if (horaInicioPlan.includes('T')) {
    const parsed = new Date(horaInicioPlan);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  const [hh, mm] = String(horaInicioPlan).split(':').map(Number);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return null;
  const base = fechaTurno ? new Date(`${fechaTurno}T00:00:00`) : new Date();
  base.setHours(hh, mm, 0, 0);
  return base;
}

class NotificationService {
  async createUniqueNotification(payload) {
    const [notif] = await Notification.findOrCreate({
      where: { event_key: payload.event_key },
      defaults: {
        ...payload,
        fecha_hora: payload.fecha_hora || new Date().toISOString(),
        leida: 0,
      },
    });
    return notif;
  }

  // NTF-01: Sincroniza y devuelve las notificaciones del pasajero (registrado o invitado)
  async getPassengerNotifications({ id_usuario = null, id_vinculacion = null }) {
    const nowIso = new Date().toISOString();

    const linkWhere = {};
    if (id_usuario && id_vinculacion) {
      linkWhere[Op.or] = [{ id_usuario }, { id_vinculacion }];
    } else if (id_usuario) {
      linkWhere.id_usuario = id_usuario;
    } else if (id_vinculacion) {
      linkWhere.id_vinculacion = id_vinculacion;
    }

    const links = Object.keys(linkWhere).length
      ? await TripLink.findAll({
          where: linkWhere,
          order: [['id_vinculacion', 'DESC']],
          limit: 5,
        })
      : [];

    for (const link of links) {
      const trip = await Trip.findByPk(link.id_viaje);
      if (!trip) continue;

      const route = trip.id_recorrido ? await Route.findByPk(trip.id_recorrido) : null;
      const line = route?.id_linea ? await Line.findByPk(route.id_linea) : null;

      const requests = await StopRequest.findAll({
        where: { id_vinculacion: link.id_vinculacion },
        order: [['id_solicitud', 'DESC']],
      });

      for (const req of requests) {
        const stop = await Stop.findByPk(req.id_paradero);
        const stopName = stop ? `${stop.codigo} - ${stop.nombre}` : `Paradero #${req.id_paradero}`;

        if (req.estado === 'proxima') {
          await this.createUniqueNotification({
            destinatario_tipo: 'pasajero',
            id_usuario: id_usuario || null,
            id_vinculacion: link.id_vinculacion,
            id_viaje: trip.id_viaje,
            id_linea: line?.id_linea || null,
            tipo_evento: 'parada_proxima',
            event_key: `ntf01:proxima:${req.id_solicitud}`,
            titulo: 'Tu paradero es el siguiente',
            descripcion: `Prepárate para descender en ${stopName}.`,
            fecha_hora: nowIso,
          });
        }

        if (
          trip.estado === 'finalizado' &&
          (req.estado !== 'cerrada' ||
            (req.motivo_cierre && req.motivo_cierre.toLowerCase().includes('viaje finalizado')))
        ) {
          await this.createUniqueNotification({
            destinatario_tipo: 'pasajero',
            id_usuario: id_usuario || null,
            id_vinculacion: link.id_vinculacion,
            id_viaje: trip.id_viaje,
            id_linea: line?.id_linea || null,
            tipo_evento: 'viaje_finalizado_anticipado',
            event_key: `ntf01:fin_anticipado:${trip.id_viaje}:${req.id_solicitud}`,
            titulo: 'Viaje finalizado antes de tu destino',
            descripcion: `El recorrido finalizó antes de alcanzar ${stopName}.`,
            fecha_hora: trip.hora_fin_real || nowIso,
          });
        }
      }

      if (link.activa === 1 || trip.estado === 'en_curso') {
        const incidents = await VehicleIncident.findAll({
          where: {
            [Op.or]: [{ id_viaje: trip.id_viaje }, { id_vehiculo: trip.id_vehiculo }],
          },
          order: [['id_incidencia', 'DESC']],
          limit: 5,
        });

        for (const inc of incidents) {
          await this.createUniqueNotification({
            destinatario_tipo: 'pasajero',
            id_usuario: id_usuario || null,
            id_vinculacion: link.id_vinculacion,
            id_viaje: trip.id_viaje,
            id_linea: line?.id_linea || null,
            tipo_evento: 'incidencia_recorrido',
            event_key: `ntf01:incidencia:${inc.id_incidencia}:link:${link.id_vinculacion}`,
            titulo: `Incidencia en ${line ? `${line.codigo} ${line.nombre}` : 'tu recorrido'}`,
            descripcion: inc.descripcion,
            fecha_hora: inc.fecha_registro || nowIso,
          });
        }
      }
    }

    if (id_usuario) {
      const favorites = await StopFavorite.findAll({
        where: { id_usuario },
      });

      if (favorites.length > 0) {
        const favStopIds = favorites.map((f) => f.id_paradero);
        const routeStops = await RouteStop.findAll({
          where: { id_paradero: favStopIds },
        });
        const routeIds = [...new Set(routeStops.map((rs) => rs.id_recorrido))];

        if (routeIds.length > 0) {
          const routes = await Route.findAll({
            where: { id_recorrido: routeIds },
          });
          const lineIds = [...new Set(routes.map((r) => r.id_linea))];

          const suspendedLines = await Line.findAll({
            where: {
              id_linea: lineIds,
              estado: 'suspendido',
            },
          });

          for (const sLine of suspendedLines) {
            await this.createUniqueNotification({
              destinatario_tipo: 'pasajero',
              id_usuario,
              id_vinculacion: null,
              id_viaje: null,
              id_linea: sLine.id_linea,
              tipo_evento: 'linea_favorita_suspendida',
              event_key: `ntf01:linea_suspendida:${id_usuario}:${sLine.id_linea}`,
              titulo: `Línea favorita ${sLine.codigo} suspendida`,
              descripcion: `La línea ${sLine.codigo} (${sLine.nombre}), que pasa por tus paraderos favoritos, se encuentra temporalmente suspendida.`,
              fecha_hora: nowIso,
            });
          }
        }
      }
    }

    const queryOr = [];
    if (id_usuario) queryOr.push({ id_usuario });
    if (id_vinculacion) queryOr.push({ id_vinculacion });

    if (queryOr.length === 0) return [];

    return Notification.findAll({
      where: {
        destinatario_tipo: 'pasajero',
        [Op.or]: queryOr,
      },
      order: [['fecha_hora', 'DESC'], ['id_notificacion', 'DESC']],
    });
  }

  // NTF-02: Sincroniza y devuelve las notificaciones del conductor
  async getDriverNotifications(id_conductor = 1) {
    const now = new Date();
    const nowIso = now.toISOString();

    const shifts = await Shift.findAll({
      where: { id_conductor },
      include: [
        { model: Vehicle, as: 'vehiculo' },
        { model: Route, as: 'recorrido' },
      ],
      order: [['id_turno', 'DESC']],
    });

    const vehicleIds = new Set();

    for (const shift of shifts) {
      if (shift.id_vehiculo) vehicleIds.add(shift.id_vehiculo);

      const vehicle = shift.vehiculo || (await Vehicle.findByPk(shift.id_vehiculo));
      const busLabel = vehicle?.identificador || `Vehículo #${shift.id_vehiculo}`;

      // 1. Proximidad de turno asignado
      const startDate = parseShiftStartDate(shift.fecha_turno, shift.hora_inicio_plan);
      if (shift.estado_turno === 'programado' && startDate) {
        const diffMs = startDate.getTime() - now.getTime();
        if (diffMs <= SHIFT_PROXIMITY_MS) {
          await this.createUniqueNotification({
            destinatario_tipo: 'conductor',
            id_usuario: id_conductor,
            id_viaje: null,
            id_linea: shift.recorrido?.id_linea || null,
            tipo_evento: 'proximidad_turno',
            event_key: `ntf02:proximidad_turno:${shift.id_turno}`,
            titulo: `Turno #${shift.id_turno} próximo a iniciar`,
            descripcion: `Horario planificado ${shift.hora_inicio_plan} - ${shift.hora_fin_plan} con ${busLabel}.`,
            fecha_hora: nowIso,
          });
        }
      }

      // 2. Cambios de asignación registrados en el turno
      if (shift.observacion_cumplimiento && shift.observacion_cumplimiento.toLowerCase().includes('asignacion')) {
        await this.createUniqueNotification({
          destinatario_tipo: 'conductor',
          id_usuario: id_conductor,
          id_viaje: null,
          id_linea: shift.recorrido?.id_linea || null,
          tipo_evento: 'cambio_asignacion',
          event_key: `ntf02:cambio_asignacion:${shift.id_turno}:${shift.observacion_cumplimiento}`,
          titulo: `Cambio de asignación en Turno #${shift.id_turno}`,
          descripcion: shift.observacion_cumplimiento,
          fecha_hora: nowIso,
        });
      }

      // 3. Estado del vehículo distinto de operativo
      const estadoOp = vehicle?.estado_operativo || shift.estado_vehiculo_recepcion || shift.estado_vehiculo_entrega;
      if (vehicle && estadoOp && estadoOp !== 'operativo') {
        await this.createUniqueNotification({
          destinatario_tipo: 'conductor',
          id_usuario: id_conductor,
          id_viaje: null,
          id_linea: shift.recorrido?.id_linea || null,
          tipo_evento: 'cambio_estado_vehiculo',
          event_key: `ntf02:estado_vehiculo:${vehicle.id_vehiculo}:${estadoOp}`,
          titulo: `Estado de ${busLabel}: ${estadoOp}`,
          descripcion:
            shift.observacion_cumplimiento ||
            `El vehículo ${busLabel} figura en estado ${estadoOp}.`,
          fecha_hora: nowIso,
        });
      }
    }

    // 4. Pérdida de ubicación GPS / conexión en viajes en curso del vehículo/turno
    const tripWhere = vehicleIds.size > 0
      ? { estado: 'en_curso', id_vehiculo: [...vehicleIds] }
      : { estado: 'en_curso' };

    const activeTrips = await Trip.findAll({ where: tripWhere });

    for (const trip of activeTrips) {
      if (trip.id_vehiculo) vehicleIds.add(trip.id_vehiculo);

      let lostGps = false;
      if (!trip.fecha_ultima_ubicacion) {
        lostGps = true;
      } else {
        const lastMs = new Date(trip.fecha_ultima_ubicacion).getTime();
        if (!Number.isNaN(lastMs) && now.getTime() - lastMs > GPS_STALE_MS) {
          lostGps = true;
        }
      }

      if (lostGps) {
        await this.createUniqueNotification({
          destinatario_tipo: 'conductor',
          id_usuario: id_conductor,
          id_viaje: trip.id_viaje,
          id_linea: null,
          tipo_evento: 'perdida_gps_conexion',
          event_key: `ntf02:perdida_gps:${trip.id_viaje}:${trip.fecha_ultima_ubicacion || 'sin_gps'}`,
          titulo: `Pérdida de señal GPS en viaje #${trip.id_viaje}`,
          descripcion: 'No se ha recibido actualización reciente de ubicación o conexión del viaje en curso.',
          fecha_hora: nowIso,
        });
      }
    }

    // 5. Incidencias registradas en el recorrido o vehículo
    const incidentWhere = vehicleIds.size > 0
      ? { [Op.or]: [{ id_conductor }, { id_vehiculo: [...vehicleIds] }] }
      : { id_conductor };

    const incidents = await VehicleIncident.findAll({
      where: incidentWhere,
      order: [['id_incidencia', 'DESC']],
      limit: 10,
    });

    for (const inc of incidents) {
      await this.createUniqueNotification({
        destinatario_tipo: 'conductor',
        id_usuario: id_conductor,
        id_viaje: inc.id_viaje || null,
        id_linea: null,
        tipo_evento: 'incidencia_recorrido_vehiculo',
        event_key: `ntf02:incidencia:${inc.id_incidencia}`,
        titulo: `Incidencia (${inc.tipo || 'vehículo'})`,
        descripcion: inc.descripcion,
        fecha_hora: inc.fecha_registro || nowIso,
      });
    }

    return Notification.findAll({
      where: {
        destinatario_tipo: 'conductor',
        id_usuario: id_conductor,
      },
      order: [['fecha_hora', 'DESC'], ['id_notificacion', 'DESC']],
    });
  }

  async markAsRead(id_notificacion) {
    const notif = await Notification.findByPk(id_notificacion);
    if (!notif) throw new Error('Notificación no encontrada.');
    notif.leida = 1;
    await notif.save();
    return notif;
  }
}

module.exports = new NotificationService();