const { Op } = require('sequelize');

const {
  sequelize,
  Line,
  Route,
  Stop,
  RouteStop,
  Trip
} = require('../models');

const VALID_LINE_STATES = [
  'activo',
  'suspendido',
  'desactivado'
];

function createError(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

async function routeHasActiveTrip(idRecorrido) {
  const count = await Trip.count({
    where: {
      id_recorrido: idRecorrido,
      estado: 'en_curso'
    }
  });

  return count > 0;
}

async function lineHasActiveTrip(idLinea) {
  const routes = await Route.findAll({
    where: {
      id_linea: idLinea
    },
    attributes: [
      'id_recorrido'
    ]
  });

  const routeIds = routes.map(
    (route) => route.id_recorrido
  );

  if (routeIds.length === 0) {
    return false;
  }

  const count = await Trip.count({
    where: {
      id_recorrido: {
        [Op.in]: routeIds
      },
      estado: 'en_curso'
    }
  });

  return count > 0;
}

async function stopHasActiveTrip(idParadero) {
  const relations = await RouteStop.findAll({
    where: {
      id_paradero: idParadero
    },
    attributes: [
      'id_recorrido'
    ]
  });

  const routeIds = [
    ...new Set(
      relations.map(
        (relation) =>
          relation.id_recorrido
      )
    )
  ];

  if (routeIds.length === 0) {
    return false;
  }

  const count = await Trip.count({
    where: {
      id_recorrido: {
        [Op.in]: routeIds
      },
      estado: 'en_curso'
    }
  });

  return count > 0;
}

// =====================================================
// LINEAS
// =====================================================

async function getLines() {
  return Line.findAll({
    include: [
      {
        model: Route,
        as: 'recorridos',
        required: false,
        attributes: [
          'id_recorrido',
          'sentido',
          'dias_funcionamiento',
          'hora_inicio',
          'hora_fin',
          'activo'
        ]
      }
    ],
    order: [
      ['codigo', 'ASC']
    ]
  });
}

async function createLine(data) {
  const codigo =
    String(data.codigo || '')
      .trim()
      .toUpperCase();

  const nombre =
    String(data.nombre || '')
      .trim();

  const color =
    String(data.color || '')
      .trim();

  const estado =
    String(
      data.estado || 'activo'
    ).toLowerCase();

  if (!codigo || !nombre) {
    throw createError(
      'Código y nombre son obligatorios.'
    );
  }

  if (
    !VALID_LINE_STATES.includes(
      estado
    )
  ) {
    throw createError(
      'El estado de la línea no es válido.'
    );
  }

  const existing = await Line.findOne({
    where: {
      codigo
    }
  });

  if (existing) {
    throw createError(
      'Ya existe una línea con ese código.',
      409
    );
  }

  return Line.create({
    codigo,
    nombre,
    color,
    estado
  });
}

async function updateLine(
  idLinea,
  data
) {
  const line = await Line.findByPk(
    idLinea
  );

  if (!line) {
    throw createError(
      'Línea no encontrada.',
      404
    );
  }

  if (data.codigo !== undefined) {
    const codigo =
      String(data.codigo)
        .trim()
        .toUpperCase();

    if (!codigo) {
      throw createError(
        'El código no puede estar vacío.'
      );
    }

    const duplicate =
      await Line.findOne({
        where: {
          codigo,
          id_linea: {
            [Op.ne]: idLinea
          }
        }
      });

    if (duplicate) {
      throw createError(
        'Ya existe una línea con ese código.',
        409
      );
    }

    line.codigo = codigo;
  }

  if (data.nombre !== undefined) {
    const nombre =
      String(data.nombre).trim();

    if (!nombre) {
      throw createError(
        'El nombre no puede estar vacío.'
      );
    }

    line.nombre = nombre;
  }

  if (data.color !== undefined) {
    line.color =
      String(data.color).trim();
  }

  if (data.estado !== undefined) {
    const estado =
      String(data.estado)
        .toLowerCase();

    if (
      !VALID_LINE_STATES.includes(
        estado
      )
    ) {
      throw createError(
        'El estado de la línea no es válido.'
      );
    }

    if (
      estado === 'desactivado' &&
      line.estado !== 'desactivado'
    ) {
      const activeTrip =
        await lineHasActiveTrip(
          idLinea
        );

      if (activeTrip) {
        throw createError(
          'No se puede desactivar la línea porque tiene viajes en curso.',
          409
        );
      }
    }

    line.estado = estado;
  }

  await line.save();

  return line;
}

// =====================================================
// PARADEROS
// =====================================================

async function getStops() {
  return Stop.findAll({
    order: [
      ['codigo', 'ASC']
    ]
  });
}

async function createStop(data) {
  const codigo =
    String(data.codigo || '')
      .trim()
      .toUpperCase();

  const nombre =
    String(data.nombre || '')
      .trim();

  const latitud =
    Number(data.latitud);

  const longitud =
    Number(data.longitud);

  if (!codigo || !nombre) {
    throw createError(
      'Código y nombre son obligatorios.'
    );
  }

  if (
    !Number.isFinite(latitud) ||
    !Number.isFinite(longitud)
  ) {
    throw createError(
      'Latitud y longitud deben ser válidas.'
    );
  }

  const existing =
    await Stop.findOne({
      where: {
        codigo
      }
    });

  if (existing) {
    throw createError(
      'Ya existe un paradero con ese código.',
      409
    );
  }

  return Stop.create({
    codigo,
    nombre,
    latitud,
    longitud,
    activo:
      data.activo === undefined
        ? 1
        : Number(data.activo)
          ? 1
          : 0
  });
}

async function updateStop(
  idParadero,
  data
) {
  const stop =
    await Stop.findByPk(
      idParadero
    );

  if (!stop) {
    throw createError(
      'Paradero no encontrado.',
      404
    );
  }

  if (data.codigo !== undefined) {
    const codigo =
      String(data.codigo)
        .trim()
        .toUpperCase();

    if (!codigo) {
      throw createError(
        'El código no puede estar vacío.'
      );
    }

    const duplicate =
      await Stop.findOne({
        where: {
          codigo,
          id_paradero: {
            [Op.ne]: idParadero
          }
        }
      });

    if (duplicate) {
      throw createError(
        'Ya existe un paradero con ese código.',
        409
      );
    }

    stop.codigo = codigo;
  }

  if (data.nombre !== undefined) {
    const nombre =
      String(data.nombre).trim();

    if (!nombre) {
      throw createError(
        'El nombre no puede estar vacío.'
      );
    }

    stop.nombre = nombre;
  }

  if (data.latitud !== undefined) {
    const latitud =
      Number(data.latitud);

    if (!Number.isFinite(latitud)) {
      throw createError(
        'La latitud no es válida.'
      );
    }

    stop.latitud = latitud;
  }

  if (data.longitud !== undefined) {
    const longitud =
      Number(data.longitud);

    if (!Number.isFinite(longitud)) {
      throw createError(
        'La longitud no es válida.'
      );
    }

    stop.longitud = longitud;
  }

  if (data.activo !== undefined) {
    const nuevoEstado =
      Number(data.activo)
        ? 1
        : 0;

    if (
      nuevoEstado === 0 &&
      stop.activo !== 0
    ) {
      const activeTrip =
        await stopHasActiveTrip(
          idParadero
        );

      if (activeTrip) {
        throw createError(
          'No se puede desactivar el paradero porque pertenece a un viaje en curso.',
          409
        );
      }
    }

    stop.activo = nuevoEstado;
  }

  await stop.save();

  return stop;
}

// =====================================================
// RECORRIDOS
// =====================================================

async function getRoutes() {
  return Route.findAll({
    include: [
      {
        model: Line,
        as: 'linea',
        required: false
      },
      {
        model: RouteStop,
        as: 'paraderosRecorrido',
        required: false,
        include: [
          {
            model: Stop,
            as: 'paradero',
            required: false
          }
        ]
      }
    ],
    order: [
      ['id_linea', 'ASC'],
      ['id_recorrido', 'ASC'],
      [
        {
          model: RouteStop,
          as: 'paraderosRecorrido'
        },
        'orden',
        'ASC'
      ]
    ]
  });
}

async function createRoute(data) {
  const idLinea =
    Number(data.id_linea);

  const sentido =
    String(data.sentido || '')
      .trim();

  if (
    !Number.isInteger(idLinea) ||
    idLinea <= 0
  ) {
    throw createError(
      'Debe seleccionar una línea válida.'
    );
  }

  if (!sentido) {
    throw createError(
      'El sentido es obligatorio.'
    );
  }

  const line =
    await Line.findByPk(idLinea);

  if (!line) {
    throw createError(
      'La línea no existe.',
      404
    );
  }

  if (
    line.estado === 'desactivado'
  ) {
    throw createError(
      'No se puede crear un recorrido para una línea desactivada.',
      409
    );
  }

  return Route.create({
    id_linea: idLinea,
    sentido,
    dias_funcionamiento:
      data.dias_funcionamiento || '',
    hora_inicio:
      data.hora_inicio || '',
    hora_fin:
      data.hora_fin || '',
    activo:
      data.activo === undefined
        ? 1
        : Number(data.activo)
          ? 1
          : 0
  });
}

async function updateRoute(
  idRecorrido,
  data
) {
  const route =
    await Route.findByPk(
      idRecorrido
    );

  if (!route) {
    throw createError(
      'Recorrido no encontrado.',
      404
    );
  }

  const activeTrip =
    await routeHasActiveTrip(
      idRecorrido
    );

  if (activeTrip) {
    throw createError(
      'No se puede modificar el recorrido mientras tenga un viaje en curso.',
      409
    );
  }

  if (data.id_linea !== undefined) {
    const idLinea =
      Number(data.id_linea);

    const line =
      await Line.findByPk(idLinea);

    if (!line) {
      throw createError(
        'La línea no existe.',
        404
      );
    }

    if (
      line.estado ===
      'desactivado'
    ) {
      throw createError(
        'No se puede asignar una línea desactivada.',
        409
      );
    }

    route.id_linea = idLinea;
  }

  if (data.sentido !== undefined) {
    const sentido =
      String(data.sentido).trim();

    if (!sentido) {
      throw createError(
        'El sentido no puede estar vacío.'
      );
    }

    route.sentido = sentido;
  }

  if (
    data.dias_funcionamiento !==
    undefined
  ) {
    route.dias_funcionamiento =
      String(
        data.dias_funcionamiento
      );
  }

  if (
    data.hora_inicio !== undefined
  ) {
    route.hora_inicio =
      String(data.hora_inicio);
  }

  if (
    data.hora_fin !== undefined
  ) {
    route.hora_fin =
      String(data.hora_fin);
  }

  if (data.activo !== undefined) {
    route.activo =
      Number(data.activo)
        ? 1
        : 0;
  }

  await route.save();

  return route;
}

// =====================================================
// ORDEN DE PARADEROS DEL RECORRIDO
// =====================================================

async function setRouteStops(
  idRecorrido,
  stopIds
) {
  const route =
    await Route.findByPk(
      idRecorrido
    );

  if (!route) {
    throw createError(
      'Recorrido no encontrado.',
      404
    );
  }

  const activeTrip =
    await routeHasActiveTrip(
      idRecorrido
    );

  if (activeTrip) {
    throw createError(
      'No se pueden cambiar los paraderos porque el recorrido tiene un viaje en curso.',
      409
    );
  }

  if (!Array.isArray(stopIds)) {
    throw createError(
      'Debe enviar una lista de paraderos.'
    );
  }

  if (stopIds.length < 2) {
    throw createError(
      'El recorrido debe tener al menos dos paraderos.'
    );
  }

  const normalizedIds =
    stopIds.map((id) =>
      Number(id)
    );

  if (
    normalizedIds.some(
      (id) =>
        !Number.isInteger(id) ||
        id <= 0
    )
  ) {
    throw createError(
      'La lista contiene un paradero inválido.'
    );
  }

  const uniqueIds =
    [...new Set(normalizedIds)];

  if (
    uniqueIds.length !==
    normalizedIds.length
  ) {
    throw createError(
      'No se puede repetir un paradero dentro del mismo recorrido.'
    );
  }

  const stops =
    await Stop.findAll({
      where: {
        id_paradero: {
          [Op.in]: uniqueIds
        },
        activo: 1
      }
    });

  if (
    stops.length !==
    uniqueIds.length
  ) {
    throw createError(
      'Uno o más paraderos no existen o están desactivados.',
      409
    );
  }

  const transaction =
    await sequelize.transaction();

  try {
    await RouteStop.destroy({
      where: {
        id_recorrido:
          idRecorrido
      },
      transaction
    });

    const rows =
      normalizedIds.map(
        (
          idParadero,
          index
        ) => ({
          id_recorrido:
            Number(idRecorrido),

          id_paradero:
            idParadero,

          orden:
            index + 1
        })
      );

    await RouteStop.bulkCreate(
      rows,
      {
        transaction
      }
    );

    await transaction.commit();

    return getRouteDetail(
      idRecorrido
    );
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
}

async function getRouteDetail(
  idRecorrido
) {
  const route =
    await Route.findByPk(
      idRecorrido,
      {
        include: [
          {
            model: Line,
            as: 'linea',
            required: false
          },
          {
            model: RouteStop,
            as:
              'paraderosRecorrido',
            required: false,
            include: [
              {
                model: Stop,
                as: 'paradero',
                required: false
              }
            ]
          }
        ],
        order: [
          [
            {
              model: RouteStop,
              as:
                'paraderosRecorrido'
            },
            'orden',
            'ASC'
          ]
        ]
      }
    );

  if (!route) {
    throw createError(
      'Recorrido no encontrado.',
      404
    );
  }

  return route;
}

module.exports = {
  getLines,
  createLine,
  updateLine,

  getStops,
  createStop,
  updateStop,

  getRoutes,
  getRouteDetail,
  createRoute,
  updateRoute,

  setRouteStops
};