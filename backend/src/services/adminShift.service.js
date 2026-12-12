
const { Op } = require('sequelize');

const {
  sequelize,
  Shift,
  Trip,
  User,
  Vehicle,
  Route,
  Line,
} = require('../models');

const PlannedTrip = require('../models/plannedTrip.model');

function fail(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  throw error;
}

// Valida fechas reales en formato YYYY-MM-DD
function validDate(value) {
  if (typeof value !== 'string') return false;

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;

  const date = new Date(`${value}T12:00:00Z`);

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

// Convierte un horario HH:MM en minutos
function toMinutes(value) {
  if (
    typeof value !== 'string' ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)
  ) {
    fail('Los horarios deben tener formato HH:MM.');
  }

  const [hours, minutes] = value.split(':').map(Number);
  return hours * 60 + minutes;
}

function positiveId(value, label) {
  const id = Number(value);

  if (!Number.isInteger(id) || id <= 0) {
    fail(`${label} inválido.`);
  }

  return id;
}

// Comprueba intervalos de tiempo superpuestos
function overlaps(startA, endA, startB, endB) {
  return startA < endB && startB < endA;
}

// Verifica conductor, vehículo, fecha, horas y viajes
async function validateShift(data) {
  const id_conductor = positiveId(
    data.id_conductor,
    'Conductor'
  );

  const id_vehiculo = positiveId(
    data.id_vehiculo,
    'Vehículo'
  );

  const fecha_turno = data.fecha_turno;
  const hora_inicio_plan = data.hora_inicio_plan;
  const hora_fin_plan = data.hora_fin_plan;

  if (!validDate(fecha_turno)) {
    fail('La fecha debe tener formato YYYY-MM-DD.');
  }

  const shiftStart = toMinutes(hora_inicio_plan);
  const shiftEnd = toMinutes(hora_fin_plan);

  // En esta etapa se programan turnos dentro del mismo día
  if (shiftStart >= shiftEnd) {
    fail('El turno debe terminar después de comenzar.');
  }

  const tolerancia_minutos = Number(
    data.tolerancia_minutos === undefined
      ? 5
      : data.tolerancia_minutos
  );

  if (
    !Number.isInteger(tolerancia_minutos) ||
    tolerancia_minutos < 0 ||
    tolerancia_minutos > 120
  ) {
    fail('La tolerancia debe estar entre 0 y 120 minutos.');
  }

  const conductor = await User.findByPk(id_conductor);

  if (
    !conductor ||
    conductor.rol !== 'conductor' ||
    conductor.estado !== 'activo'
  ) {
    fail('El conductor no existe o no está habilitado.');
  }

  const vehiculo = await Vehicle.findByPk(id_vehiculo);

  if (
    !vehiculo ||
    ![
      'operativo',
      'operativo_con_observaciones',
    ].includes(vehiculo.estado_operativo)
  ) {
    fail('El vehículo no está disponible para asignación.');
  }

  if (!Array.isArray(data.viajes) || data.viajes.length === 0) {
    fail('Debes programar al menos un viaje para el turno.');
  }

  const viajes = [];

  for (let index = 0; index < data.viajes.length; index++) {
    const item = data.viajes[index];

    const id_recorrido = positiveId(
      item.id_recorrido,
      'Recorrido'
    );

    const recorrido = await Route.findByPk(id_recorrido);

    if (!recorrido || !recorrido.activo) {
      fail(`El recorrido del viaje ${index + 1} no está activo.`);
    }

    const linea = await Line.findByPk(recorrido.id_linea);

    if (!linea || linea.estado !== 'activo') {
      fail(
        `La línea del viaje ${index + 1} no está habilitada.`
      );
    }

    const inicio = toMinutes(item.hora_inicio_plan);
    const fin = toMinutes(item.hora_fin_plan);

    if (inicio >= fin) {
      fail(
        `El viaje ${index + 1} debe terminar después de comenzar.`
      );
    }

    if (inicio < shiftStart || fin > shiftEnd) {
      fail(
        `El viaje ${index + 1} está fuera del horario del turno.`
      );
    }

    if (viajes.length > 0) {
      const previous = viajes[viajes.length - 1];

      if (inicio < previous.finMinutos) {
        fail(
          'Los viajes deben estar ordenados y no superponerse.'
        );
      }
    }

    viajes.push({
      id_recorrido,
      orden: index + 1,
      hora_inicio_plan: item.hora_inicio_plan,
      hora_fin_plan: item.hora_fin_plan,
      finMinutos: fin,
    });
  }

  return {
    id_conductor,
    id_vehiculo,
    fecha_turno,
    hora_inicio_plan,
    hora_fin_plan,
    tolerancia_minutos,
    viajes,
    shiftStart,
    shiftEnd,
  };
}

