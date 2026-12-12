
import React, {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';

import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';

import api from '../services/api';
import { COLORS } from '../theme/colors';

const VEHICLE_STATES = [
  { key: 'operativo', label: 'Operativo' },
  {
    key: 'operativo_con_observaciones',
    label: 'Operativo c/ obs.',
  },
  {
    key: 'fuera_de_servicio',
    label: 'Fuera de servicio',
  },
];

// Coordenadas simuladas usadas durante las pruebas de VoyBus
const TEST_LOCATION = {
  latitud: -23.6515,
  longitud: -70.398,
};

// Obtiene el mensaje que devuelve el backend
function getErrorMessage(error, fallback) {
  return (
    error?.response?.data?.error ||
    error?.response?.data?.message ||
    error?.message ||
    fallback
  );
}

function formatDateTime(value) {
  if (!value) return 'Sin registro';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  return date.toLocaleString('es-CL', {
    dateStyle: 'short',
    timeStyle: 'short',
  });
}

function ActionButton({
  title,
  onPress,
  disabled = false,
  secondary = false,
  danger = false,
}) {
  return (
    <TouchableOpacity
      style={[
        styles.button,
        secondary && styles.secondaryBtn,
        danger && styles.endTripBtn,
        disabled && styles.buttonDisabled,
      ]}
      disabled={disabled}
      onPress={onPress}
    >
      <Text style={styles.buttonText}>
        {title}
      </Text>
    </TouchableOpacity>
  );
}

export default function DriverScreen() {
  const [driverId, setDriverId] = useState(null);

  const [shifts, setShifts] = useState([]);
  const [selectedShiftId, setSelectedShiftId] = useState(null);
  const [selectedTripId, setSelectedTripId] = useState(null);

  const [alerts, setAlerts] = useState([]);
  const [driverNotifications, setDriverNotifications] = useState([]);

  const [vehicleStatus, setVehicleStatus] = useState('operativo');
  const [observation, setObservation] = useState('');
  const [justification, setJustification] = useState('');

  const [incidentType, setIncidentType] = useState('vehiculo');
  const [incidentDesc, setIncidentDesc] = useState('');

  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);

  const [notificationError, setNotificationError] = useState('');
  const [shiftError, setShiftError] = useState('');

  // Recupera el usuario autenticado, sin utilizar un ID fijo
  const resolveDriverId = async () => {
    const stored = await AsyncStorage.getItem('voybus_user');

    if (!stored) {
      throw new Error(
        'No se encontró la sesión del conductor.'
      );
    }

    const user = JSON.parse(stored);
    const id = Number(user.id_usuario ?? user.id);

    if (!Number.isInteger(id) || id <= 0) {
      throw new Error(
        'La sesión no contiene un ID de conductor válido.'
      );
    }

    setDriverId(id);

    return id;
  };

  // Recupera los turnos con sus viajes asociados
  const fetchShifts = async (id) => {
    if (!id) return [];

    const response = await api.get('/shifts', {
      params: { id_conductor: id },
    });

    const list = response.data?.data ?? [];

    if (!Array.isArray(list)) {
      throw new Error(
        'El servidor devolvió una lista de turnos inválida.'
      );
    }

    setShifts(list);
    setShiftError('');

    return list;
  };

  // Consulta las notificaciones del conductor
  const fetchDriverNotifications = async (id) => {
    if (!id) return;

    try {
      const response = await api.get('/notifications/driver', {
        params: { id_conductor: id },
      });

      setDriverNotifications(
        response.data?.data ?? []
      );

      setNotificationError('');
    } catch (error) {
      const message = getErrorMessage(
        error,
        'No se pudieron consultar las notificaciones.'
      );

      // Muestra el error real sin interrumpir el turno
      setNotificationError(message);
      console.log(
        'Notificaciones conductor:',
        message
      );
    }
  };

  // Recarga la información cuando se abre el módulo
  useFocusEffect(
    useCallback(() => {
      let active = true;

      const load = async () => {
        try {
          setLoading(true);

          const id = await resolveDriverId();

          await fetchShifts(id);
          await fetchDriverNotifications(id);
        } catch (error) {
          if (active) {
            setShiftError(
              getErrorMessage(
                error,
                'No se pudieron cargar los turnos.'
              )
            );
          }
        } finally {
          if (active) {
            setLoading(false);
          }
        }
      };

      load();

      return () => {
        active = false;
      };
    }, [])
  );

  // Mantiene la consulta periódica de notificaciones
  useEffect(() => {
    if (!driverId) return;

    const interval = setInterval(() => {
      fetchDriverNotifications(driverId);
    }, 7000);

    return () => clearInterval(interval);
  }, [driverId]);

  // Selecciona el turno activo o el más reciente
  useEffect(() => {
    if (shifts.length === 0) {
      setSelectedShiftId(null);
      return;
    }

    const selectedExists = shifts.some(
      (shift) =>
        Number(shift.id_turno) ===
        Number(selectedShiftId)
    );

    if (selectedExists) return;

    const current =
      shifts.find(
        (shift) => shift.estado_turno === 'en_curso'
      ) ?? shifts[0];

    setSelectedShiftId(current.id_turno);
  }, [shifts, selectedShiftId]);

  const activeShift = useMemo(() => {
    return (
      shifts.find(
        (shift) =>
          Number(shift.id_turno) ===
          Number(selectedShiftId)
      ) ?? null
    );
  }, [shifts, selectedShiftId]);

  // Ordena los viajes del turno seleccionado
  const shiftTrips = useMemo(() => {
    return [...(activeShift?.viajes ?? [])].sort(
      (a, b) =>
        Number(a.orden ?? 0) -
        Number(b.orden ?? 0)
    );
  }, [activeShift]);

  // Al cambiar de turno, selecciona un viaje asociado
  useEffect(() => {
    if (shiftTrips.length === 0) {
      setSelectedTripId(null);
      return;
    }

    const selectedExists = shiftTrips.some(
      (trip) =>
        Number(trip.id_viaje) ===
        Number(selectedTripId)
    );

    if (selectedExists) return;

    const current =
      shiftTrips.find(
        (trip) => trip.estado === 'en_curso'
      ) ??
      shiftTrips.find(
        (trip) => trip.estado === 'planificado'
      ) ??
      shiftTrips[0];

    setSelectedTripId(current.id_viaje);
  }, [shiftTrips, selectedTripId]);

  const selectedTrip = useMemo(() => {
    return (
      shiftTrips.find(
        (trip) =>
          Number(trip.id_viaje) ===
          Number(selectedTripId)
      ) ?? null
    );
  }, [shiftTrips, selectedTripId]);

  const tripStarted =
    selectedTrip?.estado === 'en_curso';

  // Consulta las solicitudes de parada del viaje seleccionado
  const fetchAlerts = async (tripId) => {
    if (!tripId) {
      setAlerts([]);
      return;
    }

    try {
      const response = await api.get(
        `/trips/${tripId}/alerts`
      );

      setAlerts(response.data?.data ?? []);
    } catch (error) {
      console.log(
        'Error al consultar alertas:',
        getErrorMessage(error, 'Error de alertas')
      );
    }
  };

  useEffect(() => {
    setAlerts([]);

    if (!tripStarted || !selectedTripId) return;

    fetchAlerts(selectedTripId);

    const interval = setInterval(() => {
      fetchAlerts(selectedTripId);
    }, 5000);

    return () => clearInterval(interval);
  }, [tripStarted, selectedTripId]);

  // Actualiza turnos y notificaciones sin cambiar la selección
  const refreshData = async () => {
    if (!driverId) return;

    try {
      await fetchShifts(driverId);
      await fetchDriverNotifications(driverId);
    } catch (error) {
      Alert.alert(
        'Error al actualizar',
        getErrorMessage(
          error,
          'No se pudieron actualizar los datos.'
        )
      );
    }
  };

  // Marca como leída una notificación
  const handleMarkRead = async (item) => {
    try {
      if (!item.leida) {
        await api.patch(
          `/notifications/${item.id_notificacion}/read`
        );

        await fetchDriverNotifications(driverId);
      }

      Alert.alert(
        item.titulo ?? 'Notificación',
        item.descripcion ?? ''
      );
    } catch (error) {
      Alert.alert(
        item.titulo ?? 'Notificación',
        getErrorMessage(
          error,
          item.descripcion ?? 'No se pudo abrir.'
        )
      );
    }
  };

  // Inicia el turno asignado al conductor
  const handleStartShift = async () => {
    if (!activeShift) {
      Alert.alert(
        'Sin turno',
        'Selecciona un turno antes de iniciar.'
      );
      return;
    }

    if (activeShift.estado_turno === 'en_curso') {
      Alert.alert(
        'Turno en curso',
        'Este turno ya está iniciado.'
      );
      return;
    }

    try {
      setProcessing(true);

      const response = await api.post('/shifts/start', {
        id_turno: activeShift.id_turno,
        estado_vehiculo: vehicleStatus,
        observacion: observation,
        justificacion: justification,
      });

      setObservation('');
      setJustification('');

      await refreshData();

      Alert.alert(
        'Turno iniciado',
        `Cumplimiento: ${
          response.data?.data?.cumplimiento ??
          'registrado'
        }`
      );
    } catch (error) {
      Alert.alert(
        'No se pudo iniciar turno',
        getErrorMessage(
          error,
          'Error al iniciar turno.'
        )
      );
    } finally {
      setProcessing(false);
    }
  };

  // Finaliza un turno sin viajes pendientes en curso
  const handleEndShift = async () => {
    if (!activeShift) return;

    if (activeShift.estado_turno !== 'en_curso') {
      Alert.alert(
        'Turno no iniciado',
        'El turno debe estar en curso para finalizarlo.'
      );
      return;
    }

    if (
      shiftTrips.some(
        (trip) => trip.estado === 'en_curso'
      )
    ) {
      Alert.alert(
        'Viaje activo',
        'Finaliza primero el viaje en curso.'
      );
      return;
    }

    try {
      setProcessing(true);

      const response = await api.post('/shifts/end', {
        id_turno: activeShift.id_turno,
        estado_vehiculo: vehicleStatus,
        observacion: observation,
        justificacion: justification,
      });

      setObservation('');
      setJustification('');

      await refreshData();

      Alert.alert(
        'Turno finalizado',
        `Cumplimiento: ${
          response.data?.data?.cumplimientoFin ??
          'registrado'
        }`
      );
    } catch (error) {
      Alert.alert(
        'No se pudo finalizar turno',
        getErrorMessage(
          error,
          'Error al cerrar turno.'
        )
      );
    } finally {
      setProcessing(false);
    }
  };

  // Inicia únicamente el viaje seleccionado
  const handleStartTrip = async () => {
    if (!activeShift || !selectedTrip) {
      Alert.alert(
        'Sin viaje',
        'Selecciona un viaje asignado.'
      );
      return;
    }

    if (activeShift.estado_turno !== 'en_curso') {
      Alert.alert(
        'Turno no iniciado',
        'Debes iniciar el turno antes del viaje.'
      );
      return;
    }

    if (selectedTrip.estado !== 'planificado') {
      Alert.alert(
        'Viaje no disponible',
        `El viaje está en estado ${selectedTrip.estado}.`
      );
      return;
    }

    // Evita iniciar dos viajes del mismo turno al mismo tiempo
    if (
      shiftTrips.some(
        (trip) =>
          trip.estado === 'en_curso' &&
          Number(trip.id_viaje) !==
            Number(selectedTrip.id_viaje)
      )
    ) {
      Alert.alert(
        'Viaje en curso',
        'Debes finalizar el viaje activo antes de iniciar otro.'
      );
      return;
    }

    try {
      setProcessing(true);

      await api.post('/trips/start', {
        id_viaje: selectedTrip.id_viaje,
      });

      // Actualiza el estado local antes de transmitir GPS
      await fetchShifts(driverId);

      try {
        await api.post('/trips/location', {
          id_viaje: selectedTrip.id_viaje,
          ...TEST_LOCATION,
        });

        Alert.alert(
          'Viaje iniciado',
          `El viaje #${selectedTrip.id_viaje} está en curso. Se envió una ubicación GPS simulada.`
        );
      } catch (gpsError) {
        Alert.alert(
          'Viaje iniciado',
          `El viaje #${selectedTrip.id_viaje} comenzó, pero falló el GPS: ${getErrorMessage(
            gpsError,
            'No se pudo transmitir.'
          )}`
        );
      }

      await fetchAlerts(selectedTrip.id_viaje);
      await fetchDriverNotifications(driverId);
    } catch (error) {
      Alert.alert(
        'No se pudo iniciar viaje',
        getErrorMessage(
          error,
          'Error al iniciar viaje.'
        )
      );
    } finally {
      setProcessing(false);
    }
  };

  // Envía ubicación GPS al viaje correcto
  const handleTransmitGPS = async () => {
    if (!selectedTrip || !tripStarted) {
      Alert.alert(
        'Viaje no iniciado',
        'Inicia un viaje antes de transmitir GPS.'
      );
      return;
    }

    try {
      setProcessing(true);

      await api.post('/trips/location', {
        id_viaje: selectedTrip.id_viaje,
        ...TEST_LOCATION,
      });

      Alert.alert(
        'GPS transmitido',
        `Ubicación simulada enviada al viaje #${selectedTrip.id_viaje}.`
      );
    } catch (error) {
      Alert.alert(
        'Error GPS',
        getErrorMessage(
          error,
          'No se pudo transmitir la ubicación.'
        )
      );
    } finally {
      setProcessing(false);
    }
  };

  // Finaliza solo el viaje seleccionado
  const handleEndTrip = async () => {
    if (!selectedTrip || !tripStarted) {
      Alert.alert(
        'Viaje no iniciado',
        'Selecciona un viaje en curso.'
      );
      return;
    }

    try {
      setProcessing(true);

      await api.post('/trips/end', {
        id_viaje: selectedTrip.id_viaje,
      });

      setAlerts([]);
      await refreshData();

      Alert.alert(
        'Viaje finalizado',
        `El viaje #${selectedTrip.id_viaje} terminó. El turno continúa disponible.`
      );
    } catch (error) {
      Alert.alert(
        'No se pudo finalizar viaje',
        getErrorMessage(
          error,
          'Error al finalizar viaje.'
        )
      );
    } finally {
      setProcessing(false);
    }
  };

  // Registra una incidencia del turno o viaje seleccionado
  const handleReportIncident = async () => {
    if (!activeShift) {
      Alert.alert(
        'Sin turno',
        'Selecciona primero un turno.'
      );
      return;
    }

    if (!incidentDesc.trim()) {
      Alert.alert(
        'Descripción requerida',
        'Describe la incidencia antes de guardarla.'
      );
      return;
    }

    try {
      setProcessing(true);

      await api.post('/shifts/incidents', {
        id_turno: activeShift.id_turno,
        id_viaje: tripStarted
          ? selectedTrip.id_viaje
          : null,
        id_vehiculo: activeShift.id_vehiculo,
        id_conductor: driverId,
        tipo: incidentType,
        estado_vehiculo: vehicleStatus,
        descripcion: incidentDesc.trim(),
      });

      setIncidentDesc('');

      await refreshData();

      Alert.alert(
        'Incidencia registrada',
        'La incidencia quedó guardada para revisión del administrador.'
      );
    } catch (error) {
      Alert.alert(
        'Error al registrar incidencia',
        getErrorMessage(
          error,
          'No se pudo registrar la incidencia.'
        )
      );
    } finally {
      setProcessing(false);
    }
  };

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.title}>
        VoyBus - Módulo Conductor
      </Text>

      {/* NTF-02: Notificaciones del conductor */}
      <View style={styles.card}>
        <View style={styles.notifHeader}>
          <Text style={styles.label}>
            Notificaciones del Conductor:
          </Text>

          <TouchableOpacity
            style={styles.refreshChip}
            onPress={() =>
              fetchDriverNotifications(driverId)
            }
          >
            <Text style={styles.refreshChipText}>
              Actualizar
            </Text>
          </TouchableOpacity>
        </View>

        {notificationError ? (
          <Text style={styles.errorText}>
            Error de notificaciones: {notificationError}
          </Text>
        ) : null}

        {driverNotifications.length === 0 ? (
          <Text style={styles.emptyText}>
            Sin notificaciones por ahora.
          </Text>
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
                <Text style={styles.notifTitle}>
                  {item.titulo}
                </Text>

                {!item.leida ? (
                  <Text style={styles.newBadge}>
                    Nuevo
                  </Text>
                ) : null}
              </View>

              <Text style={styles.notifDesc}>
                {item.descripcion}
              </Text>

              <Text style={styles.notifDate}>
                {formatDateTime(item.fecha_hora)}
              </Text>
            </TouchableOpacity>
          ))
        )}
      </View>

      {/* VEH-03: Selección de turno */}
      <View style={styles.card}>
        <Text style={styles.label}>
          Turnos asignados
        </Text>

        {loading ? (
          <ActivityIndicator
            size="small"
            color={COLORS.primary}
          />
        ) : null}

        {shiftError ? (
          <Text style={styles.errorText}>
            {shiftError}
          </Text>
        ) : null}

        {shifts.length === 0 ? (
          <Text style={styles.emptyText}>
            No tienes turnos asignados.
          </Text>
        ) : (
          shifts.map((shift) => {
            const selected =
              Number(selectedShiftId) ===
              Number(shift.id_turno);

            return (
              <TouchableOpacity
                key={String(shift.id_turno)}
                style={[
                  styles.selectionCard,
                  selected && styles.selectionActive,
                ]}
                onPress={() => {
                  setSelectedShiftId(shift.id_turno);
                  setSelectedTripId(null);
                }}
              >
                <Text style={styles.infoText}>
                  Turno #{shift.id_turno}
                  {' · '}
                  {shift.estado_turno}
                </Text>

                <Text style={styles.infoText}>
                  Fecha: {shift.fecha_turno}
                </Text>

                <Text style={styles.infoText}>
                  {shift.hora_inicio_plan}
                  {' - '}
                  {shift.hora_fin_plan}
                </Text>

                {selected ? (
                  <Text style={styles.selectedLabel}>
                    Seleccionado
                  </Text>
                ) : null}
              </TouchableOpacity>
            );
          })
        )}

        <ActionButton
          title="Actualizar mis turnos"
          secondary
          onPress={refreshData}
          disabled={processing}
        />
      </View>

      {/* VEH-03: Inicio, término y cumplimiento */}
      <View style={styles.card}>
        <Text style={styles.label}>
          Turno seleccionado y cumplimiento
        </Text>

        {activeShift ? (
          <View style={styles.shiftBox}>
            <Text style={styles.infoText}>
              Turno #{activeShift.id_turno}
              {' · '}
              Estado: {activeShift.estado_turno}
            </Text>

            <Text style={styles.infoText}>
              Fecha: {activeShift.fecha_turno}
            </Text>

            <Text style={styles.infoText}>
              Horario planificado:{' '}
              {activeShift.hora_inicio_plan}
              {' - '}
              {activeShift.hora_fin_plan}
              {' '}
              (tol. {activeShift.tolerancia_minutos ?? 5} min)
            </Text>

            <Text style={styles.infoText}>
              Vehículo:{' '}
              {activeShift.vehiculo?.identificador ??
                `#${activeShift.id_vehiculo}`}
            </Text>

            <Text style={styles.infoText}>
              Estado del vehículo:{' '}
              {activeShift.vehiculo?.estado_operativo ??
                'No informado'}
            </Text>

            <Text style={styles.infoText}>
              Inicio real:{' '}
              {formatDateTime(
                activeShift.hora_inicio_real
              )}
            </Text>
          </View>
        ) : (
          <Text style={styles.emptyText}>
            Selecciona un turno.
          </Text>
        )}

        <Text style={styles.subLabel}>
          Estado del vehículo:
        </Text>

        <View style={styles.rowWrap}>
          {VEHICLE_STATES.map((state) => {
            const selected =
              vehicleStatus === state.key;

            return (
              <TouchableOpacity
                key={state.key}
                style={[
                  styles.chip,
                  selected && styles.chipActive,
                ]}
                onPress={() =>
                  setVehicleStatus(state.key)
                }
              >
                <Text style={styles.chipText}>
                  {state.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <TextInput
          style={styles.input}
          placeholder="Observación del vehículo"
          placeholderTextColor="#888"
          value={observation}
          onChangeText={setObservation}
        />

        <TextInput
          style={styles.input}
          placeholder="Justificación por atraso o adelanto"
          placeholderTextColor="#888"
          value={justification}
          onChangeText={setJustification}
        />

        <View style={styles.rowGap}>
          <View style={styles.halfBtn}>
            <ActionButton
              title="Iniciar turno"
              onPress={handleStartShift}
              disabled={
                processing ||
                !activeShift ||
                activeShift.estado_turno !== 'programado'
              }
            />
          </View>

          <View style={styles.halfBtn}>
            <ActionButton
              title="Finalizar turno"
              secondary
              onPress={handleEndShift}
              disabled={
                processing ||
                !activeShift ||
                activeShift.estado_turno !== 'en_curso'
              }
            />
          </View>
        </View>
      </View>

      {/* VEH-01: Viajes del turno seleccionado */}
      <View style={styles.card}>
        <Text style={styles.label}>
          Control de viaje
        </Text>

        <Text style={styles.subLabel}>
          Selecciona el viaje que vas a realizar:
        </Text>

        {shiftTrips.length === 0 ? (
          <Text style={styles.emptyText}>
            El turno no tiene viajes asociados.
          </Text>
        ) : (
          shiftTrips.map((trip) => {
            const selected =
              Number(selectedTripId) ===
              Number(trip.id_viaje);

            return (
              <TouchableOpacity
                key={String(trip.id_viaje)}
                style={[
                  styles.selectionCard,
                  selected && styles.selectionActive,
                ]}
                onPress={() =>
                  setSelectedTripId(trip.id_viaje)
                }
              >
                <Text style={styles.infoText}>
                  Viaje #{trip.id_viaje}
                  {' · '}
                  Orden {trip.orden ?? '-'}
                </Text>

                <Text style={styles.infoText}>
                  Recorrido #{trip.id_recorrido}
                  {' · '}
                  {trip.recorrido?.sentido ?? ''}
                </Text>

                <Text style={styles.infoText}>
                  Estado: {trip.estado}
                </Text>

                {selected ? (
                  <Text style={styles.selectedLabel}>
                    Viaje seleccionado
                  </Text>
                ) : null}
              </TouchableOpacity>
            );
          })
        )}

        {selectedTrip ? (
          <View style={styles.shiftBox}>
            <Text style={styles.infoText}>
              Viaje seleccionado: #{selectedTrip.id_viaje}
            </Text>

            <Text style={styles.infoText}>
              Estado: {selectedTrip.estado}
            </Text>

            <Text style={styles.infoText}>
              Inicio real:{' '}
              {formatDateTime(
                selectedTrip.hora_inicio_real
              )}
            </Text>
          </View>
        ) : null}

        <ActionButton
          title="Iniciar viaje"
          onPress={handleStartTrip}
          disabled={
            processing ||
            !selectedTrip ||
            selectedTrip.estado !== 'planificado' ||
            activeShift?.estado_turno !== 'en_curso'
          }
        />

        <ActionButton
          title="Transmitir GPS de prueba"
          secondary
          onPress={handleTransmitGPS}
          disabled={processing || !tripStarted}
        />

        {tripStarted ? (
          <ActionButton
            title="Finalizar viaje"
            danger
            onPress={handleEndTrip}
            disabled={processing}
          />
        ) : null}

        <Text style={styles.helperText}>
          Durante las pruebas, la ubicación GPS enviada
          es simulada y corresponde a Antofagasta.
        </Text>
      </View>

      {/* VEH-02: Alertas del viaje seleccionado */}
      <View style={styles.card}>
        <Text style={styles.label}>
          Alertas de parada de pasajeros
        </Text>

        <Text style={styles.subLabel}>
          Viaje #{selectedTrip?.id_viaje ?? '-'}
        </Text>

        {alerts.length === 0 ? (
          <Text style={styles.emptyText}>
            No hay paradas solicitadas todavía.
          </Text>
        ) : (
          alerts.map((item, index) => (
            <View
              key={String(
                item.id_paradero ?? index
              )}
              style={styles.alertItem}
            >
              <Text style={styles.alertText}>
                Paradero ID: {item.id_paradero}
              </Text>

              <Text style={styles.alertBadge}>
                Solicitudes: {item.total_solicitudes}
              </Text>
            </View>
          ))
        )}
      </View>

      {/* VEH-03: Registro de incidencias */}
      <View style={styles.card}>
        <Text style={styles.label}>
          Registrar incidencia
        </Text>

        <View style={styles.rowWrap}>
          {['vehiculo', 'recorrido'].map((type) => {
            const selected =
              incidentType === type;

            return (
              <TouchableOpacity
                key={type}
                style={[
                  styles.chip,
                  selected && styles.chipActive,
                ]}
                onPress={() =>
                  setIncidentType(type)
                }
              >
                <Text style={styles.chipText}>
                  {type === 'vehiculo'
                    ? 'Vehículo'
                    : 'Recorrido'}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <TextInput
          style={[
            styles.input,
            styles.multilineInput,
          ]}
          multiline
          placeholder="Describe la incidencia ocurrida..."
          placeholderTextColor="#888"
          value={incidentDesc}
          onChangeText={setIncidentDesc}
        />

        <ActionButton
          title="Guardar incidencia"
          onPress={handleReportIncident}
          disabled={processing || !activeShift}
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    padding: 20,
    paddingBottom: 45,
    backgroundColor: COLORS.background,
  },
  title: {
    fontSize: 23,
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
  label: {
    fontSize: 15,
    marginBottom: 10,
    color: COLORS.text,
    fontWeight: 'bold',
  },
  subLabel: {
    fontSize: 13,
    marginTop: 8,
    marginBottom: 8,
    color: COLORS.text,
    fontWeight: '600',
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
    paddingVertical: 6,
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
  emptyText: {
    color: COLORS.text,
    opacity: 0.7,
    fontStyle: 'italic',
    textAlign: 'center',
    marginVertical: 10,
  },
  errorText: {
    color: '#C62828',
    fontSize: 12,
    marginVertical: 8,
  },
  selectionCard: {
    backgroundColor: COLORS.background,
    padding: 12,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 8,
  },
  selectionActive: {
    borderWidth: 2,
    borderColor: COLORS.primary,
  },
  selectedLabel: {
    color: COLORS.primary,
    fontWeight: 'bold',
    fontSize: 12,
    marginTop: 5,
  },
  shiftBox: {
    backgroundColor: COLORS.background,
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 10,
  },
  infoText: {
    fontSize: 13,
    color: COLORS.text,
    marginBottom: 5,
  },
  rowWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  chip: {
    paddingVertical: 8,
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
    fontWeight: 'bold',
  },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 11,
    borderRadius: 8,
    marginBottom: 10,
    backgroundColor: COLORS.background,
    color: COLORS.text,
    fontSize: 13,
  },
  multilineInput: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
  rowGap: {
    flexDirection: 'row',
    gap: 10,
  },
  halfBtn: {
    flex: 1,
  },
  button: {
    backgroundColor: COLORS.primary,
    padding: 13,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 8,
  },
  secondaryBtn: {
    backgroundColor: '#5C677D',
  },
  endTripBtn: {
    backgroundColor: '#D90429',
  },
  buttonDisabled: {
    opacity: 0.45,
  },
  buttonText: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  helperText: {
    color: COLORS.text,
    opacity: 0.75,
    fontSize: 12,
    marginTop: 12,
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
    fontSize: 12,
  },
  alertBadge: {
    color: '#D90429',
    fontWeight: 'bold',
    fontSize: 12,
  },
});
