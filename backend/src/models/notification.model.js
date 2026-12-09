const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Notification = sequelize.define(
  'Notificacion',
  {
    id_notificacion: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    destinatario_tipo: { type: DataTypes.TEXT, allowNull: false }, // 'pasajero' | 'conductor' | 'admin'
    id_usuario: { type: DataTypes.INTEGER }, // null si es invitado
    id_vinculacion: { type: DataTypes.INTEGER }, // para seguimiento de invitados o viaje actual
    id_viaje: { type: DataTypes.INTEGER },
    id_linea: { type: DataTypes.INTEGER },
    tipo_evento: { type: DataTypes.TEXT, allowNull: false },
    event_key: { type: DataTypes.TEXT, allowNull: false, unique: true },
    titulo: { type: DataTypes.TEXT, allowNull: false },
    descripcion: { type: DataTypes.TEXT, allowNull: false },
    fecha_hora: { type: DataTypes.TEXT, allowNull: false },
    leida: { type: DataTypes.INTEGER, defaultValue: 0 },
  },
  { tableName: 'NOTIFICACION', timestamps: false }
);

module.exports = Notification;