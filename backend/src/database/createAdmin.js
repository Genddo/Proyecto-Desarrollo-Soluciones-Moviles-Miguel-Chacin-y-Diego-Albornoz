const bcrypt = require('bcryptjs');
const { DataTypes } = require('sequelize');

const {
  sequelize,
  User
} = require('../models');

async function ensureUserSchema() {
  const queryInterface =
    sequelize.getQueryInterface();

  const table =
    await queryInterface.describeTable(
      'USUARIO'
    );

  if (!table.alias) {
    console.log(
      'Agregando columna alias...'
    );

    await queryInterface.addColumn(
      'USUARIO',
      'alias',
      {
        type: DataTypes.TEXT,
        allowNull: true
      }
    );
  }

  if (!table.foto_url) {
    console.log(
      'Agregando columna foto_url...'
    );

    await queryInterface.addColumn(
      'USUARIO',
      'foto_url',
      {
        type: DataTypes.TEXT,
        allowNull: true
      }
    );
  }

  if (!table.correo_pendiente) {
    console.log(
      'Agregando columna correo_pendiente...'
    );

    await queryInterface.addColumn(
      'USUARIO',
      'correo_pendiente',
      {
        type: DataTypes.TEXT,
        allowNull: true
      }
    );
  }

  if (
    !table.codigo_verificacion_correo
  ) {
    console.log(
      'Agregando columna codigo_verificacion_correo...'
    );

    await queryInterface.addColumn(
      'USUARIO',
      'codigo_verificacion_correo',
      {
        type: DataTypes.TEXT,
        allowNull: true
      }
    );
  }

  if (!table.proveedor) {
    console.log(
      'Agregando columna proveedor...'
    );

    await queryInterface.addColumn(
      'USUARIO',
      'proveedor',
      {
        type: DataTypes.TEXT,
        allowNull: false,
        defaultValue: 'local'
      }
    );
  }

  console.log(
    'Estructura de USUARIO actualizada.'
  );
}

async function createAdmin() {
  try {
    await sequelize.authenticate();

    console.log(
      'Conexión a la base de datos correcta.'
    );

    await ensureUserSchema();

    const correo =
      'admin@voybus.cl';

    const existingAdmin =
      await User.findOne({
        where: {
          correo
        }
      });

    if (existingAdmin) {
      console.log(
        'El usuario administrador ya existe.'
      );

      console.log(
        'Correo: admin@voybus.cl'
      );

      console.log(
        'Contraseña: Admin123!'
      );

      process.exit(0);
    }

    const passwordHash =
      await bcrypt.hash(
        'Admin123!',
        10
      );

    const admin =
      await User.create({
        nombre:
          'Administrador VoyBus',

        correo:
          'admin@voybus.cl',

        telefono:
          '+56933333333',

        password_hash:
          passwordHash,

        proveedor:
          'local',

        rol:
          'admin',

        estado:
          'activo',

        intentos_fallidos:
          0,

        bloqueado_hasta:
          null
      });

    console.log(
      'Administrador creado correctamente.'
    );

    console.log(
      `ID: ${admin.id_usuario}`
    );

    console.log(
      'Correo: admin@voybus.cl'
    );

    console.log(
      'Contraseña: Admin123!'
    );

    process.exit(0);
  } catch (error) {
    console.error(
      'Error al crear el administrador:',
      error
    );

    process.exit(1);
  }
}

createAdmin();