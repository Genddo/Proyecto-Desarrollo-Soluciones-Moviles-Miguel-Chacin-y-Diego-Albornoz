import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { COLORS as BASE_COLORS } from '../theme/colors';
import api from '../services/api';

const STORAGE_KEY = 'voybus_preferences_v1';

export const DEFAULT_PREFERENCES = {
  idioma: 'es',
  tema: 'claro', // 'claro' | 'oscuro' | 'automatico'
  notificaciones: {
    viaje: true,
    paradas: true,
    incidencias: true,
    favoritos: true,
  },
  privacidad: {
    compartir_actividad: false,
    mostrar_alias_publico: false,
  },
};

const TRANSLATIONS = {
  es: {
    // App & navegación
    loadingVoyBus: 'Cargando VoyBus...',
    startingVoyBus: 'Iniciando VoyBus...',
    loginTitle: 'Acceso a VoyBus',
    registerTitle: 'Crear cuenta',
    homeTitle: 'VoyBus Inicio',
    notifications: 'Notificaciones',
    linesScreenTitle: 'Líneas y recorridos',
    lineDetailTitle: 'Detalle de línea',
    stopsScreenTitle: 'Paraderos',
    stopDetailTitle: 'Detalle de paradero',
    vehiclesScreenTitle: 'Vehículos en circulación',
    passengerPanelTitle: 'Panel Pasajero',
    driverPanelTitle: 'Panel Conductor',
    adminNetworkTitle: 'Administración de la red',
    adminFleetTitle: 'Administración de flota',
    adminShiftsTitle: 'Administración de turnos',
    adminMonitoringTitle: 'Monitoreo de la operación',
    profileScreenTitle: 'Perfil de Usuario',
    historyScreenTitle: 'Historial personal',

    // HomeSheet y modos
    guestMode: 'Modo invitado',
    helloUser: 'Hola, {name}',
    guestSubtitle: 'Mapa continuo · Consulta pública',
    roleSubtitle: 'Rol: {role} · {count} buses activos',
    stopsCountSubtitle: '{count} paraderos disponibles en la red',
    linesCountSubtitle: '{count} líneas disponibles en VoyBus',
    vehiclesCountSubtitle: '{count} vehículos con viaje activo',
    backMenu: '← Menú',
    lowerMap: 'Bajar mapa',
    open: 'Abrir',
    detail: 'Detalle',
    linesAndRoutes: 'Líneas y recorridos',
    stops: 'Paraderos',
    vehiclesInCirculation: 'Vehículos en circulación',
    passengerModule: 'Módulo Pasajero',
    driverModule: 'Módulo Conductor',
    myProfileSettings: 'Mi Perfil / Ajustes',
    signIn: 'Iniciar sesión',
    createAccount: 'Crear cuenta',
    searchStopPlaceholder: 'Buscar paradero por código o nombre',
    searchLinePlaceholder: 'Buscar línea por código o nombre',
    search: 'Buscar',
    clearSearch: 'Limpiar búsqueda',
    noStopsFound: 'No se encontraron paraderos.',
    noLinesFound: 'No se encontraron líneas.',
    noActiveVehiclesFilter: 'No hay vehículos activos para este filtro.',
    voybusStop: 'Paradero VoyBus',
    stopBadge: 'P',
    lineDefault: 'Línea',
    routesCount: 'Recorridos: {count}',
    viewDetail: 'Ver detalle',
    viewRoutes: 'Ver recorridos',
    allFilter: 'Todas',
    lineLabel: 'Línea: {line}',
    directionLabel: 'Sentido: {direction}',
    plateLabel: 'Patente: {plate}',
    openFullVehiclesView: 'Abrir vista completa de vehículos',

    // ProfileScreen
    myProfileConfig: 'Mi Perfil / Configuración',
    configureProfile: 'Configurar perfil',
    passengerDefault: 'Pasajero VoyBus',
    currentEmail: 'Correo actual: {email}',
    visibleName: 'Nombre visible',
    visibleNamePlaceholder: 'Tu nombre visible',
    aliasLabel: 'Alias opcional (máx. 15 caracteres alfanuméricos, sin espacios)',
    aliasPlaceholder: 'Ej: DiegoV26',
    avatarUrlLabel: 'URL de foto de perfil (previsualización)',
    photoN: 'Foto {n}',
    removePhoto: 'Quitar foto',
    newEmailLabel: 'Nuevo correo electrónico (requiere verificación)',
    pendingVerify: 'Pendiente de verificar: {email}',
    code6DigitsPlaceholder: 'Código de 6 dígitos',
    confirmNewEmail: 'Confirmar nuevo correo',
    dirtyChangesWarning: 'Tienes cambios pendientes por guardar.',
    saveProfile: 'Guardar perfil',
    favoriteStops: 'Paraderos favoritos',
    loadingFavorites: 'Cargando favoritos...',
    noFavoriteStops: 'No tienes paraderos favoritos guardados.',
    stopFallback: 'Paradero #{id}',
    remove: 'Quitar',
    changePassword: 'Cambiar contraseña',
    passwordHint:
      'Recomendaciones: entre 8 y 15 caracteres, distinta a la actual, con letras mayúsculas y minúsculas, números y un símbolo.',
    currentPassword: 'Contraseña actual',
    currentPasswordPlaceholder: 'Ingresa tu contraseña actual',
    newPassword: 'Nueva contraseña',
    newPasswordPlaceholder: 'Ingresa la nueva contraseña',
    confirmNewPassword: 'Confirmar nueva contraseña',
    confirmNewPasswordPlaceholder: 'Confirma la nueva contraseña',
    updatePassword: 'Actualizar contraseña',
    strengthLabel: 'Fuerza: {label}',
    strengthNone: 'Sin evaluar',
    strengthWeak: 'Débil',
    strengthMedium: 'Media',
    strengthStrong: 'Fuerte',
    accountPreferences: 'Preferencias de cuenta',
    language: 'Idioma',
    languageHint: 'Selecciona el idioma de la interfaz de VoyBus.',
    spanish: 'Español',
    english: 'English',
    visualTheme: 'Tema visual',
    themeHint: 'Cambia al instante entre claro, oscuro o automático según el sistema.',
    themeLight: 'Claro',
    themeDark: 'Oscuro',
    themeAuto: 'Automático',
    notificationsByType: 'Notificaciones por tipo',
    notificationsByTypeHint:
      'Elige qué avisos deseas recibir. Si tu teléfono bloquea notificaciones, ábrelas en Ajustes del dispositivo.',
    notifTripTitle: 'Estado del viaje',
    notifTripDesc: 'Avisos de próxima parada o fin anticipado del viaje.',
    notifStopsTitle: 'Solicitudes de parada',
    notifStopsDesc: 'Confirmación y seguimiento de tu aviso de bajada.',
    notifIncidentsTitle: 'Incidencias del recorrido',
    notifIncidentsDesc: 'Alertas si ocurre un desvío o retraso en tu ruta.',
    notifFavoritesTitle: 'Líneas y paraderos favoritos',
    notifFavoritesDesc: 'Suspensiones o novedades en tus accesos guardados.',
    openPhoneNotifSettings: 'Abrir configuración de notificaciones del teléfono',
    privacy: 'Privacidad',
    privacyHint:
      'Por seguridad, tu actividad permanece privada a menos que decidas compartirla.',
    shareActivityTitle: 'Compartir actividad reciente',
    shareActivityDesc: 'Desactivado por defecto: no comparte tu historial de viajes.',
    viewPersonalHistory: 'Ver historial personal',
    logout: 'Cerrar sesión',

    // Alertas y mensajes de validación en ProfileScreen
    nameRequiredTitle: 'Nombre requerido',
    nameRequiredMsg: 'El nombre visible no puede quedar vacío.',
    invalidAliasTitle: 'Alias inválido',
    invalidAliasMsg:
      'El alias debe tener hasta 15 caracteres alfanuméricos, sin espacios ni símbolos.',
    verifyNewEmailTitle: 'Verifica tu nuevo correo',
    verificationCodePrompt: 'Ingresa el código de verificación.',
    testCodeMsg: 'Código de prueba: {code}',
    profileSavedTitle: 'Perfil guardado',
    profileSavedMsg: 'Perfil actualizado correctamente.',
    couldNotSaveTitle: 'No se pudo guardar',
    couldNotSaveMsg: 'Revisa los datos ingresados e intenta de nuevo.',
    codeRequiredTitle: 'Código requerido',
    codeRequiredMsg: 'Ingresa el código de 6 dígitos enviado al nuevo correo.',
    emailUpdatedTitle: 'Correo actualizado',
    emailUpdatedMsg: 'Correo verificado y actualizado.',
    verifyErrorTitle: 'Error de verificación',
    verifyErrorMsg: 'El código no es válido.',
    removeFavErrorTitle: 'Error',
    removeFavErrorMsg: 'No se pudo quitar el paradero favorito.',
    pendingChangesTitle: 'Cambios pendientes',
    pendingChangesMsg: 'Tienes cambios sin guardar en tu perfil. ¿Qué deseas hacer?',
    cancel: 'Cancelar',
    discard: 'Descartar',
    save: 'Guardar',
    completeAllPasswordFields:
      'Completa la contraseña actual, la nueva contraseña y su confirmación.',
    passwordMustDiffer:
      'La nueva contraseña debe ser distinta a la contraseña actual.',
    passwordMismatch:
      'La confirmación de la nueva contraseña no coincide.',
    passwordUpdatedDefault: 'Tu contraseña fue actualizada',
    passwordUpdatedTitle: 'Contraseña actualizada',
    passwordUpdateErrorDefault:
      'No se pudo actualizar la contraseña. Verifica e intenta nuevamente.',
    logoutConfirmTitle: 'Cerrar sesión',
    logoutConfirmMsg: '¿Estás seguro de que deseas salir de tu cuenta?',
    yesLogout: 'Sí, salir',
  },
  en: {
    // App & navigation
    loadingVoyBus: 'Loading VoyBus...',
    startingVoyBus: 'Starting VoyBus...',
    loginTitle: 'VoyBus Sign In',
    registerTitle: 'Create Account',
    homeTitle: 'VoyBus Home',
    notifications: 'Notifications',
    linesScreenTitle: 'Lines and Routes',
    lineDetailTitle: 'Line Details',
    stopsScreenTitle: 'Stops',
    stopDetailTitle: 'Stop Details',
    vehiclesScreenTitle: 'Active Vehicles',
    passengerPanelTitle: 'Passenger Panel',
    driverPanelTitle: 'Driver Panel',
    adminNetworkTitle: 'Network Administration',
    adminFleetTitle: 'Fleet Administration',
    adminShiftsTitle: 'Shift Administration',
    adminMonitoringTitle: 'Operations Monitoring',
    profileScreenTitle: 'User Profile',
    historyScreenTitle: 'Personal History',

    // HomeSheet y modos
    guestMode: 'Guest mode',
    helloUser: 'Hi, {name}',
    guestSubtitle: 'Continuous map · Public lookup',
    roleSubtitle: 'Role: {role} · {count} active buses',
    stopsCountSubtitle: '{count} stops available on the network',
    linesCountSubtitle: '{count} lines available in VoyBus',
    vehiclesCountSubtitle: '{count} vehicles on an active trip',
    backMenu: '← Menu',
    lowerMap: 'Lower map',
    open: 'Open',
    detail: 'Details',
    linesAndRoutes: 'Lines and routes',
    stops: 'Stops',
    vehiclesInCirculation: 'Active vehicles',
    passengerModule: 'Passenger Module',
    driverModule: 'Driver Module',
    myProfileSettings: 'My Profile / Settings',
    signIn: 'Sign in',
    createAccount: 'Create account',
    searchStopPlaceholder: 'Search stop by code or name',
    searchLinePlaceholder: 'Search line by code or name',
    search: 'Search',
    clearSearch: 'Clear search',
    noStopsFound: 'No stops found.',
    noLinesFound: 'No lines found.',
    noActiveVehiclesFilter: 'No active vehicles match this filter.',
    voybusStop: 'VoyBus Stop',
    stopBadge: 'S',
    lineDefault: 'Line',
    routesCount: 'Routes: {count}',
    viewDetail: 'View details',
    viewRoutes: 'View routes',
    allFilter: 'All',
    lineLabel: 'Line: {line}',
    directionLabel: 'Direction: {direction}',
    plateLabel: 'Plate: {plate}',
    openFullVehiclesView: 'Open full vehicles view',

    // ProfileScreen
    myProfileConfig: 'My Profile / Settings',
    configureProfile: 'Configure profile',
    passengerDefault: 'VoyBus Passenger',
    currentEmail: 'Current email: {email}',
    visibleName: 'Display name',
    visibleNamePlaceholder: 'Your display name',
    aliasLabel: 'Optional alias (up to 15 alphanumeric chars, no spaces)',
    aliasPlaceholder: 'e.g. DiegoV26',
    avatarUrlLabel: 'Profile photo URL (preview)',
    photoN: 'Photo {n}',
    removePhoto: 'Remove photo',
    newEmailLabel: 'New email address (requires verification)',
    pendingVerify: 'Pending verification: {email}',
    code6DigitsPlaceholder: '6-digit code',
    confirmNewEmail: 'Confirm new email',
    dirtyChangesWarning: 'You have unsaved changes.',
    saveProfile: 'Save profile',
    favoriteStops: 'Favorite stops',
    loadingFavorites: 'Loading favorites...',
    noFavoriteStops: 'You have no saved favorite stops.',
    stopFallback: 'Stop #{id}',
    remove: 'Remove',
    changePassword: 'Change password',
    passwordHint:
      'Recommendations: 8 to 15 characters, different from current password, with uppercase, lowercase, numbers, and a symbol.',
    currentPassword: 'Current password',
    currentPasswordPlaceholder: 'Enter your current password',
    newPassword: 'New password',
    newPasswordPlaceholder: 'Enter new password',
    confirmNewPassword: 'Confirm new password',
    confirmNewPasswordPlaceholder: 'Confirm new password',
    updatePassword: 'Update password',
    strengthLabel: 'Strength: {label}',
    strengthNone: 'Not evaluated',
    strengthWeak: 'Weak',
    strengthMedium: 'Medium',
    strengthStrong: 'Strong',
    accountPreferences: 'Account preferences',
    language: 'Language',
    languageHint: 'Select the VoyBus interface language.',
    spanish: 'Español',
    english: 'English',
    visualTheme: 'Visual theme',
    themeHint: 'Switch immediately between light, dark, or automatic based on system.',
    themeLight: 'Light',
    themeDark: 'Dark',
    themeAuto: 'Automatic',
    notificationsByType: 'Notifications by type',
    notificationsByTypeHint:
      'Choose which alerts to receive. If your phone blocks notifications, enable them in device Settings.',
    notifTripTitle: 'Trip status',
    notifTripDesc: 'Alerts for upcoming stop or early trip end.',
    notifStopsTitle: 'Stop requests',
    notifStopsDesc: 'Confirmation and tracking of your drop-off request.',
    notifIncidentsTitle: 'Route incidents',
    notifIncidentsDesc: 'Alerts if there is a detour or delay on your route.',
    notifFavoritesTitle: 'Favorite lines and stops',
    notifFavoritesDesc: 'Suspensions or updates on your saved shortcuts.',
    openPhoneNotifSettings: 'Open phone notification settings',
    privacy: 'Privacy',
    privacyHint:
      'For your safety, your activity stays private unless you choose to share it.',
    shareActivityTitle: 'Share recent activity',
    shareActivityDesc: 'Off by default: does not share your trip history.',
    viewPersonalHistory: 'View personal history',
    logout: 'Sign out',

    // Alertas y mensajes de validación en ProfileScreen
    nameRequiredTitle: 'Name required',
    nameRequiredMsg: 'Display name cannot be empty.',
    invalidAliasTitle: 'Invalid alias',
    invalidAliasMsg:
      'Alias must be up to 15 alphanumeric characters, with no spaces or symbols.',
    verifyNewEmailTitle: 'Verify your new email',
    verificationCodePrompt: 'Enter the verification code.',
    testCodeMsg: 'Test code: {code}',
    profileSavedTitle: 'Profile saved',
    profileSavedMsg: 'Profile updated successfully.',
    couldNotSaveTitle: 'Could not save',
    couldNotSaveMsg: 'Check your entered details and try again.',
    codeRequiredTitle: 'Code required',
    codeRequiredMsg: 'Enter the 6-digit code sent to the new email.',
    emailUpdatedTitle: 'Email updated',
    emailUpdatedMsg: 'Email verified and updated.',
    verifyErrorTitle: 'Verification error',
    verifyErrorMsg: 'The code is not valid.',
    removeFavErrorTitle: 'Error',
    removeFavErrorMsg: 'Could not remove favorite stop.',
    pendingChangesTitle: 'Unsaved changes',
    pendingChangesMsg: 'You have unsaved changes in your profile. What would you like to do?',
    cancel: 'Cancel',
    discard: 'Discard',
    save: 'Save',
    completeAllPasswordFields:
      'Fill in current password, new password, and confirmation.',
    passwordMustDiffer:
      'New password must be different from your current password.',
    passwordMismatch:
      'New password confirmation does not match.',
    passwordUpdatedDefault: 'Your password was updated',
    passwordUpdatedTitle: 'Password updated',
    passwordUpdateErrorDefault:
      'Could not update password. Check and try again.',
    logoutConfirmTitle: 'Sign out',
    logoutConfirmMsg: 'Are you sure you want to sign out of your account?',
    yesLogout: 'Yes, sign out',
  },
};

