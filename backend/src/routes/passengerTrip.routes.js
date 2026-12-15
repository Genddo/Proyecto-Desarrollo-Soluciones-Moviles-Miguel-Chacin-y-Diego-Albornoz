const express = require('express');
const router = express.Router();
const passengerTripController = require('../controllers/passengerTrip.controller');

// Rutas para el pasajero (VIA-01, VIA-02 y VIA-03)
router.get('/active-link', passengerTripController.getActiveLink);
router.post('/link', passengerTripController.linkToVehicle);
router.post('/unlink/:idVinculacion', passengerTripController.unlinkFromTrip);
router.post('/request-stop', passengerTripController.requestStop);
router.get(
  '/stop-status/:idVinculacion',
  passengerTripController.getStopRequestStatus
);

module.exports = router;