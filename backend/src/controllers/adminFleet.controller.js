
const adminFleetService =
  require('../services/adminFleet.service');

// Centraliza las respuestas de error
function handleError(res, error, defaultMessage) {
  console.error(defaultMessage, error.message);

  if (error.status) {
    return res.status(error.status).json({
      success: false,
      message: error.message,
    });
  }

  if (error.name === 'SequelizeUniqueConstraintError') {
    return res.status(409).json({
      success: false,
      message: 'Ya existe un registro con esos datos.',
    });
  }

  return res.status(500).json({
    success: false,
    message: defaultMessage,
  });
}

// Consulta los conductores
async function getDrivers(req, res) {
  try {
    const data = await adminFleetService.getDrivers();

    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    return handleError(
      res,
      error,
      'No se pudieron obtener los conductores.'
    );
  }
}

// Registra un conductor
async function createDriver(req, res) {
  try {
    const data = await adminFleetService.createDriver(
      req.body ?? {}
    );

    return res.status(201).json({
      success: true,
      message: 'Conductor creado correctamente.',
      data,
    });
  } catch (error) {
    return handleError(
      res,
      error,
      'No se pudo crear el conductor.'
    );
  }
}

// Actualiza un conductor
async function updateDriver(req, res) {
  try {
    const data = await adminFleetService.updateDriver(
      req.params.id,
      req.body ?? {}
    );

    return res.status(200).json({
      success: true,
      message: 'Conductor actualizado correctamente.',
      data,
    });
  } catch (error) {
    return handleError(
      res,
      error,
      'No se pudo actualizar el conductor.'
    );
  }
}

// Consulta los vehículos
async function getVehicles(req, res) {
  try {
    const data = await adminFleetService.getVehicles();

    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    return handleError(
      res,
      error,
      'No se pudieron obtener los vehículos.'
    );
  }
}

// Registra un vehículo
async function createVehicle(req, res) {
  try {
    const data = await adminFleetService.createVehicle(
      req.body ?? {}
    );

    return res.status(201).json({
      success: true,
      message: 'Vehículo creado correctamente.',
      data,
    });
  } catch (error) {
    return handleError(
      res,
      error,
      'No se pudo crear el vehículo.'
    );
  }
}

// Actualiza un vehículo
async function updateVehicle(req, res) {
  try {
    const data = await adminFleetService.updateVehicle(
      req.params.id,
      req.body ?? {}
    );

    return res.status(200).json({
      success: true,
      message: 'Vehículo actualizado correctamente.',
      data,
    });
  } catch (error) {
    return handleError(
      res,
      error,
      'No se pudo actualizar el vehículo.'
    );
  }
}

module.exports = {
  getDrivers,
  createDriver,
  updateDriver,
  getVehicles,
  createVehicle,
  updateVehicle,
};
