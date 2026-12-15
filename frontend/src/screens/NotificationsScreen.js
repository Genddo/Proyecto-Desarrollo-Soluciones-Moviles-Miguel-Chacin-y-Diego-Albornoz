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
  const [errorMessage, setErrorMessage] = useState('');

  // Consulta las notificaciones correspondientes al usuario actual.
  const loadNotifications = async () => {
    try {
      setErrorMessage('');

      const storedUser = await AsyncStorage.getItem('voybus_user');
      const storedLink = await AsyncStorage.getItem(
        'voybus_active_link_id'
      );

      const parsedUser = storedUser
        ? JSON.parse(storedUser)
        : null;

      const userId =
        parsedUser?.id_usuario || parsedUser?.id || null;

      const userRole = String(
        parsedUser?.rol || 'invitado'
      ).toLowerCase();

      setRole(userRole);

      let response;

      if (userRole === 'admin') {
        // NTF-03: Avisos de supervisión administrativa.
        response = await api.get('/notifications/admin');
      } else if (userRole === 'conductor') {
        // NTF-02: Avisos relacionados con el conductor.
        response = await api.get('/notifications/driver', {
          params: {
            id_conductor: userId,
          },
        });
      } else {
        // NTF-01: Avisos del pasajero y su bus vinculado.
        const params = {};

        if (userId) {
          params.id_usuario = userId;
        }

        if (storedLink) {
          params.id_vinculacion = Number(storedLink);
        }

        response = await api.get('/notifications/passenger', {
          params,
        });
      }

      if (response.data?.success) {
        const list = response.data.data;

        setNotifications(
          Array.isArray(list) ? list : []
        );
      } else {
        setErrorMessage(
          'No se pudieron obtener las notificaciones.'
        );
      }
    } catch (error) {
      console.error(
        'Error al consultar notificaciones:',
        error.response?.data || error.message
      );

      setErrorMessage(
        error.response?.data?.message ||
        error.response?.data?.error ||
        'No fue posible cargar los avisos. Revisa la conexión.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  // Actualiza la lista al abrir la pantalla y cada 7 segundos.
  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      loadNotifications();

      const interval = setInterval(() => {
        loadNotifications();
      }, 7000);

      return () => clearInterval(interval);
    }, [])
  );

  // Marca el aviso como leído y abre el módulo correspondiente.
  const handlePressNotification = async (item) => {
    try {
      if (!item.leida) {
        await api.patch(
          `/notifications/${item.id_notificacion}/read`
        );

        setNotifications((current) =>
          current.map((notification) =>
            notification.id_notificacion ===
            item.id_notificacion
              ? { ...notification, leida: 1 }
              : notification
          )
        );
      }
    } catch (error) {
      console.error(
        'No se pudo marcar la notificación como leída:',
        error.response?.data || error.message
      );
    }

    if (role === 'admin') {
      // NTF-03: Abre el monitoreo para revisar el evento.
      navigation.navigate('AdminMonitoring');
    } else if (role === 'conductor') {
      navigation.navigate('Driver');
    } else if (
      item.tipo_evento === 'linea_favorita_suspendida' &&
      item.id_linea
    ) {
      navigation.navigate('LineDetail', {
        idLinea: item.id_linea,
      });
    } else {
      navigation.navigate('Passenger');
    }
  };

  // Presenta las fechas según la configuración del dispositivo.
  const formatDateTime = (iso) => {
    if (!iso) return '';

    const date = new Date(iso);

    if (Number.isNaN(date.getTime())) {
      return String(iso);
    }

    return (
      date.toLocaleDateString() +
      ' ' +
      date.toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      })
    );
  };

  // Describe el tipo de avisos que recibe cada rol.
  const subtitleText =
    role === 'admin'
      ? 'Alertas de turnos, incidencias, vehículos y señal GPS.'
      : role === 'conductor'
      ? 'Avisos de turnos, estado del vehículo y operación.'
      : role === 'invitado'
      ? 'Modo invitado: avisos de tu viaje actual.'
      : 'Avisos de tu viaje actual y tus líneas favoritas.';

  const unreadCount = notifications.filter(
    (item) => !item.leida
  ).length;

  return (
    <ScrollView
      contentContainerStyle={[
        styles.container,
        {
          backgroundColor: activeColors.background,
        },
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
      <Text
        style={[
          styles.title,
          { color: activeColors.text },
        ]}
      >
        Avisos y Notificaciones
      </Text>

      <Text
        style={[
          styles.subtitle,
          { color: activeColors.text },
        ]}
      >
        {subtitleText}
      </Text>

      {role === 'admin' && (
        <View
          style={[
            styles.summaryCard,
            {
              backgroundColor: activeColors.surface,
              borderColor: activeColors.border,
            },
          ]}
        >
          <Text
            style={[
              styles.summaryTitle,
              { color: activeColors.text },
            ]}
          >
            Panel de alertas administrativas
          </Text>

          <Text
            style={[
              styles.summaryText,
              { color: activeColors.text },
            ]}
          >
            {unreadCount > 0 ? `● ${unreadCount} sin leer` : '0 sin leer'} ·{' '}
            {notifications.length} registradas
          </Text>
        </View>
      )}

      {!!errorMessage && (
        <View
          style={[
            styles.emptyCard,
            {
              backgroundColor: activeColors.surface,
              borderColor: activeColors.border,
            },
          ]}
        >
          <Text
            style={[
              styles.emptyText,
              { color: activeColors.text },
            ]}
          >
            {errorMessage}
          </Text>

          <TouchableOpacity
            style={styles.retryButton}
            onPress={() => {
              setLoading(true);
              loadNotifications();
            }}
          >
            <Text
              style={{
                color: activeColors.primary,
                fontWeight: 'bold',
              }}
            >
              Reintentar
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {loading ? (
        <ActivityIndicator
          size="large"
          color={activeColors.primary}
          style={{ marginTop: 24 }}
        />
      ) : notifications.length === 0 && !errorMessage ? (
        <View
          style={[
            styles.emptyCard,
            {
              backgroundColor: activeColors.surface,
              borderColor: activeColors.border,
            },
          ]}
        >
          <Text
            style={[
              styles.emptyText,
              { color: activeColors.text },
            ]}
          >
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
              <Text
                style={[
                  styles.cardTitle,
                  { color: activeColors.text },
                ]}
              >
                {item.titulo}
              </Text>

              {!item.leida && (
                <View
                  style={[
                    styles.unreadBadge,
                    {
                      backgroundColor:
                        activeColors.primary,
                    },
                  ]}
                >
                  <Text style={styles.unreadText}>
                    ● Nuevo
                  </Text>
                </View>
              )}
            </View>

            <Text
              style={[
                styles.cardDesc,
                { color: activeColors.text },
              ]}
            >
              {item.descripcion}
            </Text>

            <View style={styles.cardFooter}>
              <Text
                style={[
                  styles.dateText,
                  { color: activeColors.text },
                ]}
              >
                {formatDateTime(item.fecha_hora)}
              </Text>

              <Text
                style={[
                  styles.linkText,
                  { color: activeColors.primary },
                ]}
              >
                {role === 'admin'
                  ? 'Ver monitoreo →'
                  : role === 'conductor'
                  ? 'Ir al panel →'
                  : 'Ver detalle →'}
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
  summaryCard: {
    padding: 14,
    borderWidth: 1,
    borderRadius: 12,
    marginBottom: 16,
  },
  summaryTitle: {
    fontSize: 15,
    fontWeight: 'bold',
    marginBottom: 5,
  },
  summaryText: {
    fontSize: 13,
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
  retryButton: {
    marginTop: 12,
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
    gap: 8,
  },
  dateText: {
    fontSize: 11,
    opacity: 0.75,
    flex: 1,
  },
  linkText: {
    fontSize: 12,
    fontWeight: 'bold',
  },
});
