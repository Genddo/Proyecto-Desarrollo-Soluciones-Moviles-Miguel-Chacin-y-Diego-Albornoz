const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Shift = sequelize.define(
  'Turno',
  {
    id_turno: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    id_conductor: { type: DataTypes.INTEGER, allowNull: false },
    id_vehiculo: { type: DataTypes.INTEGER, allowNull: false },
    id_recorrido: { type: DataTypes.INTEGER },
    fecha_turno: { type: DataTypes.TEXT, allowNull: false }, // YYYY-MM-DD
    hora_inicio_plan: { type: DataTypes.TEXT, allowNull: false }, // ISO o HH:mm
    hora_fin_plan: { type: DataTypes.TEXT, allowNull: false },
    hora_inicio_real: { type: DataTypes.TEXT },
    hora_fin_real: { type: DataTypes.TEXT },
    tolerancia_minutos: { type: DataTypes.INTEGER, defaultValue: 5 },
    estado_turno: { type: DataTypes.TEXT, defaultValue: 'programado' }, // 'programado', 'en_curso', 'finalizado'
    estado_vehiculo_recepcion: { type: DataTypes.TEXT },
    estado_vehiculo_entrega: { type: DataTypes.TEXT },
    observacion_cumplimiento: { type: DataTypes.TEXT },
    justificacion_desvio: { type: DataTypes.TEXT },
  },
  { tableName: 'TURNO', timestamps: false }
);

module.exports = Shift;