const shiftService = require('../services/shift.service');

exports.getDriverShifts = async (req, res) => {
  try {
    const idConductor = Number(req.query.id_conductor || 1);
    const shifts = await shiftService.getDriverShifts(idConductor);
    res.status(200).json({ success: true, data: shifts });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
};

exports.startShift = async (req, res) => {
  try {
    const result = await shiftService.startShift(req.body);
    res.status(200).json({ success: true, message: 'Turno iniciado', data: result });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
};

exports.endShift = async (req, res) => {
  try {
    const result = await shiftService.endShift(req.body);
    res.status(200).json({ success: true, message: 'Turno finalizado', data: result });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
};

exports.reportIncident = async (req, res) => {
  try {
    const result = await shiftService.reportIncident(req.body);
    res.status(201).json({ success: true, message: 'Incidencia registrada', data: result });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
};