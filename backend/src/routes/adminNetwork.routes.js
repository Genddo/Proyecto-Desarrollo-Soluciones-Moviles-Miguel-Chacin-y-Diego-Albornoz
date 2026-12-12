const express = require('express');

const adminNetworkController =
  require('../controllers/adminNetwork.controller');

const {
  requireAuth,
  requireRole
} = require('../middlewares/auth.middleware');

const router = express.Router();

// Todas las rutas de este módulo requieren autenticación
router.use(requireAuth);

// Todas las rutas de este módulo son exclusivas para administradores
router.use(requireRole('admin'));


// =====================================================
// LINEAS
// =====================================================

// Obtiene todas las líneas para su administración
router.get(
  '/lines',
  adminNetworkController.getLines
);

// Crea una nueva línea
router.post(
  '/lines',
  adminNetworkController.createLine
);

// Modifica una línea existente
router.put(
  '/lines/:idLinea',
  adminNetworkController.updateLine
);


// =====================================================
// PARADEROS
// =====================================================

// Obtiene todos los paraderos para su administración
router.get(
  '/stops',
  adminNetworkController.getStops
);

// Crea un nuevo paradero
router.post(
  '/stops',
  adminNetworkController.createStop
);

// Modifica un paradero existente
router.put(
  '/stops/:idParadero',
  adminNetworkController.updateStop
);


// =====================================================
// RECORRIDOS
// =====================================================

// Obtiene todos los recorridos con su línea y paraderos
router.get(
  '/routes',
  adminNetworkController.getRoutes
);

// Obtiene el detalle de un recorrido específico
router.get(
  '/routes/:idRecorrido',
  adminNetworkController.getRouteDetail
);

// Crea un nuevo recorrido
router.post(
  '/routes',
  adminNetworkController.createRoute
);

// Modifica los datos de un recorrido
router.put(
  '/routes/:idRecorrido',
  adminNetworkController.updateRoute
);


// =====================================================
// PARADEROS ASOCIADOS AL RECORRIDO
// =====================================================

// Define y ordena los paraderos que pertenecen al recorrido
router.put(
  '/routes/:idRecorrido/stops',
  adminNetworkController.setRouteStops
);

module.exports = router;