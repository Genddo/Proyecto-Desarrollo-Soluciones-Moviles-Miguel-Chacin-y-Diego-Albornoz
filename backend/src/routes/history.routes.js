const express = require('express');
const router = express.Router();
const historyController = require('../controllers/history.controller');
const { requireAuth } = require('../middlewares/auth.middleware');

// ACC-07 - Historial personal del pasajero autenticado
router.get('/', requireAuth, historyController.getMyHistory);

module.exports = router;