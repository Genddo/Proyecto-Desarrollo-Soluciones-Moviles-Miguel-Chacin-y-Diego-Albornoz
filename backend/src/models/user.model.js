const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const User = sequelize.define('Usuario', {
  id_usuario: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },

  nombre: {
    type: DataTypes.TEXT,
    allowNull: false
  },

  alias: {
    type: DataTypes.TEXT,
    allowNull: true,
    unique: true
  },

  foto_url: {
    type: DataTypes.TEXT,
    allowNull: true
  },

  correo: {
    type: DataTypes.TEXT,
    allowNull: false,
    unique: true
  },

  correo_pendiente: {
    type: DataTypes.TEXT,
    allowNull: true
  },

  codigo_verificacion_correo: {
    type: DataTypes.TEXT,
    allowNull: true
  },

  telefono: {
    type: DataTypes.TEXT,
    allowNull: true,
    unique: true
  },

  password_hash: {
    type: DataTypes.TEXT,
    allowNull: true
  },

  proveedor: {
    type: DataTypes.TEXT,
    allowNull: false,
    defaultValue: 'local'
  },

  rol: {
    type: DataTypes.TEXT,
    allowNull: false,
    defaultValue: 'pasajero'
  },

  estado: {
    type: DataTypes.TEXT,
    allowNull: false,
    defaultValue: 'activo'
  },

  intentos_fallidos: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  },

  bloqueado_hasta: {
    type: DataTypes.DATE,
    allowNull: true
  }
}, {
  tableName: 'USUARIO',
  timestamps: false
});

module.exports = User;