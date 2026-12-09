const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const VehicleIncident = sequelize.define(
  'IncidenciaVehiculo',
  {
    id_incidencia: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    id_vehiculo: { type: DataTypes.INTEGER, allowNull: false },
    id_turno: { type: DataTypes.INTEGER },
    id_viaje: { type: DataTypes.INTEGER },
    id_conductor: { type: DataTypes.INTEGER, allowNull: false },
    tipo: { type: DataTypes.TEXT, defaultValue: 'estado_vehiculo' }, // 'estado_vehiculo', 'vehiculo', 'recorrido'
    estado_reportado: { type: DataTypes.TEXT }, // 'operativo', 'operativo_con_observaciones', 'fuera_de_servicio'
    descripcion: { type: DataTypes.TEXT, allowNull: false },
    fecha_registro: { type: DataTypes.TEXT, allowNull: false },
  },
  { tableName: 'INCIDENCIA_VEHICULO', timestamps: false }
);

module.exports = VehicleIncident;