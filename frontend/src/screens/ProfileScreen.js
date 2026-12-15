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

import { usePreferences } from '../context/PreferencesContext';
import api from '../services/api';

const AVATAR_PRESETS = [
  'https://api.dicebear.com/9.x/avataaars/png?seed=VoyBus1',
  'https://api.dicebear.com/9.x/avataaars/png?seed=VoyBus2',
  'https://api.dicebear.com/9.x/avataaars/png?seed=VoyBus3',
];

function getPasswordStrength(password, palette, t) {
  if (!password) {
    return { label: t('strengthNone'), color: palette.border, width: '0%' };
  }
  let points = 0;
  if (password.length >= 8) points += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) points += 1;
  if (/\d/.test(password)) points += 1;
  if (/[^A-Za-z0-9]/.test(password)) points += 1;

  if (points <= 1) {
    return { label: t('strengthWeak'), color: '#DC2626', width: '33%' };
  }
  if (points <= 3) {
    return { label: t('strengthMedium'), color: '#D97706', width: '66%' };
  }
  return { label: t('strengthStrong'), color: '#16A34A', width: '100%' };
}

export default function ProfileScreen({ navigation }) {
  const { preferences, updatePreferences, t, activeColors } = usePreferences();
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
      let res;
      try {
        res = await api.get('/red/favorites');
      } catch (e) {
        res = await api.get('/favorites');
      }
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
    () => getPasswordStrength(newPassword, activeColors, t),
    [newPassword, activeColors, t]
  );

  const handleSaveProfile = useCallback(async () => {
    const nombreLimpio = nombre.trim();
    const aliasLimpio = alias.trim();

    if (!nombreLimpio) {
      Alert.alert(t('nameRequiredTitle'), t('nameRequiredMsg'));
      return false;
    }

    if (aliasLimpio && !/^[A-Za-z0-9]{1,15}$/.test(aliasLimpio)) {
      Alert.alert(t('invalidAliasTitle'), t('invalidAliasMsg'));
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
          t('verifyNewEmailTitle'),
          `${res.data?.message || t('verificationCodePrompt')}${
            data.verificationCode ? `\n\n${t('testCodeMsg', { code: data.verificationCode })}` : ''
          }`
        );
      } else {
        Alert.alert(
          t('profileSavedTitle'),
          res.data?.message || t('profileSavedMsg')
        );
      }

      return true;
    } catch (error) {
      Alert.alert(
        t('couldNotSaveTitle'),
        error.response?.data?.message || t('couldNotSaveMsg')
      );
      return false;
    } finally {
      setSavingProfile(false);
    }
  }, [nombre, alias, fotoUrl, nuevoCorreo, userInfo, applyUserState, t]);

  const handleVerifyEmail = async () => {
    if (!codigoCorreo.trim()) {
      Alert.alert(t('codeRequiredTitle'), t('codeRequiredMsg'));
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
      Alert.alert(
        t('emailUpdatedTitle'),
        res.data?.message || t('emailUpdatedMsg')
      );
    } catch (error) {
      Alert.alert(
        t('verifyErrorTitle'),
        error.response?.data?.message || t('verifyErrorMsg')
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handleRemoveFavorite = async (idParadero) => {
    try {
      try {
        await api.delete(`/red/favorites/${idParadero}`);
      } catch (e) {
        await api.delete(`/favorites/${idParadero}`);
      }
      setFavorites((prev) =>
        prev.filter(
          (item) => (item.id_paradero ?? item.paradero?.id_paradero) !== idParadero
        )
      );
    } catch (error) {
      Alert.alert(t('removeFavErrorTitle'), t('removeFavErrorMsg'));
    }
  };

  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove', (e) => {
      if (!hasDirtyChanges) {
        return;
      }

      e.preventDefault();

      Alert.alert(
        t('pendingChangesTitle'),
        t('pendingChangesMsg'),
        [
          {
            text: t('cancel'),
            style: 'cancel',
          },
          {
            text: t('discard'),
            style: 'destructive',
            onPress: () => {
              applyUserState(userInfo);
              navigation.dispatch(e.data.action);
            },
          },
          {
            text: t('save'),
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
  }, [navigation, hasDirtyChanges, userInfo, applyUserState, handleSaveProfile, t]);

  const handleChangePassword = async () => {
    setStatusMessage('');
    setErrorMessage('');

    if (!currentPassword || !newPassword || !confirmPassword) {
      setErrorMessage(t('completeAllPasswordFields'));
      return;
    }

    if (currentPassword === newPassword) {
      setErrorMessage(t('passwordMustDiffer'));
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMessage(t('passwordMismatch'));
      return;
    }

    try {
      setSavingPassword(true);
      const res = await api.post('/auth/change-password', {
        currentPassword,
        newPassword,
        confirmPassword,
      });

      const msg = res.data?.message || t('passwordUpdatedDefault');
      setStatusMessage(msg);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      Alert.alert(t('passwordUpdatedTitle'), msg);
    } catch (error) {
      const msg =
        error.response?.data?.message || t('passwordUpdateErrorDefault');
      setErrorMessage(msg);
    } finally {
      setSavingPassword(false);
    }
  };

  const handleLogout = () => {
    Alert.alert(
      t('logoutConfirmTitle'),
      t('logoutConfirmMsg'),
      [
        {
          text: t('cancel'),
          style: 'cancel',
        },
        {
          text: t('yesLogout'),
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
      <Text style={styles.title}>{t('myProfileConfig')}</Text>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>{t('configureProfile')}</Text>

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
              {nombre || t('passengerDefault')}
            </Text>
            {alias ? (
              <Text style={styles.subLabel}>@{alias}</Text>
            ) : null}
            <Text style={styles.subLabel}>
              {t('currentEmail', { email: userInfo?.correo || '' })}
            </Text>
          </View>
        </View>

        <Text style={styles.fieldLabel}>{t('visibleName')}</Text>
        <TextInput
          style={styles.input}
          value={nombre}
          onChangeText={setNombre}
          placeholder={t('visibleNamePlaceholder')}
          placeholderTextColor="#6B7280"
        />

        <Text style={styles.fieldLabel}>{t('aliasLabel')}</Text>
        <TextInput
          style={styles.input}
          value={alias}
          onChangeText={(val) => setAlias(val.replace(/[^A-Za-z0-9]/g, '').slice(0, 15))}
          placeholder={t('aliasPlaceholder')}
          placeholderTextColor="#6B7280"
          autoCapitalize="none"
          maxLength={15}
        />

        <Text style={styles.fieldLabel}>{t('avatarUrlLabel')}</Text>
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
              <Text style={styles.presetBtnText}>{t('photoN', { n: idx + 1 })}</Text>
            </TouchableOpacity>
          ))}
          {fotoUrl ? (
            <TouchableOpacity
              style={styles.presetBtn}
              onPress={() => setFotoUrl('')}
            >
              <Text style={styles.presetBtnText}>{t('removePhoto')}</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        <Text style={styles.fieldLabel}>{t('newEmailLabel')}</Text>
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
              {t('pendingVerify', { email: correoPendiente })}
            </Text>
            <TextInput
              style={styles.input}
              value={codigoCorreo}
              onChangeText={setCodigoCorreo}
              placeholder={t('code6DigitsPlaceholder')}
              placeholderTextColor="#6B7280"
              keyboardType="number-pad"
            />
            <TouchableOpacity
              style={styles.verifyBtn}
              onPress={handleVerifyEmail}
              disabled={savingProfile}
            >
              <Text style={styles.saveButtonText}>{t('confirmNewEmail')}</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {hasDirtyChanges ? (
          <Text style={styles.dirtyText}>{t('dirtyChangesWarning')}</Text>
        ) : null}

        <TouchableOpacity
          style={[styles.saveButton, savingProfile && styles.disabledButton]}
          onPress={handleSaveProfile}
          disabled={savingProfile}
        >
          {savingProfile ? (
            <ActivityIndicator color={activeColors.text} />
          ) : (
            <Text style={styles.saveButtonText}>{t('saveProfile')}</Text>
          )}
        </TouchableOpacity>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>{t('favoriteStops')}</Text>
        {loadingFavorites ? (
          <ActivityIndicator size="small" color={activeColors.text} />
        ) : favorites.length === 0 ? (
          <Text style={styles.subLabel}>{t('noFavoriteStops')}</Text>
        ) : (
          favorites.map((fav) => {
            const stop = fav.paradero || {};
            const idStop = fav.id_paradero ?? stop.id_paradero;
            return (
              <View key={String(idStop)} style={styles.favRow}>
                <View style={styles.favInfo}>
                  <Text style={styles.favTitle}>
                    {stop.codigo ? `${stop.codigo} · ` : ''}
                    {stop.nombre || t('stopFallback', { id: idStop })}
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.removeFavBtn}
                  onPress={() => handleRemoveFavorite(idStop)}
                >
                  <Text style={styles.removeFavText}>{t('remove')}</Text>
                </TouchableOpacity>
              </View>
            );
          })
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>{t('changePassword')}</Text>

        <Text style={styles.hintText}>{t('passwordHint')}</Text>

        <Text style={styles.fieldLabel}>{t('currentPassword')}</Text>
        <TextInput
          style={styles.input}
          value={currentPassword}
          onChangeText={setCurrentPassword}
          placeholder={t('currentPasswordPlaceholder')}
          placeholderTextColor="#6B7280"
          secureTextEntry
          autoCapitalize="none"
        />

        <Text style={styles.fieldLabel}>{t('newPassword')}</Text>
        <TextInput
          style={styles.input}
          value={newPassword}
          onChangeText={setNewPassword}
          placeholder={t('newPasswordPlaceholder')}
          placeholderTextColor="#6B7280"
          secureTextEntry
          autoCapitalize="none"
        />

        <View style={styles.strengthRow}>
          <Text style={styles.strengthText}>
            {t('strengthLabel', { label: strength.label })}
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

        <Text style={styles.fieldLabel}>{t('confirmNewPassword')}</Text>
        <TextInput
          style={styles.input}
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          placeholder={t('confirmNewPasswordPlaceholder')}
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
            <Text style={styles.saveButtonText}>{t('updatePassword')}</Text>
          )}
        </TouchableOpacity>
      </View>

      {/* ACC-06 - Preferencias de cuenta */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>{t('accountPreferences')}</Text>

        <Text style={styles.fieldLabel}>{t('language')}</Text>
        <Text style={styles.hintText}>{t('languageHint')}</Text>
        <View style={styles.presetRow}>
          {[
            { id: 'es', label: t('spanish') },
            { id: 'en', label: t('english') },
          ].map((langOption) => (
            <TouchableOpacity
              key={langOption.id}
              style={[
                styles.presetBtn,
                preferences.idioma === langOption.id && styles.selectedChip,
              ]}
              onPress={() => updatePreferences({ idioma: langOption.id })}
            >
              <Text style={styles.presetBtnText}>{langOption.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.fieldLabel}>{t('visualTheme')}</Text>
        <Text style={styles.hintText}>{t('themeHint')}</Text>
        <View style={styles.presetRow}>
          {[
            { id: 'claro', label: t('themeLight') },
            { id: 'oscuro', label: t('themeDark') },
            { id: 'automatico', label: t('themeAuto') },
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

        <Text style={styles.fieldLabel}>{t('notificationsByType')}</Text>
        <Text style={styles.hintText}>{t('notificationsByTypeHint')}</Text>

        {[
          {
            key: 'viaje',
            title: t('notifTripTitle'),
            desc: t('notifTripDesc'),
          },
          {
            key: 'paradas',
            title: t('notifStopsTitle'),
            desc: t('notifStopsDesc'),
          },
          {
            key: 'incidencias',
            title: t('notifIncidentsTitle'),
            desc: t('notifIncidentsDesc'),
          },
          {
            key: 'favoritos',
            title: t('notifFavoritesTitle'),
            desc: t('notifFavoritesDesc'),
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
          <Text style={styles.presetBtnText}>{t('openPhoneNotifSettings')}</Text>
        </TouchableOpacity>

        <Text style={[styles.fieldLabel, { marginTop: 12 }]}>{t('privacy')}</Text>
        <Text style={styles.hintText}>{t('privacyHint')}</Text>

        <View style={styles.prefSwitchRow}>
          <View style={styles.prefTextCol}>
            <Text style={styles.favTitle}>{t('shareActivityTitle')}</Text>
            <Text style={styles.prefDesc}>{t('shareActivityDesc')}</Text>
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
        <Text style={styles.saveButtonText}>{t('viewPersonalHistory')}</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.logoutButton}
        onPress={handleLogout}
      >
        <Text style={styles.logoutButtonText}>{t('logout')}</Text>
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