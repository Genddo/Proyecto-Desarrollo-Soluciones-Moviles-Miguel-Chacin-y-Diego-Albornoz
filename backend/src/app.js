
const express = require('express');
const cors = require('cors');

const tripRoutes = require('./routes/trip.routes');
const passengerTripRoutes = require('./routes/passengerTrip.routes');
const authRoutes = require('./routes/auth.routes');
const historyRoutes = require('./routes/history.routes');
const redRoutes = require('./routes/red.routes');
const favoriteRoutes = require('./routes/favorite.routes');
const shiftRoutes = require('./routes/shift.routes');
const notificationRoutes = require('./routes/notification.routes');

const adminNetworkRoutes = require(
  './routes/adminNetwork.routes'
);

const adminFleetRoutes = require(
  './routes/adminFleet.routes'
);

const adminMonitoringRoutes = require(
  './routes/adminMonitoring.routes'
);

const createApp = () => {
  const app = express();

  app.use(cors());
  app.use(express.json());

  // Comprueba el estado de la API
  app.get('/api/health', (req, res) => {
    res.json({
      status: 'OK',
      message:
        'Servidor de VoyBus funcionando correctamente',
    });
  });

  // Viajes, pasajeros y autenticación
  app.use('/api/trips', tripRoutes);
  app.use('/api/passenger', passengerTripRoutes);
  app.use('/api/auth', authRoutes);

  // Historial y turnos del conductor
  app.use('/api/history', historyRoutes);
  app.use('/api/shifts', shiftRoutes);

  // Notificaciones
  app.use('/api/notifications', notificationRoutes);

  // ADM-01: líneas, recorridos y paraderos
  app.use('/api/admin/network', adminNetworkRoutes);

  // ADM-02 y ADM-03: flota y turnos administrativos
  app.use('/api/admin/fleet', adminFleetRoutes);

  // ADM-04: monitoreo de la operación
  app.use('/api/admin/monitoring', adminMonitoringRoutes);

  // Favoritos y consultas públicas de la red
  app.use('/api/red/favorites', favoriteRoutes);
  app.use('/api/red', redRoutes);

  return app;
};

module.exports = createApp;
