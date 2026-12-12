
const { Op } = require('sequelize');

const {
  Notification,
  Shift,
  Vehicle,
  VehicleIncident,
  Trip,
} = require('../models');

const GPS_STALE_MS = 60 * 1000;
const INCIDENT_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
const TIME_ZONE = 'America/Santiago';

// Obtiene la fecha y hora local de Chile.
function getChileDateTime(date = new Date()) {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });

  const parts = Object.fromEntries(
    formatter
      .formatToParts(date)
      .filter((part) => part.type !== 'literal')
      .map((part) => [part.type, part.value])
  );

  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

// Convierte horarios HH:mm o fechas ISO a minutos de la jornada.
function getPlannedMinutes(value) {
  if (!value) return null;

  const text = String(value);
  const match = text.match(/^(\d{1,2}):(\d{2})/);

  if (match) {
    const hours = Number(match[1]);
    const minutes = Number(match[2]);

    if (hours < 24 && minutes < 60) {
      return hours * 60 + minutes;
    }
  }

  const date = new Date(text);

  if (Number.isNaN(date.getTime())) return null;

  return getChileDateTime(date).minutes;
}

// Crea una notificación única para el administrador.
async function createAlert(adminId, payload) {
  const eventKey = `ntf03:admin:${adminId}:${payload.event_key}`;

  const [notification] = await Notification.findOrCreate({
    where: { event_key: eventKey },
    defaults: {
      destinatario_tipo: 'admin',
      id_usuario: adminId,
      id_vinculacion: null,
      id_viaje: payload.id_viaje || null,
      id_linea: null,
      tipo_evento: payload.tipo_evento,
      event_key: eventKey,
      titulo: payload.titulo,
      descripcion: payload.descripcion,
      fecha_hora: payload.fecha_hora || new Date().toISOString(),
      leida: 0,
    },
  });

  return notification;
}

class AdminNotificationService {
  async getNotifications(adminId) {
    if (!Number.isInteger(adminId) || adminId <= 0) {
      throw new Error('Administrador no válido.');
    }

    const now = new Date();
    const chileNow = getChileDateTime(now);

    // NTF-03: Detecta turnos que no comenzaron a tiempo.
    const shifts = await Shift.findAll({
      where: {
        fecha_turno: chileNow.date,
        estado_turno: 'programado',
      },
      include: [
        { model: Vehicle, as: 'vehiculo', required: false },
      ],
    });

    for (const shift of shifts) {
      const plannedMinutes = getPlannedMinutes(
        shift.hora_inicio_plan
      );

      if (plannedMinutes === null) continue;

      const tolerance = Math.max(
        0,
        Number(shift.tolerancia_minutos) || 0
      );

      if (chileNow.minutes > plannedMinutes + tolerance) {
        const vehicleName =
          shift.vehiculo?.identificador ||
          `Vehículo #${shift.id_vehiculo}`;

        await createAlert(adminId, {
          tipo_evento: 'turno_atrasado',
          event_key: `turno_atrasado:${shift.id_turno}`,
          titulo: `Turno #${shift.id_turno} atrasado`,
          descripcion:
            `El conductor asignado al ${vehicleName} no ha ` +
            `iniciado el turno programado para las ` +
            `${shift.hora_inicio_plan}.`,
        });
      }
    }

    // NTF-03: Notifica incidencias registradas recientemente.
    const incidents = await VehicleIncident.findAll({
      order: [['id_incidencia', 'DESC']],
      limit: 100,
    });

    for (const incident of incidents) {
      const recordedAt = new Date(incident.fecha_registro);
      const recordedMs = recordedAt.getTime();

      if (!Number.isFinite(recordedMs)) continue;

      const ageMs = now.getTime() - recordedMs;

      if (ageMs < 0 || ageMs > INCIDENT_WINDOW_MS) {
        continue;
      }

      const vehicle = await Vehicle.findByPk(
        incident.id_vehiculo
      );

      const vehicleName =
        vehicle?.identificador ||
        `Vehículo #${incident.id_vehiculo}`;

      await createAlert(adminId, {
        tipo_evento: 'nueva_incidencia',
        event_key: `incidencia:${incident.id_incidencia}`,
        id_viaje: incident.id_viaje,
        titulo: `Nueva incidencia en ${vehicleName}`,
        descripcion: incident.descripcion,
        fecha_hora: recordedAt.toISOString(),
      });
    }

    // NTF-03: Reconoce las dos variantes del estado fuera de servicio.
    const vehicles = await Vehicle.findAll({
      where: {
        estado_operativo: {
          [Op.in]: ['fuera_de_servicio', 'fuera_servicio'],
        },
      },
    });

    for (const vehicle of vehicles) {
      await createAlert(adminId, {
        tipo_evento: 'vehiculo_fuera_servicio',
        event_key: `vehiculo_fuera_servicio:${vehicle.id_vehiculo}`,
        titulo: `${vehicle.identificador} fuera de servicio`,
        descripcion:
          `El vehículo ${vehicle.identificador} está marcado ` +
          'como fuera de servicio y requiere revisión.',
      });
    }

    // NTF-03: Detecta viajes activos con señal GPS atrasada.
    const activeTrips = await Trip.findAll({
      where: { estado: 'en_curso' },
      include: [
        { model: Vehicle, as: 'vehiculo', required: false },
      ],
    });

    for (const trip of activeTrips) {
      const lastLocation = trip.fecha_ultima_ubicacion
        ? new Date(trip.fecha_ultima_ubicacion).getTime()
        : null;

      const gpsMissing =
        lastLocation === null ||
        !Number.isFinite(lastLocation) ||
        now.getTime() - lastLocation > GPS_STALE_MS;

      if (!gpsMissing) continue;

      const vehicleName =
        trip.vehiculo?.identificador ||
        `Vehículo #${trip.id_vehiculo}`;

      await createAlert(adminId, {
        tipo_evento: 'gps_atrasado',
        event_key: `gps_atrasado:${trip.id_viaje}`,
        id_viaje: trip.id_viaje,
        titulo: `GPS atrasado: ${vehicleName}`,
        descripcion:
          `El viaje #${trip.id_viaje} lleva más de ` +
          '60 segundos sin una ubicación reciente.',
      });
    }

    // Devuelve únicamente las notificaciones del administrador.
    return Notification.findAll({
      where: {
        destinatario_tipo: 'admin',
        id_usuario: adminId,
      },
      order: [
        ['fecha_hora', 'DESC'],
        ['id_notificacion', 'DESC'],
      ],
      limit: 100,
    });
  }
}

module.exports = new AdminNotificationService();