// Detecta conflictos de conductor o vehículo en la misma fecha
async function checkConflicts(data, excludedId = null) {
  const existing = await Shift.findAll({
    where: {
      fecha_turno: data.fecha_turno,
      [Op.or]: [
        { id_conductor: data.id_conductor },
        { id_vehiculo: data.id_vehiculo },
      ],
    },
  });

  for (const shift of existing) {
    if (
      excludedId !== null &&
      Number(shift.id_turno) === Number(excludedId)
    ) {
      continue;
    }

    const existingStart = toMinutes(shift.hora_inicio_plan);
    const existingEnd = toMinutes(shift.hora_fin_plan);

    if (
      overlaps(
        data.shiftStart,
        data.shiftEnd,
        existingStart,
        existingEnd
      )
    ) {
      if (shift.id_conductor === data.id_conductor) {
        fail(
          `El conductor tiene un turno superpuesto (#${shift.id_turno}).`,
          409
        );
      }

      fail(
        `El vehículo tiene un turno superpuesto (#${shift.id_turno}).`,
        409
      );
    }
  }
}

// Crea los viajes asociados y sus horarios previstos
async function createTrips(shift, viajes, transaction) {
  for (const item of viajes) {
    const trip = await Trip.create(
      {
        id_turno: shift.id_turno,
        id_recorrido: item.id_recorrido,
        id_vehiculo: shift.id_vehiculo,
        orden: item.orden,
        estado: 'planificado',
      },
      { transaction }
    );

    await PlannedTrip.create(
      {
        id_viaje: trip.id_viaje,
        hora_inicio_plan: item.hora_inicio_plan,
        hora_fin_plan: item.hora_fin_plan,
      },
      { transaction }
    );
  }
}

// Devuelve turnos con sus asignaciones y viajes ordenados
async function getShifts() {
  const shifts = await Shift.findAll({
    include: [
      {
        model: User,
        as: 'conductor',
        attributes: [
          'id_usuario',
          'nombre',
          'correo',
          'estado',
        ],
      },
      {
        model: Vehicle,
        as: 'vehiculo',
        attributes: [
          'id_vehiculo',
          'identificador',
          'patente',
          'estado_operativo',
        ],
      },
      {
        model: Trip,
        as: 'viajes',
        include: [
          {
            model: Route,
            as: 'recorrido',
            include: [
              {
                model: Line,
                as: 'linea',
              },
            ],
          },
        ],
      },
    ],
    order: [
      ['fecha_turno', 'DESC'],
      ['hora_inicio_plan', 'ASC'],
    ],
  });

  const allIds = shifts.flatMap((shift) =>
    (shift.viajes || []).map((trip) => trip.id_viaje)
  );

  const plannedTimes = allIds.length
    ? await PlannedTrip.findAll({
        where: {
          id_viaje: { [Op.in]: allIds },
        },
      })
    : [];

  const timesById = new Map(
    plannedTimes.map((item) => [
      item.id_viaje,
      item.toJSON(),
    ])
  );

  return shifts.map((shift) => {
    const result = shift.toJSON();

    result.viajes = (result.viajes || [])
      .sort(
        (a, b) =>
          Number(a.orden ?? 0) - Number(b.orden ?? 0)
      )
      .map((trip) => ({
        ...trip,
        hora_inicio_plan:
          timesById.get(trip.id_viaje)?.hora_inicio_plan ?? null,
        hora_fin_plan:
          timesById.get(trip.id_viaje)?.hora_fin_plan ?? null,
      }));

    return result;
  });
}