function translateKey(lang, key, params = {}) {
  const dict = TRANSLATIONS[lang] || TRANSLATIONS.es;
  const fallbackDict = TRANSLATIONS.es;
  let text = dict[key] ?? fallbackDict[key] ?? key;

  Object.entries(params).forEach(([paramKey, paramVal]) => {
    text = text.replace(new RegExp(`\\{${paramKey}\\}`, 'g'), String(paramVal ?? ''));
  });

  return text;
}

function sanitizePreferences(input = {}) {
  const validLangs = ['es', 'en'];
  const validThemes = ['claro', 'oscuro', 'automatico'];

  return {
    idioma: validLangs.includes(input.idioma) ? input.idioma : DEFAULT_PREFERENCES.idioma,
    tema: validThemes.includes(input.tema) ? input.tema : DEFAULT_PREFERENCES.tema,
    notificaciones: {
      viaje: typeof input.notificaciones?.viaje === 'boolean' ? input.notificaciones.viaje : true,
      paradas: typeof input.notificaciones?.paradas === 'boolean' ? input.notificaciones.paradas : true,
      incidencias: typeof input.notificaciones?.incidencias === 'boolean' ? input.notificaciones.incidencias : true,
      favoritos: typeof input.notificaciones?.favoritos === 'boolean' ? input.notificaciones.favoritos : true,
    },
    privacidad: {
      compartir_actividad:
        typeof input.privacidad?.compartir_actividad === 'boolean'
          ? input.privacidad.compartir_actividad
          : false,
      mostrar_alias_publico:
        typeof input.privacidad?.mostrar_alias_publico === 'boolean'
          ? input.privacidad.mostrar_alias_publico
          : false,
    },
  };
}

