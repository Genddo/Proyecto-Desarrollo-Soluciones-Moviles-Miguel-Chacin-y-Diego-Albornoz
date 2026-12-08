import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as WebBrowser from 'expo-web-browser';
import { ResponseType, useAuthRequest } from 'expo-auth-session';

import api from '../services/api';
import { COLORS } from '../theme/colors';

WebBrowser.maybeCompleteAuthSession();

const GOOGLE_REDIRECT_URI = 'https://auth.expo.io/@genddo/voybus';

const GOOGLE_DISCOVERY = {
  authorizationEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
  tokenEndpoint: 'https://oauth2.googleapis.com/token',
  revocationEndpoint: 'https://oauth2.googleapis.com/revoke',
};

export default function LoginScreen({ navigation }) {
  const [correo, setCorreo] = useState('');
  const [password, setPassword] = useState('');
  const [mostrarPassword, setMostrarPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  // Estado ACC-04: Recuperar contraseña
  const [recoveryVisible, setRecoveryVisible] = useState(false);
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [resetTokenInput, setResetTokenInput] = useState('');
  const [resetLinkPreview, setResetLinkPreview] = useState('');
  const [newRecoveryPass, setNewRecoveryPass] = useState('');
  const [confirmRecoveryPass, setConfirmRecoveryPass] = useState('');
  const [recoveryLoading, setRecoveryLoading] = useState(false);

  const [request, response, promptAsync] = useAuthRequest(
    {
      clientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
      redirectUri: GOOGLE_REDIRECT_URI,
      responseType: ResponseType.Token,
      usePKCE: false,
      scopes: ['profile', 'email'],
      extraParams: {
        include_granted_scopes: 'true',
      },
    },
    GOOGLE_DISCOVERY
  );

  useEffect(() => {
    if (request?.redirectUri) {
      console.log('REDIRECT URI:', request.redirectUri);
    }
  }, [request]);

  useEffect(() => {
    if (!response) return;

    if (response.type === 'success') {
      const accessToken =
        response.authentication?.accessToken ||
        response.params?.access_token;

      if (accessToken) {
        handleGoogleBackendLogin(accessToken);
      } else {
        Alert.alert(
          'Error con Google',
          'No se obtuvo un token de acceso válido desde Google.'
        );
      }
    } else if (response.type === 'error') {
      Alert.alert(
        'Error con Google',
        response.error?.message ||
          response.params?.error_description ||
          'No se pudo completar el inicio de sesión con Google.'
      );
    }
  }, [response]);

  const handleGoogleBackendLogin = async (accessToken) => {
    try {
      setLoading(true);

      const res = await api.post('/auth/google', { accessToken });
      const { token, user } = res.data.data;

      await AsyncStorage.setItem('voybus_token', token);
      await AsyncStorage.setItem('voybus_user', JSON.stringify(user));

      Alert.alert('Bienvenido', `Hola, ${user.nombre}.`, [
        {
          text: 'Continuar',
          onPress: () => {
            navigation.reset({
              index: 0,
              routes: [{ name: 'Home' }],
            });
          },
        },
      ]);
    } catch (error) {
      const message =
        error.response?.data?.message ||
        'No se pudo validar tu cuenta de Google en el servidor.';
      Alert.alert('No se pudo iniciar sesión', message);
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async () => {
    const correoLimpio = correo.trim();

    if (!correoLimpio || !password) {
      Alert.alert('Datos incompletos', 'Ingresa tu correo y contraseña.');
      return;
    }

    try {
      setLoading(true);

      const response = await api.post('/auth/login', {
        correo: correoLimpio,
        password,
      });

      const { token, user } = response.data.data;

      await AsyncStorage.setItem('voybus_token', token);
      await AsyncStorage.setItem('voybus_user', JSON.stringify(user));

      Alert.alert('Bienvenido', `Hola, ${user.nombre}.`, [
        {
          text: 'Continuar',
          onPress: () => {
            navigation.reset({
              index: 0,
              routes: [{ name: 'Home' }],
            });
          },
        },
      ]);
    } catch (error) {
      const message =
        error.response?.data?.message ||
        'No se pudo conectar con el servidor. Intenta nuevamente.';

      Alert.alert('No se pudo iniciar sesión', message);
    } finally {
      setLoading(false);
    }
  };

  const openRecoveryModal = () => {
    setRecoveryEmail(correo.trim());
    setResetTokenInput('');
    setResetLinkPreview('');
    setNewRecoveryPass('');
    setConfirmRecoveryPass('');
    setRecoveryVisible(true);
  };

  const handleRequestReset = async () => {
    if (!recoveryEmail.trim()) {
      Alert.alert('Correo requerido', 'Ingresa el correo de tu cuenta.');
      return;
    }

    try {
      setRecoveryLoading(true);
      const res = await api.post('/auth/forgot-password', {
        correo: recoveryEmail.trim(),
      });
      const data = res.data?.data || {};
      if (data.resetToken) {
        setResetTokenInput(data.resetToken);
      }
      if (data.resetLink) {
        setResetLinkPreview(data.resetLink);
      }
      Alert.alert(
        'Solicitud enviada',
        res.data?.message ||
          'Si el correo está verificado, se envió un enlace temporal.'
      );
    } catch (error) {
      Alert.alert(
        'No se pudo enviar',
        error.response?.data?.message ||
          'Intenta nuevamente en unos momentos.'
      );
    } finally {
      setRecoveryLoading(false);
    }
  };

  const handleConfirmReset = async () => {
    if (!resetTokenInput.trim() || !newRecoveryPass || !confirmRecoveryPass) {
      Alert.alert(
        'Campos incompletos',
        'Completa el código/token temporal, la nueva contraseña y su confirmación.'
      );
      return;
    }

    try {
      setRecoveryLoading(true);
      const res = await api.post('/auth/reset-password', {
        token: resetTokenInput.trim(),
        newPassword: newRecoveryPass,
        confirmPassword: confirmRecoveryPass,
      });

      Alert.alert(
        'Contraseña restablecida',
        res.data?.message || 'Tu contraseña fue actualizada',
        [
          {
            text: 'Ir a iniciar sesión',
            onPress: () => setRecoveryVisible(false),
          },
        ]
      );
    } catch (error) {
      Alert.alert(
        'No se pudo restablecer',
        error.response?.data?.message ||
          'Verifica que la contraseña cumpla con los requisitos.'
      );
    } finally {
      setRecoveryLoading(false);
    }
  };

  const handleGuest = () => {
    navigation.reset({
      index: 0,
      routes: [{ name: 'Home' }],
    });
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          <Text style={styles.brand}>VoyBus</Text>
          <Text style={styles.title}>Iniciar sesión</Text>
          <Text style={styles.subtitle}>
            Ingresa a tu cuenta para acceder a tu perfil y funciones de pasajero.
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.label}>Correo electrónico</Text>
          <TextInput
            style={styles.input}
            value={correo}
            onChangeText={setCorreo}
            placeholder="user@voybus.cl"
            placeholderTextColor="#6B7280"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="next"
          />

          <Text style={styles.label}>Contraseña</Text>
          <View style={styles.passwordContainer}>
            <TextInput
              style={styles.passwordInput}
              value={password}
              onChangeText={setPassword}
              placeholder="Ingresa tu contraseña"
              placeholderTextColor="#6B7280"
              secureTextEntry={!mostrarPassword}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="done"
              onSubmitEditing={handleLogin}
            />

            <TouchableOpacity
              style={styles.showButton}
              onPress={() => setMostrarPassword(!mostrarPassword)}
            >
              <Text style={styles.showButtonText}>
                {mostrarPassword ? 'Ocultar' : 'Mostrar'}
              </Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={styles.forgotLink}
            onPress={openRecoveryModal}
          >
            <Text style={styles.forgotLinkText}>
              ¿Olvidaste tu contraseña? Recuperar acceso
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.primaryButton, loading && styles.disabledButton]}
            onPress={handleLogin}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color={COLORS.text} />
            ) : (
              <Text style={styles.primaryButtonText}>Iniciar sesión</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.registerButton}
            onPress={() => navigation.navigate('Register')}
          >
            <Text style={styles.registerButtonText}>
              ¿No tienes cuenta? Registrarse
            </Text>
          </TouchableOpacity>

          <View style={styles.separator}>
            <View style={styles.separatorLine} />
            <Text style={styles.separatorText}>o</Text>
            <View style={styles.separatorLine} />
          </View>

          <TouchableOpacity
            style={[
              styles.googleButton,
              (!request || loading) && styles.disabledButton,
            ]}
            onPress={() => promptAsync()}
            disabled={!request || loading}
          >
            <Text style={styles.googleBadge}>G</Text>
            <Text style={styles.googleButtonText}>Continuar con Google</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.guestButton}
            onPress={handleGuest}
          >
            <Text style={styles.guestButtonText}>Continuar como invitado</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.helpText}>
          Las consultas de líneas, recorridos y paraderos también estarán disponibles sin iniciar sesión.
        </Text>
      </ScrollView>

      <Modal
        visible={recoveryVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setRecoveryVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <ScrollView
            contentContainerStyle={styles.modalCard}
            keyboardShouldPersistTaps="handled"
          >
            <Text style={styles.modalTitle}>Recuperar contraseña</Text>
            <Text style={styles.modalSubtitle}>
              Solicita un enlace temporal a tu correo verificado y define tu nueva contraseña.
            </Text>

            <Text style={styles.label}>Correo verificado</Text>
            <TextInput
              style={styles.input}
              value={recoveryEmail}
              onChangeText={setRecoveryEmail}
              placeholder="correo@ejemplo.cl"
              placeholderTextColor="#6B7280"
              keyboardType="email-address"
              autoCapitalize="none"
            />

            <TouchableOpacity
              style={[
                styles.secondaryBtn,
                recoveryLoading && styles.disabledButton,
              ]}
              onPress={handleRequestReset}
              disabled={recoveryLoading}
            >
              <Text style={styles.secondaryBtnText}>
                Enviar enlace temporal
              </Text>
            </TouchableOpacity>

            {resetLinkPreview ? (
              <Text style={styles.tokenHint}>
                Enlace generado (15 min): {resetLinkPreview}
              </Text>
            ) : null}

            <Text style={styles.label}>Token / código temporal</Text>
            <TextInput
              style={styles.input}
              value={resetTokenInput}
              onChangeText={setResetTokenInput}
              placeholder="Pega aquí el token recibido"
              placeholderTextColor="#6B7280"
              autoCapitalize="none"
            />

            <Text style={styles.label}>Nueva contraseña</Text>
            <TextInput
              style={styles.input}
              value={newRecoveryPass}
              onChangeText={setNewRecoveryPass}
              placeholder="8 a 15 caracteres, mayús, minús, número y símbolo"
              placeholderTextColor="#6B7280"
              secureTextEntry
              autoCapitalize="none"
            />

            <Text style={styles.label}>Confirmar nueva contraseña</Text>
            <TextInput
              style={styles.input}
              value={confirmRecoveryPass}
              onChangeText={setConfirmRecoveryPass}
              placeholder="Repite la nueva contraseña"
              placeholderTextColor="#6B7280"
              secureTextEntry
              autoCapitalize="none"
            />

            <TouchableOpacity
              style={[
                styles.primaryButton,
                recoveryLoading && styles.disabledButton,
              ]}
              onPress={handleConfirmReset}
              disabled={recoveryLoading}
            >
              {recoveryLoading ? (
                <ActivityIndicator color={COLORS.text} />
              ) : (
                <Text style={styles.primaryButtonText}>
                  Guardar nueva contraseña
                </Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.closeModalBtn}
              onPress={() => setRecoveryVisible(false)}
            >
              <Text style={styles.closeModalText}>Cerrar</Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: COLORS.background },
  container: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 24,
    backgroundColor: COLORS.background,
  },
  header: { marginBottom: 24 },
  brand: { fontSize: 34, fontWeight: 'bold', color: COLORS.text, marginBottom: 8 },
  title: { fontSize: 26, fontWeight: 'bold', color: COLORS.text, marginBottom: 8 },
  subtitle: { fontSize: 16, lineHeight: 22, color: COLORS.text },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 20,
  },
  label: { fontSize: 15, fontWeight: '600', color: COLORS.text, marginBottom: 8 },
  input: {
    minHeight: 50,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 14,
    fontSize: 16,
    color: COLORS.text,
    marginBottom: 16,
  },
  passwordContainer: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    marginBottom: 10,
  },
  passwordInput: {
    flex: 1,
    minHeight: 50,
    paddingHorizontal: 14,
    fontSize: 16,
    color: COLORS.text,
  },
  showButton: { paddingHorizontal: 14, paddingVertical: 12 },
  showButtonText: { color: COLORS.text, fontWeight: '600' },
  forgotLink: {
    alignSelf: 'flex-end',
    marginBottom: 18,
    paddingVertical: 4,
  },
  forgotLinkText: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '600',
    textDecorationLine: 'underline',
  },
  primaryButton: {
    minHeight: 52,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.primary,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.text,
  },
  disabledButton: { opacity: 0.6 },
  primaryButtonText: { color: COLORS.text, fontSize: 16, fontWeight: 'bold' },
  registerButton: { alignItems: 'center', paddingVertical: 18 },
  registerButtonText: { color: COLORS.text, fontSize: 15, fontWeight: '600' },
  separator: { flexDirection: 'row', alignItems: 'center', marginBottom: 18 },
  separatorLine: { flex: 1, height: 1, backgroundColor: COLORS.border },
  separatorText: { marginHorizontal: 12, color: COLORS.text },
  googleButton: {
    minHeight: 50,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.text,
    marginBottom: 12,
  },
  googleBadge: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#DB4437',
    marginRight: 10,
  },
  googleButtonText: { color: COLORS.text, fontSize: 16, fontWeight: '600' },
  guestButton: {
    minHeight: 50,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.background,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.text,
  },
  guestButtonText: { color: COLORS.text, fontSize: 16, fontWeight: '600' },
  helpText: {
    marginTop: 20,
    textAlign: 'center',
    color: COLORS.text,
    fontSize: 13,
    lineHeight: 18,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: COLORS.background,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: COLORS.text,
    padding: 20,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: COLORS.text,
    marginBottom: 6,
  },
  modalSubtitle: {
    fontSize: 13,
    color: COLORS.text,
    marginBottom: 14,
  },
  secondaryBtn: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.text,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    marginBottom: 12,
  },
  secondaryBtnText: {
    color: COLORS.text,
    fontWeight: 'bold',
    fontSize: 14,
  },
  tokenHint: {
    fontSize: 12,
    color: COLORS.text,
    backgroundColor: COLORS.surface,
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 12,
  },
  closeModalBtn: {
    alignItems: 'center',
    paddingVertical: 14,
  },
  closeModalText: {
    color: COLORS.text,
    fontWeight: 'bold',
    fontSize: 14,
  },
});