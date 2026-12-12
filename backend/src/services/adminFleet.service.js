
const bcrypt = require('bcryptjs');
const { Op } = require('sequelize');

const {
  User,
  Vehicle,
  Shift,
} = require('../models');

const VALID_VEHICLE_STATES = [
  'operativo',
  'operativo_con_observaciones',
  'fuera_de_servicio',
  'mantenimiento',
  'fuera_servicio',
];

const VALID_DRIVER_STATES = [
  'activo',
  'inactivo',
];

// Construye errores con el código HTTP correspondiente
function createError(message, status) {
  const error = new Error(message);
  error.status = status;
  return error;
}

// =====================================================
// ADMINISTRACIÓN DE CONDUCTORES
// =====================================================

// Obtiene los usuarios con rol conductor
async function getDrivers() {
  return User.findAll({
    where: {
      rol: 'conductor',
    },
    attributes: [
      'id_usuario',
      'nombre',
      'correo',
      'telefono',
      'rol',
      'estado',
    ],
    order: [['nombre', 'ASC']],
  });
}

// Normaliza y valida los datos del conductor
function validateDriver(data) {
  const nombre =
    typeof data.nombre === 'string'
      ? data.nombre.trim()
      : '';

  const correo =
    typeof data.correo === 'string'
      ? data.correo.trim().toLowerCase()
      : '';

  const telefono =
    typeof data.telefono === 'string'
      ? data.telefono.trim()
      : '';

  const estado = data.estado;

  if (!nombre || !correo || !telefono) {
    throw createError(
      'Nombre, correo y teléfono son obligatorios.',
      400
    );
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) {
    throw createError(
      'El correo electrónico no es válido.',
      400
    );
  }

  if (!VALID_DRIVER_STATES.includes(estado)) {
    throw createError(
      'El estado del conductor no es válido.',
      400
    );
  }

  return {
    nombre,
    correo,
    telefono,
    estado,
  };
}

// Comprueba la disponibilidad del correo y teléfono
async function checkDriverDuplicate(data, excludedId = null) {
  const where = {
    [Op.or]: [
      { correo: data.correo },
      { telefono: data.telefono },
    ],
  };

  if (excludedId !== null) {
    where.id_usuario = {
      [Op.ne]: excludedId,
    };
  }

  const existing = await User.findOne({ where });

  if (existing) {
    throw createError(
      'Ya existe un usuario con ese correo o teléfono.',
      409
    );
  }
}

// Registra un conductor con contraseña protegida
async function createDriver(data) {
  const payload = validateDriver({
    ...data,
    estado: 'activo',
  });

  const password = data.password;

  if (typeof password !== 'string') {
    throw createError(
      'La contraseña es obligatoria.',
      400
    );
  }

  const passwordRegex =
    /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,15}$/;

  if (!passwordRegex.test(password)) {
    throw createError(
      'La contraseña debe tener entre 8 y 15 caracteres e incluir mayúscula, minúscula, número y símbolo.',
      400
    );
  }

  await checkDriverDuplicate(payload);

  // Almacena solamente el hash de la contraseña
  const password_hash = await bcrypt.hash(password, 10);

  const driver = await User.create({
    ...payload,
    password_hash,
    proveedor: 'local',
    rol: 'conductor',
    intentos_fallidos: 0,
    bloqueado_hasta: null,
  });

  return {
    id_usuario: driver.id_usuario,
    nombre: driver.nombre,
    correo: driver.correo,
    telefono: driver.telefono,
    rol: driver.rol,
    estado: driver.estado,
  };
}