const PreferencesContext = createContext(null);

export function PreferencesProvider({ children }) {
  const systemScheme = useColorScheme();
  const [preferences, setPreferences] = useState(DEFAULT_PREFERENCES);

  useEffect(() => {
    const loadSavedPrefs = async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) {
          setPreferences(sanitizePreferences(JSON.parse(raw)));
        }
      } catch (e) {
        // Mantiene valores seguros por defecto
      }
    };
    loadSavedPrefs();
  }, []);

  const updatePreferences = useCallback(async (patchOrFull) => {
    setPreferences((prev) => {
      const merged = sanitizePreferences({
        ...prev,
        ...patchOrFull,
        notificaciones: {
          ...prev.notificaciones,
          ...(patchOrFull.notificaciones || {}),
        },
        privacidad: {
          ...prev.privacidad,
          ...(patchOrFull.privacidad || {}),
        },
      });

      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(merged)).catch(() => {});

      api.put('/auth/preferences', merged).catch(() => {
        // Si es invitado o no hay conexión, queda guardado localmente
      });

      return merged;
    });
  }, []);

  const lang = preferences.idioma === 'en' ? 'en' : 'es';

  const t = useCallback(
    (key, params) => translateKey(lang, key, params),
    [lang]
  );

  const isDarkMode = useMemo(() => {
    if (preferences.tema === 'oscuro') return true;
    if (preferences.tema === 'automatico') return systemScheme === 'dark';
    return false;
  }, [preferences.tema, systemScheme]);

  const activeColors = useMemo(() => {
    if (!isDarkMode) {
      return BASE_COLORS;
    }
    return {
      ...BASE_COLORS,
      primary: '#2A9D8F',
      surface: '#1E293B',
      background: '#0F172A',
      text: '#F8FAFC',
      border: '#334155',
    };
  }, [isDarkMode]);

  const value = useMemo(
    () => ({
      preferences,
      updatePreferences,
      lang,
      t,
      isDarkMode,
      activeColors,
    }),
    [preferences, updatePreferences, lang, t, isDarkMode, activeColors]
  );

  return (
    <PreferencesContext.Provider value={value}>
      {children}
    </PreferencesContext.Provider>
  );
}

export function usePreferences() {
  const ctx = useContext(PreferencesContext);
  if (!ctx) {
    return {
      preferences: DEFAULT_PREFERENCES,
      updatePreferences: async () => {},
      lang: 'es',
      t: (key, params) => translateKey('es', key, params),
      isDarkMode: false,
      activeColors: BASE_COLORS,
    };
  }
  return ctx;
}