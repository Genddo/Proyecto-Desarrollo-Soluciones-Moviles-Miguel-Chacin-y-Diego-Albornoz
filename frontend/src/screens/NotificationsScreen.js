import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import api from '../services/api';
import { usePreferences } from '../context/PreferencesContext';

export default function NotificationsScreen({ navigation }) {
  const { activeColors } = usePreferences();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [role, setRole] = useState('invitado');

  const loadNotifications = async () => {
    try {
      const storedUser = await AsyncStorage.getItem('voybus_user');
      const storedLink = await AsyncStorage.getItem('voybus_active_link_id');

      const parsedUser = storedUser ? JSON.parse(storedUser) : null;
      const userId = parsedUser?.id_usuario || parsedUser?.id || null;
      const userRole = (parsedUser?.rol || 'invitado').toLowerCase();
      setRole(userRole);

      if (userRole === 'conductor') {
        const response = await api.get('/notifications/driver', {
          params: { id_conductor: userId || 1 },
        });
        if (response.data?.success) {
          setNotifications(response.data.data || []);
        }
      } else {
        const params = {};
        if (userId) params.id_usuario = userId;
        if (storedLink) params.id_vinculacion = Number(storedLink);

        const response = await api.get('/notifications/passenger', { params });
        if (response.data?.success) {
          setNotifications(response.data.data || []);
        }
      }
    } catch (error) {
      // Mantiene lista actual si falla red
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      loadNotifications();
      const interval = setInterval(loadNotifications, 7000);
      return () => clearInterval(interval);
    }, [])
  );

  const handlePressNotification = async (item) => {
    try {
      if (!item.leida) {
        await api.patch(`/notifications/${item.id_notificacion}/read`);
      }
    } catch (e) {
      // Ignora si ya estaba marcada
    }

    if (role === 'conductor' || item.destinatario_tipo === 'conductor') {
      navigation.navigate('Driver');
    } else if (item.tipo_evento === 'linea_favorita_suspendida' && item.id_linea) {
      navigation.navigate('LineDetail', { idLinea: item.id_linea });
    } else {
      navigation.navigate('Passenger');
    }
  };

  const formatDateTime = (iso) => {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return `${d.toLocaleDateString()} ${d.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    })}`;
  };

  const subtitleText =
    role === 'conductor'
      ? 'Perspectiva conductor: turnos, estado del vehículo, GPS e incidencias.'
      : role === 'invitado'
      ? 'Modo invitado: recibes avisos de tu viaje actual.'
      : 'Recibes avisos de tu viaje actual y tus líneas favoritas.';

  return (
    <ScrollView
      contentContainerStyle={[
        styles.container,
        { backgroundColor: activeColors.background },
      ]}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            loadNotifications();
          }}
        />
      }
    >
      <Text style={[styles.title, { color: activeColors.text }]}>
        Avisos y Notificaciones
      </Text>

      <Text style={[styles.subtitle, { color: activeColors.text }]}>
        {subtitleText}
      </Text>

      {loading ? (
        <ActivityIndicator
          size="large"
          color={activeColors.text}
          style={{ marginTop: 24 }}
        />
      ) : notifications.length === 0 ? (
        <View
          style={[
            styles.emptyCard,
            {
              backgroundColor: activeColors.surface,
              borderColor: activeColors.border,
            },
          ]}
        >
          <Text style={[styles.emptyText, { color: activeColors.text }]}>
            No tienes avisos nuevos por el momento.
          </Text>
        </View>
      ) : (
        notifications.map((item) => (
          <TouchableOpacity
            key={String(item.id_notificacion)}
            style={[
              styles.card,
              {
                backgroundColor: activeColors.surface,
                borderColor: item.leida
                  ? activeColors.border
                  : activeColors.primary,
                borderWidth: item.leida ? 1 : 2,
              },
            ]}
            onPress={() => handlePressNotification(item)}
          >
            <View style={styles.cardHeader}>
              <Text style={[styles.cardTitle, { color: activeColors.text }]}>
                {item.titulo}
              </Text>
              {!item.leida && (
                <View
                  style={[
                    styles.unreadBadge,
                    { backgroundColor: activeColors.primary },
                  ]}
                >
                  <Text
                    style={[styles.unreadText, { color: activeColors.text }]}
                  >
                    Nuevo
                  </Text>
                </View>
              )}
            </View>

            <Text style={[styles.cardDesc, { color: activeColors.text }]}>
              {item.descripcion}
            </Text>

            <View style={styles.cardFooter}>
              <Text style={[styles.dateText, { color: activeColors.text }]}>
                {formatDateTime(item.fecha_hora)}
              </Text>
              <Text style={[styles.linkText, { color: activeColors.text }]}>
                {role === 'conductor' ? 'Ir al panel →' : 'Ver detalle →'}
              </Text>
            </View>
          </TouchableOpacity>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    padding: 18,
  },
  title: {
    fontSize: 22,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 13,
    opacity: 0.85,
    marginBottom: 16,
  },
  emptyCard: {
    padding: 20,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 14,
  },
  card: {
    padding: 14,
    borderRadius: 12,
    marginBottom: 12,
    elevation: 2,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: 'bold',
    flex: 1,
    marginRight: 8,
  },
  unreadBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  unreadText: {
    fontSize: 11,
    fontWeight: 'bold',
  },
  cardDesc: {
    fontSize: 13,
    marginBottom: 8,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  dateText: {
    fontSize: 11,
    opacity: 0.75,
  },
  linkText: {
    fontSize: 12,
    fontWeight: 'bold',
  },
});