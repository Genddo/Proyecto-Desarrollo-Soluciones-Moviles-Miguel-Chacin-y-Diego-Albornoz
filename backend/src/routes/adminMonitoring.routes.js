
const express = require('express');

const {
  requireAuth,
  requireRole,
} = require('../middlewares/auth.middleware');

const monitoringService = require(
  '../services/adminMonitoring.service'
);

const router = express.Router();

// Solo los administradores pueden monitorear la operación
router.use(requireAuth);
router.use(requireRole('admin'));

// Devuelve vehículos en circulación y estado operativo
router.get('/', async (req, res) => {
  try {
    const data = await monitoringService.getOperation();

    return res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    console.error('ADM-04:', error);

    return res.status(500).json({
      success: false,
      message:
        'No se pudo consultar el monitoreo operativo.',
    });
  }
});

module.exports = router;
