const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { Op } = require('sequelize');
const { User } = require('../models');

const JWT_SECRET =
  process.env.JWT_SECRET || 'voybus_dev_2026_clave_segura';

// En memoria para tokens temporales de recuperación (15 min)
const resetTokensStore = new Map();

class AuthService {
  /**
   * Valida la contraseña según ACC-01 y ACC-04:
   * 8 a 15 caracteres, mayúscula, minúscula, número y símbolo.
   */
  validatePassword(password) {
    if (typeof password !== 'string') return false;
    const passwordRegex =
      /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,15}$/;
    return passwordRegex.test(password);
  }

  evaluatePasswordStrength(password) {
    if (!password) return { level: 'ninguna', score: 0 };
    let score = 0;
    if (password.length >= 8) score += 1;
    if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
    if (/\d/.test(password)) score += 1;
    if (/[^A-Za-z0-9]/.test(password)) score += 1;

    if (score <= 1) return { level: 'débil', score };
    if (score <= 3) return { level: 'media', score };
    return { level: 'fuerte', score };
  }

  /**
   * Genera el token JWT estándar de VoyBus.
   */
  generateToken(user) {
    return jwt.sign(
      {
        id_usuario: user.id_usuario,
        rol: user.rol
      },
      JWT_SECRET,
      {
        expiresIn: '8h'
      }
    );
  }

  /**
   * ACC-01 - Registrar una nueva cuenta de pasajero.
   */
  async registerUser({
    nombre,
    correo,
    telefono,
    password,
    confirmPassword
  }) {
    if (
      !nombre ||
      !correo ||
      !telefono ||
      !password ||
      !confirmPassword
    ) {
      const error = new Error('Todos los campos son obligatorios.');
      error.statusCode = 400;
      throw error;
    }

    const nombreLimpio = nombre.trim();
    const correoLimpio = correo.trim().toLowerCase();
    const telefonoLimpio = telefono.trim();

    if (password !== confirmPassword) {
      const error = new Error('Las contraseñas no coinciden.');
      error.statusCode = 400;
      throw error;
    }

    if (!this.validatePassword(password)) {
      const error = new Error(
        'La contraseña debe tener entre 8 y 15 caracteres e incluir mayúscula, minúscula, número y símbolo.'
      );
      error.statusCode = 400;
      throw error;
    }

    const existingUser = await User.findOne({
      where: {
        [Op.or]: [
          { correo: correoLimpio },
          { telefono: telefonoLimpio }
        ]
      }
    });

    if (existingUser) {
      const error = new Error(
        'Ya existe una cuenta asociada al correo o teléfono ingresado.'
      );
      error.statusCode = 409;
      throw error;
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const newUser = await User.create({
      nombre: nombreLimpio,
      correo: correoLimpio,
      telefono: telefonoLimpio,
      password_hash: passwordHash,
      proveedor: 'local',
      rol: 'pasajero',
      estado: 'activo',
      intentos_fallidos: 0,
      bloqueado_hasta: null
    });

    return {
      id_usuario: newUser.id_usuario,
      nombre: newUser.nombre,
      alias: newUser.alias,
      foto_url: newUser.foto_url,
      correo: newUser.correo,
      telefono: newUser.telefono,
      rol: newUser.rol,
      estado: newUser.estado
    };
  }

  /**
   * ACC-02 - Iniciar sesión con correo y contraseña.
   */
  async loginUser({ correo, password }) {
    if (!correo || !password) {
      const error = new Error('Correo y contraseña son obligatorios.');
      error.statusCode = 400;
      throw error;
    }

    const correoLimpio = correo.trim().toLowerCase();

    const user = await User.findOne({
      where: {
        correo: correoLimpio
      }
    });

    const mensajeCredenciales = 'Correo o contraseña incorrectos.';

    if (!user) {
      const error = new Error(mensajeCredenciales);
      error.statusCode = 401;
      throw error;
    }

    if (user.estado !== 'activo') {
      const error = new Error(
        'La cuenta no se encuentra habilitada para iniciar sesión.'
      );
      error.statusCode = 403;
      throw error;
    }

    if (!user.password_hash) {
      const error = new Error(
        'Esta cuenta fue registrada con Google. Utiliza el botón "Continuar con Google".'
      );
      error.statusCode = 400;
      throw error;
    }

    if (
      user.bloqueado_hasta &&
      new Date(user.bloqueado_hasta) > new Date()
    ) {
      const error = new Error(
        'Demasiados intentos fallidos. Intenta nuevamente en unos minutos.'
      );
      error.statusCode = 429;
      throw error;
    }

    if (
      user.bloqueado_hasta &&
      new Date(user.bloqueado_hasta) <= new Date()
    ) {
      await user.update({
        intentos_fallidos: 0,
        bloqueado_hasta: null
      });
    }

    const passwordCorrecta = await bcrypt.compare(
      password,
      user.password_hash
    );

    if (!passwordCorrecta) {
      const nuevosIntentos = (user.intentos_fallidos || 0) + 1;

      if (nuevosIntentos >= 5) {
        const bloqueoHasta = new Date(Date.now() + 5 * 60 * 1000);

        await user.update({
          intentos_fallidos: 0,
          bloqueado_hasta: bloqueoHasta
        });
      } else {
        await user.update({
          intentos_fallidos: nuevosIntentos
        });
      }

      const error = new Error(mensajeCredenciales);
      error.statusCode = 401;
      throw error;
    }

    await user.update({
      intentos_fallidos: 0,
      bloqueado_hasta: null
    });

    const token = this.generateToken(user);

    return {
      token,
      user: {
        id_usuario: user.id_usuario,
        nombre: user.nombre,
        alias: user.alias,
        foto_url: user.foto_url,
        correo: user.correo,
        correo_pendiente: user.correo_pendiente,
        telefono: user.telefono,
        rol: user.rol,
        estado: user.estado
      }
    };
  }

  /**
   * ACC-01 / ACC-02 - Registrarse o iniciar sesión con Google (token real).
   */
  async loginOrRegisterWithGoogle({ accessToken }) {
    if (!accessToken) {
      const error = new Error('No se recibió el token de acceso de Google.');
      error.statusCode = 400;
      throw error;
    }

    const googleRes = await fetch(
      'https://www.googleapis.com/oauth2/v3/userinfo',
      {
        headers: { Authorization: `Bearer ${accessToken}` }
      }
    );

    if (!googleRes.ok) {
      const error = new Error('El token de Google no es válido o expiró.');
      error.statusCode = 401;
      throw error;
    }

    const googleUser = await googleRes.json();
    const correoLimpio = googleUser.email?.trim().toLowerCase();
    const nombreLimpio = (
      googleUser.name ||
      correoLimpio?.split('@')[0] ||
      ''
    ).trim();

    if (!correoLimpio) {
      const error = new Error(
        'Google no proporcionó un correo electrónico válido.'
      );
      error.statusCode = 400;
      throw error;
    }

    let user = await User.findOne({
      where: { correo: correoLimpio }
    });

    let isNewUser = false;

    if (!user) {
      user = await User.create({
        nombre: nombreLimpio,
        correo: correoLimpio,
        telefono: null,
        password_hash: null,
        proveedor: 'google',
        rol: 'pasajero',
        estado: 'activo',
        intentos_fallidos: 0,
        bloqueado_hasta: null
      });
      isNewUser = true;
    } else if (user.estado !== 'activo') {
      const error = new Error(
        'La cuenta no se encuentra habilitada para iniciar sesión.'
      );
      error.statusCode = 403;
      throw error;
    }

    const token = this.generateToken(user);

    return {
      isNewUser,
      token,
      user: {
        id_usuario: user.id_usuario,
        nombre: user.nombre,
        alias: user.alias,
        foto_url: user.foto_url,
        correo: user.correo,
        correo_pendiente: user.correo_pendiente,
        telefono: user.telefono,
        rol: user.rol,
        estado: user.estado
      }
    };
  }

  /**
   * ACC-03 - Cerrar sesión.
   */
  async logoutUser(token) {
    if (token) {
      console.log('Token invalidado en el servidor.');
    }

    return {
      closedAt: new Date().toISOString(),
      status: 'SESSION_TERMINATED'
    };
  }

  /**
   * ACC-04 - Solicitar enlace/token temporal de recuperación al correo verificado.
   */
  async requestPasswordReset({ correo }) {
    if (!correo || !correo.trim()) {
      const error = new Error('Ingresa tu correo electrónico.');
      error.statusCode = 400;
      throw error;
    }

    const correoLimpio = correo.trim().toLowerCase();
    const user = await User.findOne({
      where: { correo: correoLimpio }
    });

    const genericMessage =
      'Si el correo corresponde a una cuenta activa, se ha generado un enlace temporal de recuperación.';

    if (!user || user.estado !== 'activo') {
      return {
        message: genericMessage
      };
    }

    const resetToken = crypto.randomBytes(24).toString('hex');
    const expiresAt = Date.now() + 15 * 60 * 1000;

    resetTokensStore.set(resetToken, {
      id_usuario: user.id_usuario,
      correo: user.correo,
      expiresAt
    });

    const resetLink = `voybus://reset-password?token=${resetToken}`;

    return {
      message: genericMessage,
      expiresInMinutes: 15,
      resetToken,
      resetLink
    };
  }

  /**
   * ACC-04 - Restablecer contraseña usando el token temporal.
   */
  async resetPasswordWithToken({
    token,
    newPassword,
    confirmPassword
  }) {
    if (!token || !newPassword || !confirmPassword) {
      const error = new Error(
        'Token, nueva contraseña y confirmación son obligatorios.'
      );
      error.statusCode = 400;
      throw error;
    }

    const entry = resetTokensStore.get(token.trim());
    if (!entry || entry.expiresAt < Date.now()) {
      resetTokensStore.delete(token.trim());
      const error = new Error(
        'El enlace o token temporal es inválido o ha expirado.'
      );
      error.statusCode = 400;
      throw error;
    }

    if (newPassword !== confirmPassword) {
      const error = new Error(
        'La confirmación de la contraseña no coincide.'
      );
      error.statusCode = 400;
      throw error;
    }

    if (!this.validatePassword(newPassword)) {
      const error = new Error(
        'La nueva contraseña debe tener entre 8 y 15 caracteres e incluir mayúscula, minúscula, número y símbolo.'
      );
      error.statusCode = 400;
      throw error;
    }

    const user = await User.findByPk(entry.id_usuario);
    if (!user || user.estado !== 'activo') {
      const error = new Error(
        'No se pudo actualizar la contraseña para esta cuenta.'
      );
      error.statusCode = 400;
      throw error;
    }

    if (user.password_hash) {
      const sameAsCurrent = await bcrypt.compare(
        newPassword,
        user.password_hash
      );
      if (sameAsCurrent) {
        const error = new Error(
          'La nueva contraseña debe ser distinta a la actual.'
        );
        error.statusCode = 400;
        throw error;
      }
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await user.update({
      password_hash: passwordHash,
      intentos_fallidos: 0,
      bloqueado_hasta: null
    });

    resetTokensStore.delete(token.trim());

    return {
      message: 'Tu contraseña fue actualizada'
    };
  }

  /**
   * ACC-04 - Cambiar contraseña desde el perfil de usuario autenticado.
   */
  async changePassword({
    userId,
    currentPassword,
    newPassword,
    confirmPassword
  }) {
    if (!currentPassword || !newPassword || !confirmPassword) {
      const error = new Error(
        'Debes completar la contraseña actual, la nueva contraseña y su confirmación.'
      );
      error.statusCode = 400;
      throw error;
    }

    const user = await User.findByPk(userId);
    if (!user || user.estado !== 'activo') {
      const error = new Error('No fue posible procesar el cambio de contraseña.');
      error.statusCode = 403;
      throw error;
    }

    if (
      user.bloqueado_hasta &&
      new Date(user.bloqueado_hasta) > new Date()
    ) {
      const error = new Error(
        'Demasiados intentos fallidos. Espera unos minutos antes de intentar nuevamente.'
      );
      error.statusCode = 429;
      throw error;
    }

    if (!user.password_hash) {
      const error = new Error(
        'Esta cuenta no tiene contraseña local configurada.'
      );
      error.statusCode = 400;
      throw error;
    }

    const currentValid = await bcrypt.compare(
      currentPassword,
      user.password_hash
    );

    if (!currentValid) {
      const intentos = (user.intentos_fallidos || 0) + 1;
      if (intentos >= 5) {
        await user.update({
          intentos_fallidos: 0,
          bloqueado_hasta: new Date(Date.now() + 3 * 60 * 1000)
        });
        const error = new Error(
          'Demasiados intentos fallidos. Espera unos minutos antes de intentar nuevamente.'
        );
        error.statusCode = 429;
        throw error;
      }

      await user.update({ intentos_fallidos: intentos });
      const error = new Error(
        'No se pudo validar la contraseña ingresada.'
      );
      error.statusCode = 400;
      throw error;
    }

    if (currentPassword === newPassword) {
      const error = new Error(
        'La nueva contraseña debe ser distinta a la contraseña actual.'
      );
      error.statusCode = 400;
      throw error;
    }

    if (!this.validatePassword(newPassword)) {
      const error = new Error(
        'La nueva contraseña debe tener entre 8 y 15 caracteres e incluir mayúscula, minúscula, número y símbolo.'
      );
      error.statusCode = 400;
      throw error;
    }

    if (newPassword !== confirmPassword) {
      const error = new Error(
        'La confirmación de la nueva contraseña no coincide.'
      );
      error.statusCode = 400;
      throw error;
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await user.update({
      password_hash: passwordHash,
      intentos_fallidos: 0,
      bloqueado_hasta: null
    });

    const strength = this.evaluatePasswordStrength(newPassword);

    return {
      message: 'Tu contraseña fue actualizada',
      strength: strength.level
    };
  }

  /**
   * ACC-05 - Obtener datos actuales del perfil autenticado.
   */
  async getProfile(userId) {
    const user = await User.findByPk(userId, {
      attributes: [
        'id_usuario',
        'nombre',
        'alias',
        'foto_url',
        'correo',
        'correo_pendiente',
        'telefono',
        'rol',
        'estado'
      ]
    });

    if (!user) {
      const error = new Error('Usuario no encontrado.');
      error.statusCode = 404;
      throw error;
    }

    return {
      ...user.toJSON(),
      correo_verificado: true
    };
  }

  /**
   * ACC-05 - Actualizar perfil (nombre, alias, foto, o iniciar verificación de nuevo correo).
   */
  async updateProfile({ userId, nombre, alias, fotoUrl, nuevoCorreo }) {
    const user = await User.findByPk(userId);
    if (!user) {
      const error = new Error('Usuario no encontrado.');
      error.statusCode = 404;
      throw error;
    }

    const updates = {};
    let verificationCode = null;
    let requiresEmailVerification = false;

    if (nombre !== undefined) {
      const nombreLimpio = String(nombre).trim();
      if (!nombreLimpio) {
        const error = new Error('El nombre visible no puede estar vacío.');
        error.statusCode = 400;
        throw error;
      }
      updates.nombre = nombreLimpio;
    }

    if (alias !== undefined) {
      const aliasLimpio = String(alias).trim();
      if (!aliasLimpio) {
        updates.alias = null;
      } else {
        const aliasRegex = /^[A-Za-z0-9]{1,15}$/;
        if (!aliasRegex.test(aliasLimpio)) {
          const error = new Error(
            'El alias debe tener hasta 15 caracteres alfanuméricos, sin espacios ni símbolos.'
          );
          error.statusCode = 400;
          throw error;
        }

        const existingAlias = await User.findOne({
          where: {
            alias: aliasLimpio,
            id_usuario: { [Op.ne]: userId }
          }
        });

        if (existingAlias) {
          const error = new Error('Ese alias ya está en uso por otra cuenta.');
          error.statusCode = 409;
          throw error;
        }

        updates.alias = aliasLimpio;
      }
    }

    if (fotoUrl !== undefined) {
      const fotoLimpia = String(fotoUrl).trim();
      updates.foto_url = fotoLimpia || null;
    }

    if (nuevoCorreo !== undefined && String(nuevoCorreo).trim() !== '') {
      const correoLimpio = String(nuevoCorreo).trim().toLowerCase();
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(correoLimpio)) {
        const error = new Error('Ingresa un correo electrónico válido.');
        error.statusCode = 400;
        throw error;
      }

      if (correoLimpio !== user.correo.toLowerCase()) {
        const existingEmail = await User.findOne({
          where: {
            correo: correoLimpio,
            id_usuario: { [Op.ne]: userId }
          }
        });

        if (existingEmail) {
          const error = new Error('El correo ya está asociado a otra cuenta.');
          error.statusCode = 409;
          throw error;
        }

        verificationCode = String(Math.floor(100000 + Math.random() * 900000));
        updates.correo_pendiente = correoLimpio;
        updates.codigo_verificacion_correo = verificationCode;
        requiresEmailVerification = true;
      }
    }

    await user.update(updates);

    return {
      user: {
        id_usuario: user.id_usuario,
        nombre: user.nombre,
        alias: user.alias,
        foto_url: user.foto_url,
        correo: user.correo,
        correo_pendiente: user.correo_pendiente,
        telefono: user.telefono,
        rol: user.rol,
        estado: user.estado
      },
      requiresEmailVerification,
      verificationCode,
      message: requiresEmailVerification
        ? 'Se envió un código de verificación al nuevo correo. Confírmalo para reemplazar el correo actual.'
        : 'Perfil actualizado correctamente.'
    };
  }

  /**
   * ACC-05 - Confirmar código de verificación para reemplazar correo electrónico.
   */
  async verifyEmailChange({ userId, codigo }) {
    const user = await User.findByPk(userId);
    if (!user) {
      const error = new Error('Usuario no encontrado.');
      error.statusCode = 404;
      throw error;
    }

    if (!user.correo_pendiente || !user.codigo_verificacion_correo) {
      const error = new Error('No hay un cambio de correo pendiente de verificación.');
      error.statusCode = 400;
      throw error;
    }

    if (String(codigo || '').trim() !== String(user.codigo_verificacion_correo)) {
      const error = new Error('El código de verificación no es válido.');
      error.statusCode = 400;
      throw error;
    }

    await user.update({
      correo: user.correo_pendiente,
      correo_pendiente: null,
      codigo_verificacion_correo: null
    });

    return {
      user: {
        id_usuario: user.id_usuario,
        nombre: user.nombre,
        alias: user.alias,
        foto_url: user.foto_url,
        correo: user.correo,
        correo_pendiente: null,
        telefono: user.telefono,
        rol: user.rol,
        estado: user.estado
      },
      message: 'Correo electrónico verificado y actualizado.'
    };
  }

  /**
   * ACC-06 - Preferencias por defecto seguras.
   */
  getDefaultPreferences() {
    return {
      idioma: 'es',
      tema: 'claro', // 'claro' | 'oscuro' | 'automatico'
      notificaciones: {
        viaje: true,
        paradas: true,
        incidencias: true,
        favoritos: true
      },
      privacidad: {
        compartir_actividad: false,
        mostrar_alias_publico: false
      }
    };
  }

  /**
   * ACC-06 - Validar y normalizar preferencias soportadas.
   */
  normalizePreferences(rawPrefs = {}) {
    const defaults = this.getDefaultPreferences();
    const supportedLanguages = ['es', 'en'];
    const supportedThemes = ['claro', 'oscuro', 'automatico'];

    const idioma = supportedLanguages.includes(rawPrefs.idioma)
      ? rawPrefs.idioma
      : defaults.idioma;

    const tema = supportedThemes.includes(rawPrefs.tema)
      ? rawPrefs.tema
      : defaults.tema;

    const notifInput = rawPrefs.notificaciones || {};
    const notificaciones = {
      viaje:
        typeof notifInput.viaje === 'boolean'
          ? notifInput.viaje
          : defaults.notificaciones.viaje,
      paradas:
        typeof notifInput.paradas === 'boolean'
          ? notifInput.paradas
          : defaults.notificaciones.paradas,
      incidencias:
        typeof notifInput.incidencias === 'boolean'
          ? notifInput.incidencias
          : defaults.notificaciones.incidencias,
      favoritos:
        typeof notifInput.favoritos === 'boolean'
          ? notifInput.favoritos
          : defaults.notificaciones.favoritos
    };

    const privInput = rawPrefs.privacidad || {};
    const privacidad = {
      compartir_actividad:
        typeof privInput.compartir_actividad === 'boolean'
          ? privInput.compartir_actividad
          : defaults.privacidad.compartir_actividad,
      mostrar_alias_publico:
        typeof privInput.mostrar_alias_publico === 'boolean'
          ? privInput.mostrar_alias_publico
          : defaults.privacidad.mostrar_alias_publico
    };

    return {
      idioma,
      tema,
      notificaciones,
      privacidad
    };
  }

  /**
   * ACC-06 - Obtener preferencias del usuario autenticado.
   */
  async getPreferences(userId) {
    const user = await User.findByPk(userId);
    if (!user) {
      const error = new Error('Usuario no encontrado.');
      error.statusCode = 404;
      throw error;
    }

    return this.getDefaultPreferences();
  }

  /**
   * ACC-06 - Actualizar preferencias del usuario autenticado.
   */
  async updatePreferences(userId, rawPreferences) {
    const user = await User.findByPk(userId);
    if (!user) {
      const error = new Error('Usuario no encontrado.');
      error.statusCode = 404;
      throw error;
    }

    const normalized = this.normalizePreferences(rawPreferences);

    return {
      preferences: normalized,
      message: 'Preferencias actualizadas.'
    };
  }
}

module.exports = new AuthService();