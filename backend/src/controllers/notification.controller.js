const notificationService = require('../services/notification.service');

exports.getPassengerNotifications = async (req, res) => {
  try {
    const id_usuario = req.query.id_usuario ? Number(req.query.id_usuario) : null;
    const id_vinculacion = req.query.id_vinculacion ? Number(req.query.id_vinculacion) : null;
    const list = await notificationService.getPassengerNotifications({ id_usuario, id_vinculacion });
    res.status(200).json({ success: true, data: list });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
};

exports.getDriverNotifications = async (req, res) => {
  try {
    const id_conductor = req.query.id_conductor ? Number(req.query.id_conductor) : 1;
    const list = await notificationService.getDriverNotifications(id_conductor);
    res.status(200).json({ success: true, data: list });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
};

exports.markAsRead = async (req, res) => {
  try {
    const updated = await notificationService.markAsRead(Number(req.params.id));
    res.status(200).json({ success: true, data: updated });
  } catch (error) {
    res.status(400).json({ success: false, error: error.message });
  }
};