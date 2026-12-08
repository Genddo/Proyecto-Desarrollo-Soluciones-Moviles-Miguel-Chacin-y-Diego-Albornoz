const express = require('express');
const router = express.Router();
const authController = require('../controllers/auth.controller');
const { requireAuth } = require('../middlewares/auth.middleware');

// ACC-01 - Registrarse
router.post('/register', authController.register);

// ACC-02 - Iniciar sesión
router.post('/login', authController.login);

// ACC-01 / ACC-02 - Continuar con Google
router.post('/google', authController.googleAuth);

// ACC-03 - Cerrar sesión
router.post('/logout', authController.logout);

// ACC-04 - Recuperar y cambiar contraseña
router.post('/forgot-password', authController.forgotPassword);
router.post('/reset-password', authController.resetPassword);
router.post('/change-password', requireAuth, authController.changePassword);

// ACC-05 - Configurar perfil
router.get('/profile', requireAuth, authController.getProfile);
router.put('/profile', requireAuth, authController.updateProfile);
router.post('/verify-email', requireAuth, authController.verifyEmailChange);

// ACC-06 - Preferencias de cuenta
router.get('/preferences', requireAuth, authController.getPreferences);
router.put('/preferences', requireAuth, authController.updatePreferences);

module.exports = router;