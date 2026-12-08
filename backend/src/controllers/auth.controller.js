const authService = require('../services/auth.service');

/**
 * ACC-01 - Registrar pasajero
 */
const register = async (req, res) => {
  try {
    const {
      nombre,
      correo,
      telefono,
      password,
      confirmPassword
    } = req.body;

    const user = await authService.registerUser({
      nombre,
      correo,
      telefono,
      password,
      confirmPassword
    });

    return res.status(201).json({
      success: true,
      message: 'Cuenta creada correctamente.',
      data: user
    });
  } catch (error) {
    console.error('Error en authController.register:', error.message);

    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode
        ? error.message
        : 'Error interno al crear la cuenta.'
    });
  }
};

/**
 * ACC-02 - Iniciar sesión
 */
const login = async (req, res) => {
  try {
    const {
      correo,
      password
    } = req.body;

    const result = await authService.loginUser({
      correo,
      password
    });

    return res.status(200).json({
      success: true,
      message: 'Inicio de sesión correcto.',
      data: result
    });
  } catch (error) {
    console.error('Error en authController.login:', error.message);

    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode
        ? error.message
        : 'Error interno al iniciar sesión.'
    });
  }
};

/**
 * ACC-01 / ACC-02 - Continuar con Google
 */
const googleAuth = async (req, res) => {
  try {
    const { accessToken } = req.body;

    const result = await authService.loginOrRegisterWithGoogle({
      accessToken
    });

    return res.status(200).json({
      success: true,
      message: result.isNewUser
        ? 'Cuenta creada con Google correctamente.'
        : 'Inicio de sesión con Google correcto.',
      data: result
    });
  } catch (error) {
    console.error('Error en authController.googleAuth:', error.message);

    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode
        ? error.message
        : 'Error interno al autenticar con Google.'
    });
  }
};

/**
 * ACC-03 - Cerrar sesión
 */
const logout = async (req, res) => {
  try {
    const authHeader = req.headers.authorization;

    const token =
      authHeader && authHeader.startsWith('Bearer ')
        ? authHeader.split(' ')[1]
        : null;

    const result = await authService.logoutUser(token);

    return res.status(200).json({
      success: true,
      message: 'Sesión cerrada correctamente.',
      data: result
    });
  } catch (error) {
    console.error('Error en authController.logout:', error);

    return res.status(500).json({
      success: false,
      message: 'Error interno al cerrar la sesión.'
    });
  }
};

/**
 * ACC-04 - Solicitar recuperación de contraseña
 */
const forgotPassword = async (req, res) => {
  try {
    const { correo } = req.body;
    const result = await authService.requestPasswordReset({ correo });

    return res.status(200).json({
      success: true,
      message: result.message,
      data: result
    });
  } catch (error) {
    console.error('Error en authController.forgotPassword:', error.message);

    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode
        ? error.message
        : 'Error interno al procesar la solicitud de recuperación.'
    });
  }
};

/**
 * ACC-04 - Restablecer contraseña con token temporal
 */
const resetPassword = async (req, res) => {
  try {
    const { token, newPassword, confirmPassword } = req.body;
    const result = await authService.resetPasswordWithToken({
      token,
      newPassword,
      confirmPassword
    });

    return res.status(200).json({
      success: true,
      message: result.message,
      data: result
    });
  } catch (error) {
    console.error('Error en authController.resetPassword:', error.message);

    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode
        ? error.message
        : 'Error interno al restablecer la contraseña.'
    });
  }
};

/**
 * ACC-04 - Cambiar contraseña desde el perfil autenticado
 */
const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword, confirmPassword } = req.body;
    const result = await authService.changePassword({
      userId: req.user.id_usuario,
      currentPassword,
      newPassword,
      confirmPassword
    });

    return res.status(200).json({
      success: true,
      message: result.message,
      data: result
    });
  } catch (error) {
    console.error('Error en authController.changePassword:', error.message);

    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode
        ? error.message
        : 'Error interno al cambiar la contraseña.'
    });
  }
};

/**
 * ACC-05 - Consultar perfil
 */
const getProfile = async (req, res) => {
  try {
    const profile = await authService.getProfile(req.user.id_usuario);
    return res.status(200).json({
      success: true,
      data: profile
    });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode ? error.message : 'Error al obtener el perfil.'
    });
  }
};

/**
 * ACC-05 - Actualizar perfil
 */
const updateProfile = async (req, res) => {
  try {
    const { nombre, alias, fotoUrl, nuevoCorreo } = req.body;
    const result = await authService.updateProfile({
      userId: req.user.id_usuario,
      nombre,
      alias,
      fotoUrl,
      nuevoCorreo
    });
    return res.status(200).json({
      success: true,
      message: result.message,
      data: result
    });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode ? error.message : 'Error al actualizar el perfil.'
    });
  }
};

/**
 * ACC-05 - Verificar nuevo correo electrónico
 */
const verifyEmailChange = async (req, res) => {
  try {
    const { codigo } = req.body;
    const result = await authService.verifyEmailChange({
      userId: req.user.id_usuario,
      codigo
    });
    return res.status(200).json({
      success: true,
      message: result.message,
      data: result
    });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode ? error.message : 'Error al verificar el correo.'
    });
  }
};

/**
 * ACC-06 - Consultar preferencias
 */
const getPreferences = async (req, res) => {
  try {
    const prefs = await authService.getPreferences(req.user.id_usuario);
    return res.status(200).json({
      success: true,
      data: prefs
    });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode ? error.message : 'Error al obtener preferencias.'
    });
  }
};

/**
 * ACC-06 - Guardar preferencias
 */
const updatePreferences = async (req, res) => {
  try {
    const result = await authService.updatePreferences(
      req.user.id_usuario,
      req.body
    );
    return res.status(200).json({
      success: true,
      message: result.message,
      data: result.preferences
    });
  } catch (error) {
    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode ? error.message : 'Error al guardar preferencias.'
    });
  }
};

module.exports = {
  register,
  login,
  googleAuth,
  logout,
  forgotPassword,
  resetPassword,
  changePassword,
  getProfile,
  updateProfile,
  verifyEmailChange,
  getPreferences,
  updatePreferences
};