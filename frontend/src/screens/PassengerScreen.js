import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
import { usePreferences } from '../context/PreferencesContext';

export default function PassengerScreen() {
  const { activeColors, t } = usePreferences();
  const styles = useMemo(() => createStyles(activeColors), [activeColors]);

  const [codigoVehiculo, setCodigoVehiculo] = useState('BUS-101');
  const [idVinculacion, setIdVinculacion] = useState(null);
  const [vinculoActual, setVinculoActual] = useState(null);
  const [idParadero, setIdParadero] = useState('1');
  const [tracking, setTracking] = useState(null);
  const [unlinking, setUnlinking] = useState(false);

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

  const clearActiveLink = useCallback(() => {
    setIdVinculacion(null);
    setVinculoActual(null);
    setTracking(null);
  }, []);

  const fetchStopStatus = useCallback(
    async (linkId = idVinculacion) => {
      if (!linkId) return;
      try {
        const response = await api.get(`/passenger/stop-status/${linkId}`);
        if (response.data?.success) {
          const data = response.data.data;
          const tripStatus = String(
            data?.estado_viaje ?? data?.viaje?.estado ?? ''
          ).toLowerCase();

          if (tripStatus === 'finalizado' || data?.vinculacion_activa === false) {
            clearActiveLink();
            Alert.alert(
              'Viaje finalizado',
              'El viaje ha finalizado y tu vinculación se cerró automáticamente.'
            );
            return;
          }

          if (data?.codigo_vehiculo) {
            setVinculoActual((prev) => ({
              ...(prev || {}),
              id_vinculacion: linkId,
              codigo_vehiculo: data.codigo_vehiculo,
            }));
          }

          setTracking(data);
        }
      } catch (error) {
        // Mantiene el último estado conocido si hay corte temporal
      }
    },
    [idVinculacion, clearActiveLink]
  );

  // Recupera vinculación activa si ya existía en el servidor
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const idUsuario = await getCurrentUserId();
        const res = await api.get('/passenger/active-link', {
          params: { id_usuario: idUsuario },
        });
        const active = res.data?.data;
        if (mounted && active?.id_vinculacion) {
          setIdVinculacion(active.id_vinculacion);
          setVinculoActual({
            id_vinculacion: active.id_vinculacion,
            codigo_vehiculo: active.codigo_vehiculo,
            id_viaje: active.id_viaje,
          });
          if (active.codigo_vehiculo) {
            setCodigoVehiculo(active.codigo_vehiculo);
          }
          await fetchStopStatus(active.id_vinculacion);
        }
      } catch (_e) {
        // Sin vinculación activa previa
      }
    })();
    return () => {
      mounted = false;
    };
  }, [fetchStopStatus]);

  useEffect(() => {
    if (!idVinculacion) return;
    fetchStopStatus(idVinculacion);

    const interval = setInterval(() => {
      fetchStopStatus(idVinculacion);
    }, 3500);

    return () => clearInterval(interval);
  }, [idVinculacion, fetchStopStatus]);

  const handleLink = async () => {
    const codigoLimpio = codigoVehiculo.trim().toUpperCase();
    if (!codigoLimpio) {
      Alert.alert('Atención', 'Ingresa un código de vehículo válido.');
      return;
    }

    if (idVinculacion) {
      const busActualLabel =
        vinculoActual?.codigo_vehiculo || 'el vehículo actual';
      Alert.alert(
        'Vinculación activa',
        `Ya estás vinculado a ${busActualLabel}. Usa "Desvincularse del Viaje" para elegir otro vehículo.`
      );
      return;
    }

    try {
      const idUsuario = await getCurrentUserId();
      const response = await api.post('/passenger/link', {
        codigo_vehiculo: codigoLimpio,
        id_usuario: idUsuario,
        metodo_vinculacion: 'QR',
      });

      if (response.data?.success) {
        const linkData = response.data.data || {};
        const newLinkId = linkData.id_vinculacion;
        setIdVinculacion(newLinkId);
        setVinculoActual({
          id_vinculacion: newLinkId,
          codigo_vehiculo: linkData.codigo_vehiculo || codigoLimpio,
          id_viaje: linkData.id_viaje ?? null,
        });
        setTracking(null);
        await fetchStopStatus(newLinkId);
        Alert.alert(
          'Vinculación exitosa',
          `Te vinculaste a ${linkData.codigo_vehiculo || codigoLimpio}.`
        );
      }
    } catch (error) {
      Alert.alert(
        'Error',
        error.response?.data?.error ||
          error.response?.data?.message ||
          'No se pudo vincular al vehículo.'
      );
    }
  };

  const handleUnlink = async () => {
    if (!idVinculacion) return;
    try {
      setUnlinking(true);
      try {
        await api.post(`/passenger/unlink/${idVinculacion}`);
      } catch (_e) {
        try {
          await api.delete(`/passenger/link/${idVinculacion}`);
        } catch (__e) {
          // Libera el estado local si el endpoint no responde
        }
      }
      clearActiveLink();
      Alert.alert('Desvinculado', 'Finalizaste tu vinculación al viaje.');
    } finally {
      setUnlinking(false);
    }
  };

  const handleRequestStop = async () => {
    if (!idVinculacion) {
      Alert.alert('Atención', 'Primero debes vincularte a un vehículo.');
      return;
    }

    const paraderoNum = Number(idParadero);
    if (!Number.isInteger(paraderoNum) || paraderoNum <= 0) {
      Alert.alert('Atención', 'Ingresa un ID de paradero válido.');
      return;
    }

    try {
      const response = await api.post('/passenger/request-stop', {
        id_vinculacion: idVinculacion,
        id_paradero: paraderoNum,
      });
      if (response.data?.success) {
        await fetchStopStatus(idVinculacion);
        Alert.alert(
          'Solicitud enviada',
          'Tu solicitud de parada fue enviada al conductor.'
        );
      }
    } catch (error) {
      Alert.alert(
        'Error',
        error.response?.data?.error ||
          error.response?.data?.message ||
          'No se pudo solicitar la parada.'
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
      <Text style={styles.title}>{t('passengerModule')}</Text>

      <View style={styles.card}>
        <Text style={styles.label}>1. Código del Vehículo:</Text>
        <TextInput
          style={styles.input}
          value={codigoVehiculo}
          onChangeText={setCodigoVehiculo}
          editable={!idVinculacion}
          autoCapitalize="characters"
          placeholderTextColor="#888"
        />

        {!idVinculacion ? (
          <TouchableOpacity style={styles.button} onPress={handleLink}>
            <Text style={styles.buttonText}>Vincularse al Bus</Text>
          </TouchableOpacity>
        ) : (
          <>
            <Text style={styles.infoText}>
              Vinculado actualmente a:{' '}
              <Text style={styles.boldText}>
                {vinculoActual?.codigo_vehiculo || codigoVehiculo}
              </Text>{' '}
              (Vínculo #{idVinculacion})
            </Text>
            <TouchableOpacity
              style={[styles.button, styles.unlinkButton]}
              onPress={handleUnlink}
              disabled={unlinking}
            >
              <Text style={styles.unlinkButtonText}>
                {unlinking ? 'Desvinculando...' : 'Desvincularse del Viaje'}
              </Text>
            </TouchableOpacity>
          </>
        )}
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

const createStyles = (palette) =>
  StyleSheet.create({
    container: {
      flexGrow: 1,
      padding: 20,
      justifyContent: 'center',
      backgroundColor: palette.background,
    },
    title: {
      fontSize: 24,
      fontWeight: 'bold',
      marginBottom: 24,
      textAlign: 'center',
      color: palette.text,
    },
    card: {
      backgroundColor: palette.surface,
      padding: 20,
      borderRadius: 12,
      marginBottom: 16,
      borderColor: palette.border,
      borderWidth: 1,
      elevation: 2,
    },
    activeCard: {
      borderColor: palette.primary,
      borderWidth: 2,
    },
    label: {
      fontSize: 15,
      marginBottom: 8,
      color: palette.text,
      fontWeight: '600',
    },
    input: {
      borderWidth: 1,
      borderColor: palette.border,
      padding: 12,
      borderRadius: 8,
      marginBottom: 14,
      backgroundColor: palette.background,
      color: palette.text,
    },
    button: {
      backgroundColor: palette.primary,
      padding: 14,
      borderRadius: 8,
      alignItems: 'center',
    },
    buttonText: {
      color: palette.text,
      fontSize: 16,
      fontWeight: 'bold',
    },
    unlinkButton: {
      backgroundColor: '#D90429',
      marginTop: 6,
    },
    unlinkButtonText: {
      color: '#FFFFFF',
      fontSize: 15,
      fontWeight: 'bold',
    },
    stopButton: {
      backgroundColor: palette.accentStop || palette.primary,
    },
    stopButtonText: {
      color: palette.background,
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
      backgroundColor: palette.primary,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 6,
    },
    refreshBtnText: {
      color: palette.text,
      fontSize: 12,
      fontWeight: 'bold',
    },
    infoText: {
      fontSize: 14,
      color: palette.text,
      marginBottom: 6,
    },
    boldText: {
      fontWeight: 'bold',
    },
    reasonText: {
      fontSize: 13,
      color: palette.text,
      fontWeight: '600',
      marginTop: 4,
      marginBottom: 6,
    },
    hintText: {
      fontSize: 12,
      color: palette.text,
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