// Actualiza los datos administrativos de un conductor
async function updateDriver(id, data) {
  const driverId = Number(id);

  if (!Number.isInteger(driverId) || driverId <= 0) {
    throw createError(
      'Identificador de conductor inválido.',
      400
    );
  }

  const driver = await User.findOne({
    where: {
      id_usuario: driverId,
      rol: 'conductor',
    },
  });

  if (!driver) {
    throw createError(
      'El conductor no existe.',
      404
    );
  }

  // Conserva los valores que no fueron enviados
  const payload = validateDriver({
    nombre:
      data.nombre === undefined
        ? driver.nombre
        : data.nombre,

    correo:
      data.correo === undefined
        ? driver.correo
        : data.correo,

    telefono:
      data.telefono === undefined
        ? driver.telefono
        : data.telefono,

    estado:
      data.estado === undefined
        ? driver.estado
        : data.estado,
  });

  await checkDriverDuplicate(payload, driverId);

  // Evita desactivar conductores con turnos en curso
  if (payload.estado !== 'activo') {
    const activeShift = await Shift.findOne({
      where: {
        id_conductor: driverId,
        estado_turno: 'en_curso',
      },
    });

    if (activeShift) {
      throw createError(
        'No se puede desactivar un conductor con un turno en curso.',
        409
      );
    }
  }

  // No modifica el rol ni las credenciales
  await driver.update(payload);

  return {
    id_usuario: driver.id_usuario,
    nombre: driver.nombre,
    correo: driver.correo,
    telefono: driver.telefono,
    rol: driver.rol,
    estado: driver.estado,
  };
}

// =====================================================
// ADMINISTRACIÓN DE VEHÍCULOS
// =====================================================

// Obtiene los vehículos registrados
async function getVehicles() {
  return Vehicle.findAll({
    attributes: [
      'id_vehiculo',
      'identificador',
      'patente',
      'capacidad',
      'estado_operativo',
    ],
    order: [['id_vehiculo', 'ASC']],
  });
}

// Normaliza y valida los datos del vehículo
function validateVehicle(data) {
  const identificador =
    typeof data.identificador === 'string'
      ? data.identificador.trim().toUpperCase()
      : '';

  const patente =
    typeof data.patente === 'string'
      ? data.patente.trim().toUpperCase()
      : '';

  const capacidad = Number(data.capacidad);
  const estado_operativo = data.estado_operativo;

  if (!identificador || !patente) {
    throw createError(
      'El identificador y la patente son obligatorios.',
      400
    );
  }

  if (
    data.capacidad === undefined ||
    data.capacidad === null ||
    data.capacidad === '' ||
    !Number.isInteger(capacidad) ||
    capacidad <= 0
  ) {
    throw createError(
      'La capacidad debe ser un entero mayor que cero.',
      400
    );
  }

  if (!VALID_VEHICLE_STATES.includes(estado_operativo)) {
    throw createError(
      'El estado operativo no es válido.',
      400
    );
  }

  return {
    identificador,
    patente,
    capacidad,
    estado_operativo,
  };
}

// Impide identificadores y patentes duplicados
async function checkVehicleDuplicate(data, excludedId = null) {
  const where = {
    [Op.or]: [
      { identificador: data.identificador },
      { patente: data.patente },
    ],
  };

  if (excludedId !== null) {
    where.id_vehiculo = {
      [Op.ne]: excludedId,
    };
  }

  const existing = await Vehicle.findOne({ where });

  if (existing) {
    throw createError(
      'Ya existe un vehículo con ese identificador o patente.',
      409
    );
  }
}

// Crea un vehículo
async function createVehicle(data) {
  const payload = validateVehicle({
    ...data,
    estado_operativo:
      data.estado_operativo === undefined
        ? 'operativo'
        : data.estado_operativo,
  });

  await checkVehicleDuplicate(payload);

  return Vehicle.create(payload);
}

// Edita un vehículo sin cambiar su identificador interno
async function updateVehicle(id, data) {
  const vehicleId = Number(id);

  if (!Number.isInteger(vehicleId) || vehicleId <= 0) {
    throw createError(
      'Identificador de vehículo inválido.',
      400
    );
  }

  const vehicle = await Vehicle.findByPk(vehicleId);

  if (!vehicle) {
    throw createError(
      'El vehículo no existe.',
      404
    );
  }

  const payload = validateVehicle({
    identificador:
      data.identificador === undefined
        ? vehicle.identificador
        : data.identificador,

    patente:
      data.patente === undefined
        ? vehicle.patente
        : data.patente,

    capacidad:
      data.capacidad === undefined
        ? vehicle.capacidad
        : data.capacidad,

    estado_operativo:
      data.estado_operativo === undefined
        ? vehicle.estado_operativo
        : data.estado_operativo,
  });

  await checkVehicleDuplicate(payload, vehicleId);

  await vehicle.update(payload);

  return vehicle;
}

module.exports = {
  getDrivers,
  createDriver,
  updateDriver,
  getVehicles,
  createVehicle,
  updateVehicle,
};