// Registra el turno y sus viajes en una transacción
async function createShift(body) {
  const data = await validateShift(body);

  await checkConflicts(data);

  return sequelize.transaction(async (transaction) => {
    const shift = await Shift.create(
      {
        id_conductor: data.id_conductor,
        id_vehiculo: data.id_vehiculo,
        id_recorrido: data.viajes[0].id_recorrido,
        fecha_turno: data.fecha_turno,
        hora_inicio_plan: data.hora_inicio_plan,
        hora_fin_plan: data.hora_fin_plan,
        tolerancia_minutos: data.tolerancia_minutos,
        estado_turno: 'programado',
      },
      { transaction }
    );

    await createTrips(shift, data.viajes, transaction);

    return {
      id_turno: shift.id_turno,
      estado_turno: shift.estado_turno,
      viajes_programados: data.viajes.length,
    };
  });
}

// Reprograma turnos que todavía no hayan comenzado
async function updateShift(id, body) {
  const id_turno = positiveId(id, 'Turno');
  const shift = await Shift.findByPk(id_turno);

  if (!shift) {
    fail('El turno no existe.', 404);
  }

  if (shift.estado_turno !== 'programado') {
    fail(
      'Solo se pueden modificar turnos programados.',
      409
    );
  }

  const existingTrips = await Trip.findAll({
    where: { id_turno },
  });

  // No altera viajes iniciados o con historial operativo
  if (
    existingTrips.some(
      (trip) =>
        trip.estado !== 'planificado' ||
        trip.hora_inicio_real ||
        trip.hora_fin_real
    )
  ) {
    fail(
      'El turno tiene viajes que ya comenzaron o finalizaron.',
      409
    );
  }

  const previousTimes = existingTrips.length
    ? await PlannedTrip.findAll({
        where: {
          id_viaje: {
            [Op.in]: existingTrips.map(
              (trip) => trip.id_viaje
            ),
          },
        },
      })
    : [];

  if (previousTimes.length !== existingTrips.length) {
    fail(
      'No se puede reprogramar un turno con viajes ajenos a ADM-03.',
      409
    );
  }

  const data = await validateShift({
    id_conductor:
      body.id_conductor ?? shift.id_conductor,
    id_vehiculo:
      body.id_vehiculo ?? shift.id_vehiculo,
    fecha_turno:
      body.fecha_turno ?? shift.fecha_turno,
    hora_inicio_plan:
      body.hora_inicio_plan ?? shift.hora_inicio_plan,
    hora_fin_plan:
      body.hora_fin_plan ?? shift.hora_fin_plan,
    tolerancia_minutos:
      body.tolerancia_minutos ?? shift.tolerancia_minutos,
    viajes:
      body.viajes ??
      existingTrips
        .sort(
          (a, b) => Number(a.orden) - Number(b.orden)
        )
        .map((trip) => {
          const planned = previousTimes.find(
            (item) => item.id_viaje === trip.id_viaje
          );

          return {
            id_recorrido: trip.id_recorrido,
            hora_inicio_plan: planned.hora_inicio_plan,
            hora_fin_plan: planned.hora_fin_plan,
          };
        }),
  });

  await checkConflicts(data, id_turno);

  return sequelize.transaction(async (transaction) => {
    // Sustituye exclusivamente los viajes programados de ADM-03
    for (const trip of existingTrips) {
      await PlannedTrip.destroy({
        where: { id_viaje: trip.id_viaje },
        transaction,
      });

      await trip.destroy({ transaction });
    }

    await shift.update(
      {
        id_conductor: data.id_conductor,
        id_vehiculo: data.id_vehiculo,
        id_recorrido: data.viajes[0].id_recorrido,
        fecha_turno: data.fecha_turno,
        hora_inicio_plan: data.hora_inicio_plan,
        hora_fin_plan: data.hora_fin_plan,
        tolerancia_minutos: data.tolerancia_minutos,
      },
      { transaction }
    );

    await createTrips(shift, data.viajes, transaction);

    return {
      id_turno,
      estado_turno: shift.estado_turno,
      viajes_programados: data.viajes.length,
    };
  });
}

module.exports = {
  getShifts,
  createShift,
  updateShift,
};
