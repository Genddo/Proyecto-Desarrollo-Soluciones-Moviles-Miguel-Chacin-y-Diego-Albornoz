
const express = require('express');

const router = express.Router();

const notificationController = require(
  '../controllers/notification.controller'
);

const adminNotificationService = require(
  '../services/adminNotification.service'
);

const {
  requireAuth,
  requireRole,
} = require('../middlewares/auth.middleware');

// NTF-01: Consulta las notificaciones del pasajero.
router.get(
  '/passenger',
  notificationController.getPassengerNotifications
);

// NTF-02: Consulta las notificaciones del conductor.
router.get(
  '/driver',
  notificationController.getDriverNotifications
);

// NTF-03: Consulta las notificaciones del administrador.
// Solo permite el acceso a usuarios con rol administrador.
router.get(
  '/admin',
  requireAuth,
  requireRole('admin'),
  async (req, res) => {
    try {
      const adminId = Number(req.user.id_usuario);

      const notifications =
        await adminNotificationService.getNotifications(
          adminId
        );

      return res.status(200).json({
        success: true,
        data: notifications,
      });
    } catch (error) {
      console.error(
        'Error NTF-03:',
        error
      );

      return res.status(500).json({
        success: false,
        message:
          'No se pudieron consultar las notificaciones del administrador.',
      });
    }
  }
);

// Marca una notificación como leída.
router.patch(
  '/:id/read',
  notificationController.markAsRead
);

module.exports = router;
