
const service = require('../services/adminShift.service');

// Responde con mensajes de error controlados
function handleError(res, error) {
  console.error('ADM-03:', error.message);

  return res.status(error.status || 500).json({
    success: false,
    message: error.status
      ? error.message
      : 'No se pudo completar la operación.',
  });
}

// Lista los turnos y sus viajes programados
async function getShifts(req, res) {
  try {
    const data = await service.getShifts();

    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    return handleError(res, error);
  }
}

// Crea un turno y sus viajes
async function createShift(req, res) {
  try {
    const data = await service.createShift(req.body ?? {});

    return res.status(201).json({
      success: true,
      message: 'Turno creado correctamente.',
      data,
    });
  } catch (error) {
    return handleError(res, error);
  }
}

// Reprograma un turno existente
async function updateShift(req, res) {
  try {
    const data = await service.updateShift(
      req.params.id,
      req.body ?? {}
    );

    return res.status(200).json({
      success: true,
      message: 'Turno actualizado correctamente.',
      data,
    });
  } catch (error) {
    return handleError(res, error);
  }
}

module.exports = {
  getShifts,
  createShift,
  updateShift,
};
