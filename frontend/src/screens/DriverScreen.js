import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  TextInput,
  Alert,
  ScrollView,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import api from '../services/api';
import { COLORS } from '../theme/colors';

const VEHICLE_STATES = [
  { key: 'operativo', label: 'Operativo' },
  { key: 'operativo_con_observaciones', label: 'Operativo c/ obs.' },
  { key: 'fuera_de_servicio', label: 'Fuera de servicio' },
];

export default function DriverScreen() {
  const [driverId, setDriverId] = useState(1);
  const [tripStarted, setTripStarted] = useState(false);
  const [alerts, setAlerts] = useState([]);
  const [shifts, setShifts] = useState([]);
  const [selectedShiftId, setSelectedShiftId] = useState(null);
  const [vehicleStatus, setVehicleStatus] = useState('operativo');
  const [observation, setObservation] = useState('');
  const [justification, setJustification] = useState('');
  const [incidentType, setIncidentType] = useState('vehiculo');
  const [incidentDesc, setIncidentDesc] = useState('');
  const [driverNotifications, setDriverNotifications] = useState([]);

  const resolveDriverId = async () => {
    try {
      const stored = await AsyncStorage.getItem('voybus_user');
      if (stored) {
        const parsed = JSON.parse(stored);
        const resolved = parsed.id_usuario || parsed.id || 1;
        setDriverId(resolved);
        return resolved;
      }
    } catch (e) {
      // Usa 1 por defecto
    }
    return 1;
  };

  const fetchShifts = async (idCond = driverId) => {
    try {
      const response = await api.get('/shifts', { params: { id_conductor: idCond } });
      if (response.data?.success) {
        const list = response.data.data || [];
        setShifts(list);
        if (list.length > 0 && !selectedShiftId) {
          setSelectedShiftId(list[0].id_turno);
        }
      }
    } catch (error) {
      console.log('Error al cargar turnos', error);
    }
  };

  // NTF-02: Obtener notificaciones del conductor
  const fetchDriverNotifications = async (idCond = driverId) => {
    try {
      const response = await api.get('/notifications/driver', {
        params: { id_conductor: idCond },
      });
      if (response.data?.success) {
        setDriverNotifications(response.data.data || []);
      }
    } catch (error) {
      console.log('Error al cargar notificaciones del conductor', error);
    }
  };

  const handleMarkRead = async (item) => {
    try {
      if (!item.leida) {
        await api.patch(`/notifications/${item.id_notificacion}/read`);
        await fetchDriverNotifications(driverId);
      }
      Alert.alert(item.titulo, `${item.descripcion}`);
    } catch (e) {
      Alert.alert(item.titulo, item.descripcion);
    }
  };

  // VEH-01: Iniciar viaje y simular envío de GPS
  const handleStartTrip = async () => {
    try {
      await api.post('/trips/start', { id_viaje: 1 });
      await api.post('/trips/location', {
        id_viaje: 1,
        latitud: -23.6515,
        longitud: -70.3980,
      });
      setTripStarted(true);
      await fetchDriverNotifications(driverId);
      Alert.alert('Éxito', 'Viaje iniciado y ubicación GPS transmitida.');
      fetchAlerts();
    } catch (error) {
      Alert.alert('Error', error.response?.data?.error || 'No se pudo iniciar el viaje');
    }
  };

  // VEH-01: Finalizar viaje (no cierra el turno)
  const handleEndTrip = async () => {
    try {
      await api.post('/trips/end', { id_viaje: 1 });
      setTripStarted(false);
      await fetchShifts(driverId);
      Alert.alert('Viaje finalizado', 'El viaje terminó; tu turno sigue disponible.');
    } catch (error) {
      Alert.alert('Error', error.response?.data?.error || 'No se pudo finalizar el viaje');
    }
  };

  // VEH-02: Obtener alertas pendientes de los pasajeros
  const fetchAlerts = async () => {
    try {
      const response = await api.get('/trips/1/alerts');
      if (response.data.success) {
        setAlerts(response.data.data);
      }
    } catch (error) {
      console.log('Error al obtener alertas', error);
    }
  };

  useEffect(() => {
    let interval;
    (async () => {
      const idCond = await resolveDriverId();
      await fetchShifts(idCond);
      await fetchDriverNotifications(idCond);
      interval = setInterval(() => {
        fetchDriverNotifications(idCond);
      }, 7000);
    })();

    return () => {
      if (interval) clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    if (tripStarted) {
      fetchAlerts();
      const interval = setInterval(fetchAlerts, 5000);
      return () => clearInterval(interval);
    }
  }, [tripStarted]);

  const activeShift =
    shifts.find((s) => s.id_turno === selectedShiftId) || shifts[0] || null;

  const handleStartShift = async () => {
    if (!activeShift) return;
    try {
      const res = await api.post('/shifts/start', {
        id_turno: activeShift.id_turno,
        estado_vehiculo: vehicleStatus,
        observacion,
        justificacion: justification,
      });
      setObservation('');
      setJustification('');
      await fetchShifts(driverId);
      await fetchDriverNotifications(driverId);
      Alert.alert('Turno iniciado', `Cumplimiento: ${res.data?.data?.cumplimiento || 'registrado'}`);
    } catch (error) {
      Alert.alert('No se pudo iniciar turno', error.response?.data?.error || 'Error al iniciar turno');
    }
  };

  const handleEndShift = async () => {
    if (!activeShift) return;
    try {
      const res = await api.post('/shifts/end', {
        id_turno: activeShift.id_turno,
        estado_vehiculo: vehicleStatus,
        observacion,
        justificacion: justification,
      });
      setObservation('');
      setJustification('');
      await fetchShifts(driverId);
      await fetchDriverNotifications(driverId);
      Alert.alert('Turno finalizado', `Estado cierre: ${res.data?.data?.cumplimientoFin || 'registrado'}`);
    } catch (error) {
      Alert.alert('No se pudo finalizar turno', error.response?.data?.error || 'Error al cerrar turno');
    }
  };

  const handleReportIncident = async () => {
    if (!activeShift) return;
    try {
      await api.post('/shifts/incidents', {
        id_turno: activeShift.id_turno,
        id_viaje: tripStarted ? 1 : null,
        id_vehiculo: activeShift.id_vehiculo,
        id_conductor: driverId,
        tipo: incidentType,
        estado_vehiculo: vehicleStatus,
        descripcion: incidentDesc,
      });
      setIncidentDesc('');
      await fetchShifts(driverId);
      await fetchDriverNotifications(driverId);
      Alert.alert('Incidencia registrada', 'Quedó guardada para revisión del administrador.');
    } catch (error) {
      Alert.alert('Error', error.response?.data?.error || 'No se pudo registrar la incidencia');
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

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>VoyBus - Módulo Conductor</Text>

      {/* NTF-02: Notificaciones del conductor */}
      <View style={styles.card}>
        <View style={styles.notifHeader}>
          <Text style={styles.label}>Notificaciones del Conductor:</Text>
          <TouchableOpacity
            style={styles.refreshChip}
            onPress={() => fetchDriverNotifications(driverId)}
          >
            <Text style={styles.refreshChipText}>Actualizar</Text>
          </TouchableOpacity>
        </View>

        {driverNotifications.length === 0 ? (
          <Text style={styles.emptyText}>Sin notificaciones por ahora.</Text>
        ) : (
          driverNotifications.map((item) => (
            <TouchableOpacity
              key={String(item.id_notificacion)}
              style={[
                styles.notifItem,
                !item.leida && styles.notifItemUnread,
              ]}
              onPress={() => handleMarkRead(item)}
            >
              <View style={styles.notifTopRow}>
                <Text style={styles.notifTitle}>{item.titulo}</Text>
                {!item.leida && (
                  <Text style={styles.newBadge}>Nuevo</Text>
                )}
              </View>
              <Text style={styles.notifDesc}>{item.descripcion}</Text>
              <Text style={styles.notifDate}>{formatDateTime(item.fecha_hora)}</Text>
            </TouchableOpacity>
          ))
        )}
      </View>

      {/* VEH-03: Turnos y estado del vehículo */}
      <View style={styles.card}>
        <Text style={styles.label}>Turno asignado y cumplimiento:</Text>
        {activeShift ? (
          <View style={styles.shiftBox}>
            <Text style={styles.infoText}>
              Turno #{activeShift.id_turno} · Estado: {activeShift.estado_turno}
            </Text>
            <Text style={styles.infoText}>
              Horario planificado: {activeShift.hora_inicio_plan} - {activeShift.hora_fin_plan} (tol. {activeShift.tolerancia_minutos ?? 5} min)
            </Text>
            <Text style={styles.infoText}>
              Vehículo: {activeShift.vehiculo?.identificador || `#${activeShift.id_vehiculo}`} · Estado actual: {activeShift.vehiculo?.estado_operativo || 'operativo'}
            </Text>
            {activeShift.recorrido ? (
              <Text style={styles.infoText}>
                Recorrido: {activeShift.recorrido.nombre || `#${activeShift.id_recorrido}`}
              </Text>
            ) : null}
          </View>
        ) : (
          <Text style={styles.emptyText}>Cargando asignación de turno...</Text>
        )}

        <Text style={styles.subLabel}>Estado del vehículo:</Text>
        <View style={styles.rowWrap}>
          {VEHICLE_STATES.map((st) => {
            const active = vehicleStatus === st.key;
            return (
              <TouchableOpacity
                key={st.key}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => setVehicleStatus(st.key)}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {st.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <TextInput
          style={styles.input}
          placeholder="Observación del vehículo (obligatoria si no está operativo)"
          placeholderTextColor="#888"
          value={observation}
          onChangeText={setObservation}
        />

        <TextInput
          style={styles.input}
          placeholder="Justificación (si hay atraso, adelanto o término anticipado)"
          placeholderTextColor="#888"
          value={justification}
          onChangeText={setJustification}
        />

        <View style={styles.rowGap}>
          <TouchableOpacity style={[styles.button, styles.halfBtn]} onPress={handleStartShift}>
            <Text style={styles.buttonText}>Iniciar Turno</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.button, styles.halfBtn, styles.secondaryBtn]} onPress={handleEndShift}>
            <Text style={styles.buttonText}>Finalizar Turno</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* VEH-03: Registro de incidencias */}
      <View style={styles.card}>
        <Text style={styles.label}>Registrar incidencia (vehículo o recorrido):</Text>
        <View style={styles.rowWrap}>
          {['vehiculo', 'recorrido'].map((tp) => {
            const active = incidentType === tp;
            return (
              <TouchableOpacity
                key={tp}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => setIncidentType(tp)}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {tp === 'vehiculo' ? 'Vehículo' : 'Recorrido'}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <TextInput
          style={styles.input}
          placeholder="Describe la incidencia ocurrida..."
          placeholderTextColor="#888"
          value={incidentDesc}
          onChangeText={setIncidentDesc}
        />

        <TouchableOpacity style={styles.button} onPress={handleReportIncident}>
          <Text style={styles.buttonText}>Guardar Incidencia</Text>
        </TouchableOpacity>
      </View>

      {/* VEH-01: Control de Viaje */}
      <View style={styles.card}>
        <Text style={styles.label}>Control de Viaje:</Text>
        <TouchableOpacity
          style={[styles.button, tripStarted ? styles.activeButton : null]}
          onPress={handleStartTrip}
        >
          <Text style={styles.buttonText}>
            {tripStarted ? 'Viaje en Curso (GPS Activo)' : 'Iniciar Viaje y Transmitir GPS'}
          </Text>
        </TouchableOpacity>

        {tripStarted && (
          <TouchableOpacity
            style={[styles.button, styles.endTripBtn]}
            onPress={handleEndTrip}
          >
            <Text style={styles.buttonText}>Finalizar Viaje</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* VEH-02: Alertas de Parada */}
      <View style={styles.card}>
        <Text style={styles.label}>Alertas de Parada de Pasajeros:</Text>
        {alerts.length === 0 ? (
          <Text style={styles.emptyText}>No hay paradas solicitadas todavía.</Text>
        ) : (
          alerts.map((item, index) => (
            <View key={index} style={styles.alertItem}>
              <Text style={styles.alertText}>Paradero ID: {item.id_paradero}</Text>
              <Text style={styles.alertBadge}>Solicitudes: {item.total_solicitudes}</Text>
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    padding: 20,
    backgroundColor: COLORS.background,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    marginBottom: 20,
    textAlign: 'center',
    color: COLORS.text,
  },
  card: {
    backgroundColor: COLORS.surface,
    padding: 18,
    borderRadius: 12,
    marginBottom: 16,
    borderColor: COLORS.border,
    borderWidth: 1,
    elevation: 2,
  },
  notifHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  refreshChip: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  refreshChipText: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: 'bold',
  },
  notifItem: {
    backgroundColor: COLORS.background,
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 8,
  },
  notifItemUnread: {
    borderColor: COLORS.primary,
    borderWidth: 2,
  },
  notifTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  notifTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: COLORS.text,
    flex: 1,
    marginRight: 8,
  },
  newBadge: {
    fontSize: 11,
    fontWeight: 'bold',
    color: COLORS.text,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
  },
  notifDesc: {
    fontSize: 13,
    color: COLORS.text,
    marginBottom: 4,
  },
  notifDate: {
    fontSize: 11,
    color: COLORS.text,
    opacity: 0.75,
  },
  label: {
    fontSize: 15,
    marginBottom: 10,
    color: COLORS.text,
    fontWeight: '600',
  },
  subLabel: {
    fontSize: 13,
    marginTop: 8,
    marginBottom: 8,
    color: COLORS.text,
    fontWeight: '600',
  },
  shiftBox: {
    backgroundColor: COLORS.background,
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 8,
  },
  infoText: {
    fontSize: 13,
    color: COLORS.text,
    marginBottom: 4,
  },
  rowWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  chip: {
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.background,
  },
  chipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  chipText: {
    fontSize: 12,
    color: COLORS.text,
    fontWeight: '600',
  },
  chipTextActive: {
    color: COLORS.text,
    fontWeight: 'bold',
  },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 10,
    borderRadius: 8,
    marginBottom: 10,
    backgroundColor: COLORS.background,
    color: COLORS.text,
    fontSize: 13,
  },
  rowGap: {
    flexDirection: 'row',
    gap: 10,
  },
  halfBtn: {
    flex: 1,
  },
  secondaryBtn: {
    backgroundColor: '#5C677D',
  },
  endTripBtn: {
    marginTop: 10,
    backgroundColor: '#D90429',
  },
  button: {
    backgroundColor: COLORS.primary,
    padding: 13,
    borderRadius: 8,
    alignItems: 'center',
  },
  activeButton: {
    backgroundColor: '#4BB543',
  },
  buttonText: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: 'bold',
  },
  emptyText: {
    color: '#666',
    fontStyle: 'italic',
    textAlign: 'center',
    marginVertical: 10,
  },
  alertItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: COLORS.background,
    padding: 12,
    borderRadius: 8,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  alertText: {
    color: COLORS.text,
    fontWeight: 'bold',
  },
  alertBadge: {
    color: '#D90429',
    fontWeight: 'bold',
  },
});