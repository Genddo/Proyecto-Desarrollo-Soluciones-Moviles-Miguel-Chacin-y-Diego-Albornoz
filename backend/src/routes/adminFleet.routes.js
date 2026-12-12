
const express = require('express');

const adminFleetController =
  require('../controllers/adminFleet.controller');

const adminShiftController =
  require('../controllers/adminShift.controller');

const {
  requireAuth,
  requireRole,
} = require('../middlewares/auth.middleware');

const router = express.Router();

// Protege todas las funciones administrativas
router.use(requireAuth);
router.use(requireRole('admin'));

// Administración de conductores
router.get('/drivers', adminFleetController.getDrivers);
router.post('/drivers', adminFleetController.createDriver);
router.put('/drivers/:id', adminFleetController.updateDriver);

// Administración de vehículos
router.get('/vehicles', adminFleetController.getVehicles);
router.post('/vehicles', adminFleetController.createVehicle);
router.put('/vehicles/:id', adminFleetController.updateVehicle);

// ADM-03: gestión de turnos y viajes planificados
router.get('/shifts', adminShiftController.getShifts);
router.post('/shifts', adminShiftController.createShift);
router.put('/shifts/:id', adminShiftController.updateShift);

module.exports = router;
