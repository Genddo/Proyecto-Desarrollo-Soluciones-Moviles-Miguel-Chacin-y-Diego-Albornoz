import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';

import { COLORS } from '../theme/colors';
import { usePreferences } from '../context/PreferencesContext';
import api from '../services/api';

const AVATAR_PRESETS = [
  'https://api.dicebear.com/9.x/avataaars/png?seed=VoyBus1',
  'https://api.dicebear.com/9.x/avataaars/png?seed=VoyBus2',
  'https://api.dicebear.com/9.x/avataaars/png?seed=VoyBus3',
];

function getPasswordStrength(password, palette) {
  if (!password) {
    return { label: 'Sin evaluar', color: palette.border, width: '0%' };
  }
  let points = 0;
  if (password.length >= 8) points += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) points += 1;
  if (/\d/.test(password)) points += 1;
  if (/[^A-Za-z0-9]/.test(password)) points += 1;

  if (points <= 1) {
    return { label: 'Débil', color: '#DC2626', width: '33%' };
  }
  if (points <= 3) {
    return { label: 'Media', color: '#D97706', width: '66%' };
  }
  return { label: 'Fuerte', color: '#16A34A', width: '100%' };
}

export default function ProfileScreen({ navigation }) {
  const { preferences, updatePreferences, activeColors } = usePreferences();
  const styles = useMemo(() => createStyles(activeColors), [activeColors]);

  const [userInfo, setUserInfo] = useState(null);
  const [loadingProfile, setLoadingProfile] = useState(true);

  // ACC-05 - Campos editables de perfil
  const [nombre, setNombre] = useState('');
  const [alias, setAlias] = useState('');
  const [fotoUrl, setFotoUrl] = useState('');
  const [nuevoCorreo, setNuevoCorreo] = useState('');
  const [correoPendiente, setCorreoPendiente] = useState('');
  const [codigoCorreo, setCodigoCorreo] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // Estado inicial para detectar cambios pendientes
  const [initialSnapshot, setInitialSnapshot] = useState({
    nombre: '',
    alias: '',
    fotoUrl: '',
    nuevoCorreo: '',
  });

  // ACC-05 - Favoritos del usuario
  const [favorites, setFavorites] = useState([]);
  const [loadingFavorites, setLoadingFavorites] = useState(false);

  // ACC-04 - Tres campos requeridos
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const applyUserState = useCallback((u) => {
    const cleanNombre = u?.nombre || '';
    const cleanAlias = u?.alias || '';
    const cleanFoto = u?.foto_url || '';
    setUserInfo(u);
    setNombre(cleanNombre);
    setAlias(cleanAlias);
    setFotoUrl(cleanFoto);
    setNuevoCorreo('');
    setCorreoPendiente(u?.correo_pendiente || '');
    setInitialSnapshot({
      nombre: cleanNombre,
      alias: cleanAlias,
      fotoUrl: cleanFoto,
      nuevoCorreo: '',
    });
  }, []);

  const loadProfileData = useCallback(async () => {
    try {
      setLoadingProfile(true);
      const stored = await AsyncStorage.getItem('voybus_user');
      if (stored) {
        applyUserState(JSON.parse(stored));
      }

      const res = await api.get('/auth/profile');
      if (res.data?.data) {
        applyUserState(res.data.data);
        await AsyncStorage.setItem('voybus_user', JSON.stringify(res.data.data));
      }
    } catch (err) {
      // Mantiene datos locales si no hay conexión
    } finally {
      setLoadingProfile(false);
    }
  }, [applyUserState]);

  const loadFavorites = useCallback(async () => {
    try {
      setLoadingFavorites(true);
      const res = await api.get('/favorites');
      const list = Array.isArray(res.data?.data) ? res.data.data : [];
      setFavorites(list);
    } catch (err) {
      setFavorites([]);
    } finally {
      setLoadingFavorites(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadProfileData();
      loadFavorites();
    }, [loadProfileData, loadFavorites])
  );

  const hasDirtyChanges = useMemo(() => {
    return (
      nombre !== initialSnapshot.nombre ||
      alias !== initialSnapshot.alias ||
      fotoUrl !== initialSnapshot.fotoUrl ||
      nuevoCorreo.trim() !== initialSnapshot.nuevoCorreo
    );
  }, [nombre, alias, fotoUrl, nuevoCorreo, initialSnapshot]);

  const strength = useMemo(
    () => getPasswordStrength(newPassword, activeColors),
    [newPassword, activeColors]
  );

  const handleSaveProfile = useCallback(async () => {
    const nombreLimpio = nombre.trim();
    const aliasLimpio = alias.trim();

    if (!nombreLimpio) {
      Alert.alert('Nombre requerido', 'El nombre visible no puede quedar vacío.');
      return false;
    }

    if (aliasLimpio && !/^[A-Za-z0-9]{1,15}$/.test(aliasLimpio)) {
      Alert.alert(
        'Alias inválido',
        'El alias debe tener hasta 15 caracteres alfanuméricos, sin espacios ni símbolos.'
      );
      return false;
    }

    try {
      setSavingProfile(true);
      const payload = {
        nombre: nombreLimpio,
        alias: aliasLimpio,
        fotoUrl: fotoUrl.trim(),
      };
      if (nuevoCorreo.trim()) {
        payload.nuevoCorreo = nuevoCorreo.trim();
      }

      const res = await api.put('/auth/profile', payload);
      const data = res.data?.data || {};
      const updatedUser = data.user || userInfo;

      if (updatedUser) {
        await AsyncStorage.setItem('voybus_user', JSON.stringify(updatedUser));
        applyUserState(updatedUser);
      }

      if (data.requiresEmailVerification) {
        Alert.alert(
          'Verifica tu nuevo correo',
          `${res.data?.message || 'Ingresa el código de verificación.'}${
            data.verificationCode ? `\n\nCódigo de prueba: ${data.verificationCode}` : ''
          }`
        );
      } else {
        Alert.alert('Perfil guardado', res.data?.message || 'Perfil actualizado correctamente.');
      }

      return true;
    } catch (error) {
      Alert.alert(
        'No se pudo guardar',
        error.response?.data?.message || 'Revisa los datos ingresados e intenta de nuevo.'
      );
      return false;
    } finally {
      setSavingProfile(false);
    }
  }, [nombre, alias, fotoUrl, nuevoCorreo, userInfo, applyUserState]);

  const handleVerifyEmail = async () => {
    if (!codigoCorreo.trim()) {
      Alert.alert('Código requerido', 'Ingresa el código de 6 dígitos enviado al nuevo correo.');
      return;
    }

    try {
      setSavingProfile(true);
      const res = await api.post('/auth/verify-email', {
        codigo: codigoCorreo.trim(),
      });
      const updatedUser = res.data?.data?.user;
      if (updatedUser) {
        await AsyncStorage.setItem('voybus_user', JSON.stringify(updatedUser));
        applyUserState(updatedUser);
      }
      setCodigoCorreo('');
      Alert.alert('Correo actualizado', res.data?.message || 'Correo verificado y actualizado.');
    } catch (error) {
      Alert.alert(
        'Error de verificación',
        error.response?.data?.message || 'El código no es válido.'
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handleRemoveFavorite = async (idParadero) => {
    try {
      await api.delete(`/favorites/${idParadero}`);
      setFavorites((prev) =>
        prev.filter((item) => item.id_paradero !== idParadero)
      );
    } catch (error) {
      Alert.alert('Error', 'No se pudo quitar el paradero favorito.');
    }
  };

  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove', (e) => {
      if (!hasDirtyChanges) {
        return;
      }

      e.preventDefault();

      Alert.alert(
        'Cambios pendientes',
        'Tienes cambios sin guardar en tu perfil. ¿Qué deseas hacer?',
        [
          {
            text: 'Cancelar',
            style: 'cancel',
          },
          {
            text: 'Descartar',
            style: 'destructive',
            onPress: () => {
              applyUserState(userInfo);
              navigation.dispatch(e.data.action);
            },
          },
          {
            text: 'Guardar',
            onPress: async () => {
              const ok = await handleSaveProfile();
              if (ok) {
                navigation.dispatch(e.data.action);
              }
            },
          },
        ]
      );
    });

    return unsubscribe;
  }, [navigation, hasDirtyChanges, userInfo, applyUserState, handleSaveProfile]);

  const handleChangePassword = async () => {
    setStatusMessage('');
    setErrorMessage('');

    if (!currentPassword || !newPassword || !confirmPassword) {
      setErrorMessage(
        'Completa la contraseña actual, la nueva contraseña y su confirmación.'
      );
      return;
    }

    if (currentPassword === newPassword) {
      setErrorMessage(
        'La nueva contraseña debe ser distinta a la contraseña actual.'
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMessage(
        'La confirmación de la nueva contraseña no coincide.'
      );
      return;
    }

    try {
      setSavingPassword(true);
      const res = await api.post('/auth/change-password', {
        currentPassword,
        newPassword,
        confirmPassword,
      });

      const msg = res.data?.message || 'Tu contraseña fue actualizada';
      setStatusMessage(msg);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      Alert.alert('Contraseña actualizada', msg);
    } catch (error) {
      const msg =
        error.response?.data?.message ||
        'No se pudo actualizar la contraseña. Verifica e intenta nuevamente.';
      setErrorMessage(msg);
    } finally {
      setSavingPassword(false);
    }
  };

  const handleLogout = () => {
    Alert.alert(
      'Cerrar sesión',
      '¿Estás seguro de que deseas salir de tu cuenta?',
      [
        {
          text: 'Cancelar',
          style: 'cancel',
        },
        {
          text: 'Sí, salir',
          style: 'destructive',

          onPress: async () => {
            try {
              await api.post('/auth/logout');
            } catch (error) {
              console.log(
                'No se pudo contactar al servidor durante el logout.'
              );
            }

            await AsyncStorage.multiRemove([
              'voybus_token',
              'voybus_user',
            ]);

            navigation.reset({
              index: 0,
              routes: [{ name: 'Login' }],
            });
          },
        },
      ]
    );
  };

  if (loadingProfile && !userInfo) {
    return (
      <View style={styles.centerLoader}>
        <ActivityIndicator size="large" color={activeColors.text} />
      </View>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.title}>Mi Perfil / Configuración</Text>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Configurar perfil</Text>

        <View style={styles.previewRow}>
          {fotoUrl.trim() ? (
            <Image
              source={{ uri: fotoUrl.trim() }}
              style={styles.avatarPreview}
            />
          ) : (
            <View style={styles.avatarPlaceholder}>
              <Text style={styles.avatarPlaceholderText}>
                {(nombre || 'U').charAt(0).toUpperCase()}
              </Text>
            </View>
          )}
          <View style={styles.previewInfo}>
            <Text style={styles.label}>
              {nombre || 'Pasajero VoyBus'}
            </Text>
            {alias ? (
              <Text style={styles.subLabel}>@{alias}</Text>
            ) : null}
            <Text style={styles.subLabel}>
              Correo actual: {userInfo?.correo || ''}
            </Text>
          </View>
        </View>

        <Text style={styles.fieldLabel}>Nombre visible</Text>
        <TextInput
          style={styles.input}
          value={nombre}
          onChangeText={setNombre}
          placeholder="Tu nombre visible"
          placeholderTextColor="#6B7280"
        />

        <Text style={styles.fieldLabel}>
          Alias opcional (máx. 15 caracteres alfanuméricos, sin espacios)
        </Text>
        <TextInput
          style={styles.input}
          value={alias}
          onChangeText={(val) => setAlias(val.replace(/[^A-Za-z0-9]/g, '').slice(0, 15))}
          placeholder="Ej: DiegoV26"
          placeholderTextColor="#6B7280"
          autoCapitalize="none"
          maxLength={15}
        />

        <Text style={styles.fieldLabel}>URL de foto de perfil (previsualización)</Text>
        <TextInput
          style={styles.input}
          value={fotoUrl}
          onChangeText={setFotoUrl}
          placeholder="https://..."
          placeholderTextColor="#6B7280"
          autoCapitalize="none"
        />

        <View style={styles.presetRow}>
          {AVATAR_PRESETS.map((presetUrl, idx) => (
            <TouchableOpacity
              key={presetUrl}
              style={styles.presetBtn}
              onPress={() => setFotoUrl(presetUrl)}
            >
              <Text style={styles.presetBtnText}>Foto {idx + 1}</Text>
            </TouchableOpacity>
          ))}
          {fotoUrl ? (
            <TouchableOpacity
              style={styles.presetBtn}
              onPress={() => setFotoUrl('')}
            >
              <Text style={styles.presetBtnText}>Quitar foto</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        <Text style={styles.fieldLabel}>
          Nuevo correo electrónico (requiere verificación)
        </Text>
        <TextInput
          style={styles.input}
          value={nuevoCorreo}
          onChangeText={setNuevoCorreo}
          placeholder="nuevo@correo.cl"
          placeholderTextColor="#6B7280"
          keyboardType="email-address"
          autoCapitalize="none"
        />

        {correoPendiente ? (
          <View style={styles.verifyBox}>
            <Text style={styles.verifyTitle}>
              Pendiente de verificar: {correoPendiente}
            </Text>
            <TextInput
              style={styles.input}
              value={codigoCorreo}
              onChangeText={setCodigoCorreo}
              placeholder="Código de 6 dígitos"
              placeholderTextColor="#6B7280"
              keyboardType="number-pad"
            />
            <TouchableOpacity
              style={styles.verifyBtn}
              onPress={handleVerifyEmail}
              disabled={savingProfile}
            >
              <Text style={styles.saveButtonText}>Confirmar nuevo correo</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {hasDirtyChanges ? (
          <Text style={styles.dirtyText}>Tienes cambios pendientes por guardar.</Text>
        ) : null}

        <TouchableOpacity
          style={[styles.saveButton, savingProfile && styles.disabledButton]}
          onPress={handleSaveProfile}
          disabled={savingProfile}
        >
          {savingProfile ? (
            <ActivityIndicator color={activeColors.text} />
          ) : (
            <Text style={styles.saveButtonText}>Guardar perfil</Text>
          )}
        </TouchableOpacity>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Paraderos favoritos</Text>
        {loadingFavorites ? (
          <ActivityIndicator size="small" color={activeColors.text} />
        ) : favorites.length === 0 ? (
          <Text style={styles.subLabel}>
            No tienes paraderos favoritos guardados.
          </Text>
        ) : (
          favorites.map((fav) => {
            const stop = fav.paradero || {};
            const idStop = fav.id_paradero ?? stop.id_paradero;
            return (
              <View key={String(idStop)} style={styles.favRow}>
                <View style={styles.favInfo}>
                  <Text style={styles.favTitle}>
                    {stop.codigo ? `${stop.codigo} · ` : ''}
                    {stop.nombre || `Paradero #${idStop}`}
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.removeFavBtn}
                  onPress={() => handleRemoveFavorite(idStop)}
                >
                  <Text style={styles.removeFavText}>Quitar</Text>
                </TouchableOpacity>
              </View>
            );
          })
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Cambiar contraseña</Text>

        <Text style={styles.hintText}>
          Recomendaciones: entre 8 y 15 caracteres, distinta a la actual, con
          letras mayúsculas y minúsculas, números y un símbolo.
        </Text>

        <Text style={styles.fieldLabel}>Contraseña actual</Text>
        <TextInput
          style={styles.input}
          value={currentPassword}
          onChangeText={setCurrentPassword}
          placeholder="Ingresa tu contraseña actual"
          placeholderTextColor="#6B7280"
          secureTextEntry
          autoCapitalize="none"
        />

        <Text style={styles.fieldLabel}>Nueva contraseña</Text>
        <TextInput
          style={styles.input}
          value={newPassword}
          onChangeText={setNewPassword}
          placeholder="Ingresa la nueva contraseña"
          placeholderTextColor="#6B7280"
          secureTextEntry
          autoCapitalize="none"
        />

        <View style={styles.strengthRow}>
          <Text style={styles.strengthText}>
            Fuerza: {strength.label}
          </Text>
          <View style={styles.strengthTrack}>
            <View
              style={[
                styles.strengthBar,
                {
                  width: strength.width,
                  backgroundColor: strength.color,
                },
              ]}
            />
          </View>
        </View>

        <Text style={styles.fieldLabel}>Confirmar nueva contraseña</Text>
        <TextInput
          style={styles.input}
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          placeholder="Confirma la nueva contraseña"
          placeholderTextColor="#6B7280"
          secureTextEntry
          autoCapitalize="none"
        />

        {errorMessage ? (
          <Text style={styles.errorText}>{errorMessage}</Text>
        ) : null}

        {statusMessage ? (
          <Text style={styles.successText}>{statusMessage}</Text>
        ) : null}

        <TouchableOpacity
          style={[
            styles.saveButton,
            savingPassword && styles.disabledButton,
          ]}
          onPress={handleChangePassword}
          disabled={savingPassword}
        >
          {savingPassword ? (
            <ActivityIndicator color={activeColors.text} />
          ) : (
            <Text style={styles.saveButtonText}>
              Actualizar contraseña
            </Text>
          )}
        </TouchableOpacity>
      </View>

      {/* ACC-06 - Preferencias de cuenta */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Preferencias de cuenta</Text>

        <Text style={styles.fieldLabel}>Idioma</Text>
        <Text style={styles.hintText}>
          Selecciona el idioma de la interfaz de VoyBus.
        </Text>
        <View style={styles.presetRow}>
          {[
            { id: 'es', label: 'Español' },
            { id: 'en', label: 'English' },
          ].map((lang) => (
            <TouchableOpacity
              key={lang.id}
              style={[
                styles.presetBtn,
                preferences.idioma === lang.id && styles.selectedChip,
              ]}
              onPress={() => updatePreferences({ idioma: lang.id })}
            >
              <Text style={styles.presetBtnText}>{lang.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.fieldLabel}>Tema visual</Text>
        <Text style={styles.hintText}>
          Cambia al instante entre claro, oscuro o automático según el sistema.
        </Text>
        <View style={styles.presetRow}>
          {[
            { id: 'claro', label: 'Claro' },
            { id: 'oscuro', label: 'Oscuro' },
            { id: 'automatico', label: 'Automático' },
          ].map((th) => (
            <TouchableOpacity
              key={th.id}
              style={[
                styles.presetBtn,
                preferences.tema === th.id && styles.selectedChip,
              ]}
              onPress={() => updatePreferences({ tema: th.id })}
            >
              <Text style={styles.presetBtnText}>{th.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.fieldLabel}>Notificaciones por tipo</Text>
        <Text style={styles.hintText}>
          Elige qué avisos deseas recibir. Si tu teléfono bloquea notificaciones, ábrelas en Ajustes del dispositivo.
        </Text>

        {[
          {
            key: 'viaje',
            title: 'Estado del viaje',
            desc: 'Avisos de próxima parada o fin anticipado del viaje.',
          },
          {
            key: 'paradas',
            title: 'Solicitudes de parada',
            desc: 'Confirmación y seguimiento de tu aviso de bajada.',
          },
          {
            key: 'incidencias',
            title: 'Incidencias del recorrido',
            desc: 'Alertas si ocurre un desvío o retraso en tu ruta.',
          },
          {
            key: 'favoritos',
            title: 'Líneas y paraderos favoritos',
            desc: 'Suspensiones o novedades en tus accesos guardados.',
          },
        ].map((item) => (
          <View key={item.key} style={styles.prefSwitchRow}>
            <View style={styles.prefTextCol}>
              <Text style={styles.favTitle}>{item.title}</Text>
              <Text style={styles.prefDesc}>{item.desc}</Text>
            </View>
            <Switch
              value={Boolean(preferences.notificaciones[item.key])}
              onValueChange={(val) =>
                updatePreferences({
                  notificaciones: {
                    ...preferences.notificaciones,
                    [item.key]: val,
                  },
                })
              }
            />
          </View>
        ))}

        <TouchableOpacity
          style={styles.presetBtn}
          onPress={() => Linking.openSettings()}
        >
          <Text style={styles.presetBtnText}>
            Abrir configuración de notificaciones del teléfono
          </Text>
        </TouchableOpacity>

        <Text style={[styles.fieldLabel, { marginTop: 12 }]}>Privacidad</Text>
        <Text style={styles.hintText}>
          Por seguridad, tu actividad permanece privada a menos que decidas compartirla.
        </Text>

        <View style={styles.prefSwitchRow}>
          <View style={styles.prefTextCol}>
            <Text style={styles.favTitle}>Compartir actividad reciente</Text>
            <Text style={styles.prefDesc}>
              Desactivado por defecto: no comparte tu historial de viajes.
            </Text>
          </View>
          <Switch
            value={Boolean(preferences.privacidad.compartir_actividad)}
            onValueChange={(val) =>
              updatePreferences({
                privacidad: {
                  ...preferences.privacidad,
                  compartir_actividad: val,
                },
              })
            }
          />
        </View>
      </View>

      <TouchableOpacity
        style={[styles.saveButton, { marginBottom: 14 }]}
        onPress={() => navigation.navigate('History')}
      >
        <Text style={styles.saveButtonText}>Ver historial personal</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.logoutButton}
        onPress={handleLogout}
      >
        <Text style={styles.logoutButtonText}>Cerrar sesión</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const createStyles = (palette) =>
  StyleSheet.create({
    centerLoader: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: palette.background,
    },
    container: {
      flexGrow: 1,
      padding: 20,
      backgroundColor: palette.background,
    },
    title: {
      fontSize: 24,
      fontWeight: 'bold',
      marginBottom: 16,
      textAlign: 'center',
      color: palette.text,
    },
    card: {
      backgroundColor: palette.surface,
      padding: 18,
      borderRadius: 12,
      marginBottom: 16,
      borderWidth: 1,
      borderColor: palette.text,
    },
    previewRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 14,
    },
    avatarPreview: {
      width: 64,
      height: 64,
      borderRadius: 32,
      borderWidth: 1.5,
      borderColor: palette.text,
      marginRight: 12,
    },
    avatarPlaceholder: {
      width: 64,
      height: 64,
      borderRadius: 32,
      borderWidth: 1.5,
      borderColor: palette.text,
      backgroundColor: palette.primary,
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 12,
    },
    avatarPlaceholderText: {
      fontSize: 24,
      fontWeight: 'bold',
      color: palette.text,
    },
    previewInfo: {
      flex: 1,
    },
    label: {
      fontSize: 16,
      fontWeight: 'bold',
      color: palette.text,
      marginBottom: 2,
    },
    subLabel: {
      fontSize: 13,
      color: palette.text,
    },
    sectionTitle: {
      fontSize: 18,
      fontWeight: 'bold',
      color: palette.text,
      marginBottom: 10,
    },
    hintText: {
      fontSize: 12,
      color: palette.text,
      lineHeight: 17,
      marginBottom: 14,
    },
    fieldLabel: {
      fontSize: 14,
      fontWeight: '600',
      color: palette.text,
      marginBottom: 6,
    },
    input: {
      minHeight: 46,
      backgroundColor: palette.background,
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: 10,
      paddingHorizontal: 12,
      fontSize: 15,
      color: palette.text,
      marginBottom: 12,
    },
    presetRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      marginBottom: 12,
    },
    presetBtn: {
      backgroundColor: palette.background,
      borderWidth: 1,
      borderColor: palette.text,
      borderRadius: 8,
      paddingHorizontal: 10,
      paddingVertical: 6,
      marginRight: 8,
      marginBottom: 6,
    },
    selectedChip: {
      backgroundColor: palette.primary,
    },
    presetBtnText: {
      fontSize: 12,
      fontWeight: '600',
      color: palette.text,
    },
    verifyBox: {
      backgroundColor: palette.background,
      borderWidth: 1,
      borderColor: palette.text,
      borderRadius: 10,
      padding: 12,
      marginBottom: 12,
    },
    verifyTitle: {
      fontSize: 13,
      fontWeight: 'bold',
      color: palette.text,
      marginBottom: 8,
    },
    verifyBtn: {
      backgroundColor: palette.primary,
      borderWidth: 1,
      borderColor: palette.text,
      borderRadius: 8,
      padding: 10,
      alignItems: 'center',
    },
    dirtyText: {
      fontSize: 12,
      fontWeight: '600',
      color: '#B45309',
      marginBottom: 8,
    },
    favRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: palette.background,
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: 10,
      padding: 10,
      marginBottom: 8,
    },
    favInfo: {
      flex: 1,
      marginRight: 10,
    },
    favTitle: {
      fontSize: 14,
      fontWeight: '600',
      color: palette.text,
    },
    removeFavBtn: {
      backgroundColor: '#FEE2E2',
      borderWidth: 1,
      borderColor: '#DC2626',
      borderRadius: 8,
      paddingHorizontal: 10,
      paddingVertical: 6,
    },
    removeFavText: {
      fontSize: 12,
      fontWeight: 'bold',
      color: '#DC2626',
    },
    prefSwitchRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 8,
      borderBottomWidth: 1,
      borderBottomColor: palette.border,
      marginBottom: 6,
    },
    prefTextCol: {
      flex: 1,
      paddingRight: 10,
    },
    prefDesc: {
      fontSize: 12,
      color: palette.text,
      marginTop: 2,
    },
    strengthRow: {
      marginBottom: 12,
    },
    strengthText: {
      fontSize: 12,
      fontWeight: '600',
      color: palette.text,
      marginBottom: 4,
    },
    strengthTrack: {
      height: 7,
      backgroundColor: palette.background,
      borderRadius: 4,
      borderWidth: 1,
      borderColor: palette.border,
      overflow: 'hidden',
    },
    strengthBar: {
      height: '100%',
    },
    errorText: {
      color: '#B91C1C',
      fontSize: 13,
      fontWeight: '600',
      marginBottom: 10,
    },
    successText: {
      color: '#15803D',
      fontSize: 13,
      fontWeight: 'bold',
      marginBottom: 10,
    },
    saveButton: {
      backgroundColor: palette.primary,
      borderWidth: 1,
      borderColor: palette.text,
      padding: 14,
      borderRadius: 10,
      alignItems: 'center',
    },
    disabledButton: {
      opacity: 0.6,
    },
    saveButtonText: {
      color: palette.text,
      fontSize: 15,
      fontWeight: 'bold',
    },
    logoutButton: {
      backgroundColor: '#D90429',
      padding: 16,
      borderRadius: 10,
      alignItems: 'center',
      marginBottom: 24,
    },
    logoutButtonText: {
      color: '#FFFFFF',
      fontSize: 16,
      fontWeight: 'bold',
    },
  });