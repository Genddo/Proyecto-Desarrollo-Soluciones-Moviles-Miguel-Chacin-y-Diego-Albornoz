
const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

// Almacena los horarios planificados de cada viaje
const PlannedTrip = sequelize.define(
  'ViajePlanificado',
  {
    id_viaje: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      allowNull: false,
    },
    hora_inicio_plan: {
      type: DataTypes.STRING(5),
      allowNull: false,
    },
    hora_fin_plan: {
      type: DataTypes.STRING(5),
      allowNull: false,
    },
  },
  {
    tableName: 'VIAJE_PLANIFICADO',
    timestamps: false,
  }
);

module.exports = PlannedTrip;
