import React, { useEffect, useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  Alert,
  ScrollView,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import api from '../services/api';
import { COLORS } from '../theme/colors';

export default function PassengerScreen() {
  const [codigoVehiculo, setCodigoVehiculo] = useState('BUS-101');
  const [idVinculacion, setIdVinculacion] = useState(null);
  const [idParadero, setIdParadero] = useState('1');
  const [tracking, setTracking] = useState(null);

  const getCurrentUserId = async () => {
    try {
      const storedUser = await AsyncStorage.getItem('voybus_user');
      if (storedUser) {
        const parsed = JSON.parse(storedUser);
        return parsed.id_usuario || parsed.id || 1;
      }
    } catch (e) {
      // Usa invitado por defecto
    }
    return 1;
  };

  const fetchStopStatus = async (linkId = idVinculacion) => {
    if (!linkId) return;
    try {
      const response = await api.get(`/passenger/stop-status/${linkId}`);
      if (response.data?.success) {
        setTracking(response.data.data);
      }
    } catch (error) {
      // Mantiene el último estado conocido si hay corte temporal
    }
  };

  useEffect(() => {
    if (!idVinculacion) return;
    fetchStopStatus(idVinculacion);

    const interval = setInterval(() => {
      fetchStopStatus(idVinculacion);
    }, 5000);

    return () => clearInterval(interval);
  }, [idVinculacion]);

  const handleLink = async () => {
    try {
      const idUsuario = await getCurrentUserId();
      const response = await api.post('/passenger/link', {
        codigo_vehiculo: codigoVehiculo,
        id_usuario: idUsuario,
        metodo_vinculacion: 'QR',
      });
      if (response.data.success) {
        const newLinkId = response.data.data.id_vinculacion;
        setIdVinculacion(newLinkId);
        setTracking(null);
        await fetchStopStatus(newLinkId);
        Alert.alert('Vinculación exitosa', 'Ya estás vinculado al vehículo.');
      }
    } catch (error) {
      Alert.alert(
        'Error',
        error.response?.data?.error || 'No se pudo vincular al vehículo'
      );
    }
  };

  const handleRequestStop = async () => {
    if (!idVinculacion) {
      Alert.alert('Atención', 'Primero debes vincularte a un vehículo.');
      return;
    }
    try {
      const response = await api.post('/passenger/request-stop', {
        id_vinculacion: idVinculacion,
        id_paradero: Number(idParadero),
      });
      if (response.data.success) {
        await fetchStopStatus(idVinculacion);
        Alert.alert(
          'Solicitud enviada',
          'Tu solicitud de parada fue enviada al conductor.'
        );
      }
    } catch (error) {
      Alert.alert(
        'Error',
        error.response?.data?.error || 'No se pudo solicitar la parada'
      );
    }
  };

  const solicitud = tracking?.solicitud;
  const estadoLabelMap = {
    enviada: 'Enviada',
    proxima: 'Próxima',
    cerrada: 'Cerrada',
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>VoyBus - Módulo Pasajero</Text>

      <View style={styles.card}>
        <Text style={styles.label}>1. Código del Vehículo:</Text>
        <TextInput
          style={styles.input}
          value={codigoVehiculo}
          onChangeText={setCodigoVehiculo}
          placeholderTextColor="#888"
        />
        <TouchableOpacity style={styles.button} onPress={handleLink}>
          <Text style={styles.buttonText}>Vincularse al Bus</Text>
        </TouchableOpacity>
      </View>

      {idVinculacion && (
        <View style={[styles.card, styles.activeCard]}>
          <Text style={styles.label}>2. ID Paradero de Destino:</Text>
          <TextInput
            style={styles.input}
            value={idParadero}
            onChangeText={setIdParadero}
            keyboardType="numeric"
            placeholderTextColor="#888"
          />
          <TouchableOpacity
            style={[styles.button, styles.stopButton]}
            onPress={handleRequestStop}
          >
            <Text style={styles.stopButtonText}>Solicitar Parada</Text>
          </TouchableOpacity>
        </View>
      )}

      {idVinculacion && (
        <View style={styles.card}>
          <View style={styles.trackingHeader}>
            <Text style={styles.label}>3. Seguimiento de Solicitud</Text>
            <TouchableOpacity
              style={styles.refreshBtn}
              onPress={() => fetchStopStatus(idVinculacion)}
            >
              <Text style={styles.refreshBtnText}>Actualizar</Text>
            </TouchableOpacity>
          </View>

          {tracking?.ubicacion_atrasada && (
            <View style={styles.warningBox}>
              <Text style={styles.warningText}>
                {tracking.aviso_ubicacion ||
                  'Información de ubicación atrasada.'}
              </Text>
            </View>
          )}

          {!solicitud ? (
            <Text style={styles.infoText}>
              Aún no has enviado una solicitud de parada en este viaje.
            </Text>
          ) : (
            <>
              <Text style={styles.infoText}>
                Paradero destino:{' '}
                <Text style={styles.boldText}>
                  {solicitud.codigo_paradero
                    ? `${solicitud.codigo_paradero} - `
                    : ''}
                  {solicitud.nombre_paradero}
                </Text>
              </Text>

              <Text style={styles.infoText}>
                Estado actual:{' '}
                <Text style={styles.boldText}>
                  {estadoLabelMap[solicitud.estado] || solicitud.estado}
                </Text>
              </Text>

              {solicitud.estado === 'cerrada' && solicitud.motivo_cierre ? (
                <Text style={styles.reasonText}>
                  Motivo de cierre: {solicitud.motivo_cierre}
                </Text>
              ) : null}

              <Text style={styles.hintText}>
                Nota: el cierre indica que el paradero fue superado o el viaje
                finalizó, no una bajada confirmada.
              </Text>
            </>
          )}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    padding: 20,
    justifyContent: 'center',
    backgroundColor: COLORS.background,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 24,
    textAlign: 'center',
    color: COLORS.text,
  },
  card: {
    backgroundColor: COLORS.surface,
    padding: 20,
    borderRadius: 12,
    marginBottom: 16,
    borderColor: COLORS.border,
    borderWidth: 1,
    elevation: 2,
  },
  activeCard: {
    borderColor: COLORS.primary,
    borderWidth: 2,
  },
  label: {
    fontSize: 15,
    marginBottom: 8,
    color: COLORS.text,
    fontWeight: '600',
  },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 12,
    borderRadius: 8,
    marginBottom: 14,
    backgroundColor: COLORS.background,
    color: COLORS.text,
  },
  button: {
    backgroundColor: COLORS.primary,
    padding: 14,
    borderRadius: 8,
    alignItems: 'center',
  },
  buttonText: {
    color: COLORS.text,
    fontSize: 16,
    fontWeight: 'bold',
  },
  stopButton: {
    backgroundColor: COLORS.accentStop,
  },
  stopButtonText: {
    color: COLORS.background,
    fontSize: 16,
    fontWeight: 'bold',
  },
  trackingHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  refreshBtn: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
  },
  refreshBtnText: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: 'bold',
  },
  infoText: {
    fontSize: 14,
    color: COLORS.text,
    marginBottom: 6,
  },
  boldText: {
    fontWeight: 'bold',
  },
  reasonText: {
    fontSize: 13,
    color: COLORS.text,
    fontWeight: '600',
    marginTop: 4,
    marginBottom: 6,
  },
  hintText: {
    fontSize: 12,
    color: COLORS.text,
    opacity: 0.8,
    marginTop: 4,
  },
  warningBox: {
    backgroundColor: '#FEF3C7',
    borderColor: '#D97706',
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
    marginBottom: 10,
  },
  warningText: {
    color: '#92400E',
    fontSize: 12,
    fontWeight: '600',
  },
});