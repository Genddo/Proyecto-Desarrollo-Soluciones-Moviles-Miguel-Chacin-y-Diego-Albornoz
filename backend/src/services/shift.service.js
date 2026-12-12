
const {
  Shift,
  Vehicle,
  Route,
  Trip,
  VehicleIncident,
} = require('../models');

const ESTADOS_VALIDOS = [
  'operativo',
  'operativo_con_observaciones',
  'fuera_de_servicio',
];

const TIME_ZONE = 'America/Santiago';

// Obtiene la fecha actual en Chile, independiente de la zona del servidor.
function getChileDate(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const values = Object.fromEntries(
    parts
      .filter((part) => part.type !== 'literal')
      .map((part) => [part.type, part.value])
  );

  return `${values.year}-${values.month}-${values.day}`;
}

// Convierte la hora planificada en una fecha para calcular tolerancias.
function parsePlanDate(fechaTurno, horaPlan) {
  if (!horaPlan) return null;

  const text = String(horaPlan);

  if (text.includes('T')) {
    const date = new Date(text);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  const [hh, mm] = text.split(':').map(Number);

  if (
    !Number.isInteger(hh) ||
    !Number.isInteger(mm) ||
    hh < 0 ||
    hh > 23 ||
    mm < 0 ||
    mm > 59
  ) {
    return null;
  }

  const baseDate = fechaTurno
    ? new Date(`${fechaTurno}T00:00:00`)
    : new Date();

  baseDate.setHours(hh, mm, 0, 0);

  return baseDate;
}

class ShiftService {
  // Obtiene los turnos asignados al conductor.
  async getDriverShifts(id_conductor = 1) {
    let shifts = await Shift.findAll({
      where: { id_conductor },
      include: [
        { model: Vehicle, as: 'vehiculo' },
        { model: Route, as: 'recorrido' },
        { model: Trip, as: 'viajes' },
      ],
      order: [['id_turno', 'DESC']],
    });

    // Conserva la creación de un turno de demostración del proyecto.
    if (shifts.length === 0) {
      const vehicle = await Vehicle.findOne();
      const route = await Route.findOne();

      if (vehicle) {
        const now = new Date();
        const today = getChileDate(now);

        const inicioPlan = new Date(
          now.getTime() - 10 * 60000
        )
          .toTimeString()
          .slice(0, 5);

        const finPlan = new Date(
          now.getTime() + 4 * 3600000
        )
          .toTimeString()
          .slice(0, 5);

        await Shift.create({
          id_conductor,
          id_vehiculo: vehicle.id_vehiculo,
          id_recorrido: route
            ? route.id_recorrido
            : null,
          fecha_turno: today,
          hora_inicio_plan: inicioPlan,
          hora_fin_plan: finPlan,
          tolerancia_minutos: 5,
          estado_turno: 'programado',
        });

        shifts = await Shift.findAll({
          where: { id_conductor },
          include: [
            { model: Vehicle, as: 'vehiculo' },
            { model: Route, as: 'recorrido' },
            { model: Trip, as: 'viajes' },
          ],
          order: [['id_turno', 'DESC']],
        });
      }
    }

    return shifts;
  }

  // Inicia exclusivamente un turno programado para la fecha actual.
  async startShift({
    id_turno,
    estado_vehiculo,
    observacion,
    justificacion,
  }) {
    const shift = await Shift.findByPk(id_turno);

    if (!shift) {
      throw new Error(
        'El turno especificado no existe.'
      );
    }

    // Impide iniciar nuevamente turnos activos o finalizados.
    if (shift.estado_turno === 'en_curso') {
      throw new Error(
        'Este turno ya se encuentra en curso.'
      );
    }

    if (shift.estado_turno === 'finalizado') {
      throw new Error(
        'Este turno ya fue finalizado y no puede volver a iniciarse.'
      );
    }

    if (shift.estado_turno !== 'programado') {
      throw new Error(
        `No se puede iniciar un turno con estado '${shift.estado_turno}'.`
      );
    }

    const now = new Date();
    const todayChile = getChileDate(now);

    // No permite iniciar turnos de fechas anteriores o futuras.
    if (String(shift.fecha_turno).slice(0, 10) !== todayChile) {
      throw new Error(
        `El turno está programado para ${shift.fecha_turno}. ` +
        `Solo puede iniciarse en su fecha asignada (${todayChile}).`
      );
    }

    const estadoVeh = estado_vehiculo || 'operativo';

    if (!ESTADOS_VALIDOS.includes(estadoVeh)) {
      throw new Error(
        'Estado de vehículo no válido.'
      );
    }

    if (
      estadoVeh !== 'operativo' &&
      !observacion?.trim()
    ) {
      throw new Error(
        'Debes describir la observación o motivo cuando el vehículo no está operativo.'
      );
    }

    const vehicle = await Vehicle.findByPk(
      shift.id_vehiculo
    );

    if (!vehicle) {
      throw new Error(
        'Vehículo asociado al turno no encontrado.'
      );
    }

    // Calcula el cumplimiento del horario de inicio.
    const planDate = parsePlanDate(
      shift.fecha_turno,
      shift.hora_inicio_plan
    );

    const tolMs =
      (shift.tolerancia_minutos ?? 5) * 60000;

    let cumplimiento = 'a_tiempo';

    if (planDate) {
      const diffMs =
        now.getTime() - planDate.getTime();

      if (diffMs > tolMs) {
        cumplimiento = 'atrasado';
      } else if (diffMs < -tolMs) {
        cumplimiento = 'anticipado';
      }
    }

    // Conserva la justificación de atrasos e inicios anticipados.
    if (
      cumplimiento !== 'a_tiempo' &&
      !justificacion?.trim()
    ) {
      throw new Error(
        `El inicio está ${
          cumplimiento === 'atrasado'
            ? 'fuera de la tolerancia de inicio (atraso)'
            : 'anticipado'
        }. Ingresa una justificación.`
      );
    }

    // Registra el inicio real del turno.
    shift.estado_turno = 'en_curso';
    shift.hora_inicio_real = now.toISOString();
    shift.estado_vehiculo_recepcion = estadoVeh;
    shift.observacion_cumplimiento =
      observacion?.trim() || null;

    if (justificacion?.trim()) {
      shift.justificacion_desvio =
        justificacion.trim();
    }

    await shift.save();

    // Actualiza el estado operativo informado por el conductor.
    vehicle.estado_operativo = estadoVeh;
    await vehicle.save();

    // Registra novedades reportadas al recibir el vehículo.
    if (
      estadoVeh !== 'operativo' ||
      observacion?.trim()
    ) {
      await VehicleIncident.create({
        id_vehiculo: vehicle.id_vehiculo,
        id_turno: shift.id_turno,
        id_conductor: shift.id_conductor,
        tipo: 'estado_vehiculo',
        estado_reportado: estadoVeh,
        descripcion:
          observacion?.trim() ||
          `Recepción de vehículo en estado ${estadoVeh}`,
        fecha_registro: now.toISOString(),
      });
    }

    return { shift, cumplimiento };
  }

  // Finaliza exclusivamente turnos que permanecen en curso.
  async endShift({
    id_turno,
    estado_vehiculo,
    observacion,
    justificacion,
  }) {
    const shift = await Shift.findByPk(id_turno);

    if (!shift) {
      throw new Error(
        'El turno especificado no existe.'
      );
    }

    // Evita modificar nuevamente un turno finalizado.
    if (shift.estado_turno === 'finalizado') {
      throw new Error(
        'Este turno ya fue finalizado anteriormente.'
      );
    }

    // No permite terminar turnos que aún no han comenzado.
    if (shift.estado_turno !== 'en_curso') {
      throw new Error(
        'No se puede finalizar un turno que no está en curso.'
      );
    }

    const activeTrips = await Trip.count({
      where: {
        id_turno: shift.id_turno,
        estado: 'en_curso',
      },
    });

    if (activeTrips > 0) {
      throw new Error(
        'Debes finalizar el viaje en curso antes de cerrar el turno.'
      );
    }

    const estadoVeh = estado_vehiculo || 'operativo';

    if (!ESTADOS_VALIDOS.includes(estadoVeh)) {
      throw new Error(
        'Estado de vehículo no válido.'
      );
    }

    if (
      estadoVeh !== 'operativo' &&
      !observacion?.trim()
    ) {
      throw new Error(
        'Debes describir la observación o motivo al entregar el vehículo con novedades.'
      );
    }

    const vehicle = await Vehicle.findByPk(
      shift.id_vehiculo
    );

    if (!vehicle) {
      throw new Error(
        'Vehículo asociado al turno no encontrado.'
      );
    }

    const now = new Date();

    // Mantiene el cálculo de cumplimiento al finalizar la jornada.
    const planEndDate = parsePlanDate(
      shift.fecha_turno,
      shift.hora_fin_plan
    );

    const tolMs =
      (shift.tolerancia_minutos ?? 5) * 60000;

    let cumplimientoFin = 'a_tiempo';

    if (planEndDate) {
      const diffMs =
        now.getTime() - planEndDate.getTime();

      if (diffMs < -tolMs) {
        cumplimientoFin = 'termino_anticipado';
      } else if (diffMs > tolMs) {
        cumplimientoFin = 'termino_atrasado';
      }
    }

    // Conserva la obligación de justificar desviaciones.
    if (
      cumplimientoFin !== 'a_tiempo' &&
      !justificacion?.trim()
    ) {
      throw new Error(
        `El cierre del turno presenta ${
          cumplimientoFin === 'termino_anticipado'
            ? 'término anticipado'
            : 'término atrasado'
        }. Ingresa una justificación.`
      );
    }

    // Registra el cierre y la entrega del vehículo.
    shift.estado_turno = 'finalizado';
    shift.hora_fin_real = now.toISOString();
    shift.estado_vehiculo_entrega = estadoVeh;

    if (observacion?.trim()) {
      shift.observacion_cumplimiento =
        observacion.trim();
    }

    if (justificacion?.trim()) {
      shift.justificacion_desvio =
        justificacion.trim();
    }

    await shift.save();

    vehicle.estado_operativo = estadoVeh;
    await vehicle.save();

    // Registra novedades reportadas al entregar el vehículo.
    if (
      estadoVeh !== 'operativo' ||
      observacion?.trim()
    ) {
      await VehicleIncident.create({
        id_vehiculo: vehicle.id_vehiculo,
        id_turno: shift.id_turno,
        id_conductor: shift.id_conductor,
        tipo: 'estado_vehiculo',
        estado_reportado: estadoVeh,
        descripcion:
          observacion?.trim() ||
          `Entrega de vehículo en estado ${estadoVeh}`,
        fecha_registro: now.toISOString(),
      });
    }

    return { shift, cumplimientoFin };
  }

  // Registra una incidencia del vehículo, turno o viaje.
  async reportIncident({
    id_turno,
    id_viaje,
    id_vehiculo,
    id_conductor,
    tipo,
    estado_vehiculo,
    descripcion,
  }) {
    if (!descripcion || !descripcion.trim()) {
      throw new Error(
        'La descripción de la incidencia es obligatoria.'
      );
    }

    let resolvedVehicleId = id_vehiculo;
    let resolvedDriverId = id_conductor || 1;

    if (id_turno) {
      const shift = await Shift.findByPk(id_turno);

      if (!shift) {
        throw new Error(
          'Turno no encontrado.'
        );
      }

      resolvedVehicleId =
        resolvedVehicleId || shift.id_vehiculo;

      resolvedDriverId = shift.id_conductor;
    }

    if (!resolvedVehicleId) {
      throw new Error(
        'No se pudo determinar el vehículo para la incidencia.'
      );
    }

    const vehicle = await Vehicle.findByPk(
      resolvedVehicleId
    );

    if (!vehicle) {
      throw new Error(
        'Vehículo no encontrado.'
      );
    }

    if (estado_vehiculo) {
      if (!ESTADOS_VALIDOS.includes(estado_vehiculo)) {
        throw new Error(
          'Estado de vehículo no válido.'
        );
      }

      vehicle.estado_operativo = estado_vehiculo;
      await vehicle.save();
    }

    const incident = await VehicleIncident.create({
      id_vehiculo: vehicle.id_vehiculo,
      id_turno: id_turno || null,
      id_viaje: id_viaje || null,
      id_conductor: resolvedDriverId,
      tipo: tipo || 'vehiculo',
      estado_reportado:
        estado_vehiculo || vehicle.estado_operativo,
      descripcion: descripcion.trim(),
      fecha_registro: new Date().toISOString(),
    });

    return { incident, vehicle };
  }
}

module.exports = new ShiftService();
