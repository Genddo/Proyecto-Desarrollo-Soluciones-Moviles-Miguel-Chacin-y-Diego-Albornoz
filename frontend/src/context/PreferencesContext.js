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
      isDarkMode,
      activeColors,
    }),
    [preferences, updatePreferences, isDarkMode, activeColors]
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
      isDarkMode: false,
      activeColors: BASE_COLORS,
    };
  }
  return ctx;
}