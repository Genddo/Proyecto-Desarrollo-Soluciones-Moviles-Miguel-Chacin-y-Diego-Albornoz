const express = require('express');
const router = express.Router();
const shiftController = require('../controllers/shift.controller');

router.get('/', shiftController.getDriverShifts);
router.post('/start', shiftController.startShift);
router.post('/end', shiftController.endShift);
router.post('/incidents', shiftController.reportIncident);

module.exports = router;