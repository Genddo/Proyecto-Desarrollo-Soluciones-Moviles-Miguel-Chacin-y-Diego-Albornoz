const passengerTripService = require('../services/passengerTrip.service');

exports.getActiveLink = async (req, res) => {
  try {
    const idUsuario = req.query.id_usuario ?? req.params.idUsuario;
    const activeLink = await passengerTripService.getActiveLink(idUsuario);
    res.status(200).json({ success: true, data: activeLink });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
};

exports.linkToVehicle = async (req, res) => {
  try {
    const { codigo_vehiculo, id_usuario, metodo_vinculacion } = req.body;
    const link = await passengerTripService.linkToVehicle({
      codigo_vehiculo,
      id_usuario,
      metodo_vinculacion,
    });
    res.status(201).json({
      success: true,
      message: 'Vinculación exitosa con el vehículo',
      data: link,
    });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
};

exports.unlinkFromTrip = async (req, res) => {
  try {
    const { idVinculacion } = req.params;
    const result = await passengerTripService.unlinkFromTrip(idVinculacion);
    res.status(200).json({
      success: true,
      message: 'Vinculación finalizada con éxito',
      data: result,
    });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
};

exports.requestStop = async (req, res) => {
  try {
    const { id_vinculacion, id_paradero } = req.body;
    const request = await passengerTripService.requestStop({
      id_vinculacion,
      id_paradero,
    });
    res.status(201).json({
      success: true,
      message: 'Solicitud de parada enviada al conductor',
      data: request,
    });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
};

exports.getStopRequestStatus = async (req, res) => {
  try {
    const { idVinculacion } = req.params;
    const statusData = await passengerTripService.getStopRequestStatus(
      Number(idVinculacion)
    );
    res.status(200).json({ success: true, data: statusData });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
};