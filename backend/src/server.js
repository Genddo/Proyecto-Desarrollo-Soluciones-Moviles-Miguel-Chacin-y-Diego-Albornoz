require('dotenv').config();

const createApp = require('./app');
const sequelize = require('./config/database');
const tripSimulator = require('./services/tripSimulator.service');

const PORT = process.env.PORT || 8080;
const app = createApp();

const startServer = async () => {
  try {
    await sequelize.authenticate();

    console.log(
      'Conexión a la base de datos SQLite establecida con éxito.'
    );

    await sequelize.sync();

    app.listen(PORT, () => {
      console.log(
        `Servidor corriendo en http://localhost:${PORT}`
      );
      tripSimulator.start();
    });
  } catch (error) {
    console.error(
      'No se pudo conectar a la base de datos:',
      error
    );
  }
};

startServer();