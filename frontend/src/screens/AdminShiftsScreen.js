
import React, { useCallback, useState } from 'react';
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
import { useFocusEffect } from '@react-navigation/native';
import api from '../services/api';

const COLORS = {
  background: '#F5F8FB',
  primary: '#0077B6',
  dark: '#023E8A',
  white: '#FFFFFF',
  text: '#263238',
  muted: '#64748B',
  border: '#DCE5ED',
  danger: '#C62828',
  success: '#16803C',
};

const emptyTrip = () => ({
  id_recorrido: '',
  hora_inicio_plan: '09:00',
  hora_fin_plan: '10:00',
});

const emptyForm = () => ({
  id_conductor: '',
  id_vehiculo: '',
  fecha_turno: '2027-01-18',
  hora_inicio_plan: '09:00',
  hora_fin_plan: '12:00',
  tolerancia_minutos: '5',
  viajes: [emptyTrip()],
});

function Button({
  title,
  onPress,
  secondary = false,
  danger = false,
  disabled = false,
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      style={[
        styles.button,
        secondary && styles.secondaryButton,
        danger && styles.dangerButton,
        disabled && styles.disabled,
      ]}
    >
      <Text
        style={[
          styles.buttonText,
          secondary && styles.secondaryButtonText,
        ]}
      >
        {title}
      </Text>
    </TouchableOpacity>
  );
}

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType = 'default',
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        style={styles.input}
        value={String(value ?? '')}
        onChangeText={onChangeText}
        placeholder={placeholder}
        keyboardType={keyboardType}
        autoCapitalize="none"
        placeholderTextColor="#94A3B8"
      />
    </View>
  );
}

function Selector({ label, items, value, onChange, renderLabel }) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>

      {items.length === 0 ? (
        <Text style={styles.muted}>
          No existen opciones disponibles.
        </Text>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.options}
        >
          {items.map((item) => {
            const selected =
              String(value) === String(item.id);

            return (
              <TouchableOpacity
                key={String(item.id)}
                onPress={() => onChange(String(item.id))}
                style={[
                  styles.option,
                  selected && styles.optionSelected,
                ]}
              >
                <Text
                  style={[
                    styles.optionText,
                    selected && styles.optionTextSelected,
                  ]}
                >
                  {renderLabel(item)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}

function formatError(error) {
  return (
    error.response?.data?.message ||
    error.message ||
    'Ocurrió un error al realizar la operación.'
  );
}

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

function validTime(value) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export default function AdminShiftsScreen() {
  const [shifts, setShifts] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [routes, setRoutes] = useState([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm());

  // Obtiene turnos y catálogos administrativos
  const loadData = async () => {
    try {
      setLoading(true);
      setError('');

      const [
        shiftsResponse,
        driversResponse,
        vehiclesResponse,
        routesResponse,
      ] = await Promise.all([
        api.get('/admin/fleet/shifts'),
        api.get('/admin/fleet/drivers'),
        api.get('/admin/fleet/vehicles'),
        api.get('/admin/network/routes'),
      ]);

      setShifts(shiftsResponse.data?.data ?? []);
      setDrivers(driversResponse.data?.data ?? []);
      setVehicles(vehiclesResponse.data?.data ?? []);
      setRoutes(routesResponse.data?.data ?? []);
    } catch (err) {
      setError(formatError(err));
    } finally {
      setLoading(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [])
  );

  // Actualiza los campos generales del formulario
  const changeField = (field, value) => {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  };

  // Actualiza un viaje sin modificar los demás
  const changeTrip = (index, field, value) => {
    setForm((current) => ({
      ...current,
      viajes: current.viajes.map((trip, position) =>
        position === index
          ? { ...trip, [field]: value }
          : trip
      ),
    }));
  };

  const addTrip = () => {
    setForm((current) => ({
      ...current,
      viajes: [...current.viajes, emptyTrip()],
    }));
  };

  const removeTrip = (index) => {
    setForm((current) => ({
      ...current,
      viajes: current.viajes.filter(
        (_, position) => position !== index
      ),
    }));
  };

  // Prepara un turno nuevo con los valores iniciales
  const newShift = () => {
    setEditingId(null);
    setForm(emptyForm());
    setShowForm(true);
  };

  // Carga los datos existentes para reprogramar
  const editShift = (shift) => {
    if (shift.estado_turno !== 'programado') {
      Alert.alert(
        'Turno no editable',
        'Solo se pueden modificar turnos programados.'
      );
      return;
    }

    const plannedTrips = (shift.viajes ?? [])
      .filter(
        (trip) =>
          trip.hora_inicio_plan &&
          trip.hora_fin_plan &&
          trip.estado === 'planificado'
      )
      .sort(
        (a, b) =>
          Number(a.orden ?? 0) -
          Number(b.orden ?? 0)
      );

    // No edita turnos con viajes externos a ADM-03
    if (
      plannedTrips.length === 0 ||
      plannedTrips.length !==
        (shift.viajes ?? []).length
    ) {
      Alert.alert(
        'Turno no editable',
        'Este turno contiene viajes anteriores o iniciados.'
      );
      return;
    }

    setEditingId(shift.id_turno);

    setForm({
      id_conductor: String(shift.id_conductor),
      id_vehiculo: String(shift.id_vehiculo),
      fecha_turno: shift.fecha_turno,
      hora_inicio_plan: shift.hora_inicio_plan,
      hora_fin_plan: shift.hora_fin_plan,
      tolerancia_minutos: String(
        shift.tolerancia_minutos ?? 5
      ),
      viajes: plannedTrips.map((trip) => ({
        id_recorrido: String(trip.id_recorrido),
        hora_inicio_plan: trip.hora_inicio_plan,
        hora_fin_plan: trip.hora_fin_plan,
      })),
    });

    setShowForm(true);
  };

  // Verifica el formulario antes de enviar al backend
  const validate = () => {
    if (!form.id_conductor || !form.id_vehiculo) {
      return 'Debes seleccionar conductor y vehículo.';
    }

    if (!validDate(form.fecha_turno)) {
      return 'La fecha debe tener formato YYYY-MM-DD.';
    }

    if (
      !validTime(form.hora_inicio_plan) ||
      !validTime(form.hora_fin_plan)
    ) {
      return 'Los horarios deben tener formato HH:MM.';
    }

    if (
      form.hora_inicio_plan >= form.hora_fin_plan
    ) {
      return 'El término del turno debe ser posterior al inicio.';
    }

    const tolerance = Number(
      form.tolerancia_minutos
    );

    if (
      !Number.isInteger(tolerance) ||
      tolerance < 0 ||
      tolerance > 120
    ) {
      return 'La tolerancia debe estar entre 0 y 120 minutos.';
    }

    if (form.viajes.length === 0) {
      return 'Debes programar al menos un viaje.';
    }

    for (
      let index = 0;
      index < form.viajes.length;
      index++
    ) {
      const trip = form.viajes[index];

      if (!trip.id_recorrido) {
        return `Selecciona el recorrido del viaje ${index + 1}.`;
      }

      if (
        !validTime(trip.hora_inicio_plan) ||
        !validTime(trip.hora_fin_plan)
      ) {
        return `Horario inválido en el viaje ${index + 1}.`;
      }

      if (
        trip.hora_inicio_plan >=
        trip.hora_fin_plan
      ) {
        return `El viaje ${index + 1} tiene horarios incorrectos.`;
      }

      if (
        trip.hora_inicio_plan <
          form.hora_inicio_plan ||
        trip.hora_fin_plan >
          form.hora_fin_plan
      ) {
        return `El viaje ${index + 1} está fuera del turno.`;
      }

      if (index > 0) {
        const previous = form.viajes[index - 1];

        if (
          trip.hora_inicio_plan <
          previous.hora_fin_plan
        ) {
          return 'Los viajes se superponen o están desordenados.';
        }
      }
    }

    return null;
  };

  // Guarda un turno nuevo o actualiza uno programado
  const saveShift = async () => {
    const validation = validate();

    if (validation) {
      Alert.alert('Revisa los datos', validation);
      return;
    }

    const payload = {
      id_conductor: Number(form.id_conductor),
      id_vehiculo: Number(form.id_vehiculo),
      fecha_turno: form.fecha_turno,
      hora_inicio_plan: form.hora_inicio_plan,
      hora_fin_plan: form.hora_fin_plan,
      tolerancia_minutos: Number(
        form.tolerancia_minutos
      ),
      viajes: form.viajes.map((trip) => ({
        id_recorrido: Number(trip.id_recorrido),
        hora_inicio_plan: trip.hora_inicio_plan,
        hora_fin_plan: trip.hora_fin_plan,
      })),
    };

    try {
      setSaving(true);

      if (editingId !== null) {
        await api.put(
          `/admin/fleet/shifts/${editingId}`,
          payload
        );
      } else {
        await api.post(
          '/admin/fleet/shifts',
          payload
        );
      }

      setShowForm(false);
      setEditingId(null);

      await loadData();

      Alert.alert(
        'Correcto',
        editingId !== null
          ? 'Turno actualizado correctamente.'
          : 'Turno creado correctamente.'
      );
    } catch (err) {
      Alert.alert('No se pudo guardar', formatError(err));
    } finally {
      setSaving(false);
    }
  };

  const availableDrivers = drivers
    .filter((driver) => driver.estado === 'activo')
    .map((driver) => ({
      id: driver.id_usuario,
      name: driver.nombre,
    }));

  const availableVehicles = vehicles
    .filter((vehicle) =>
      [
        'operativo',
        'operativo_con_observaciones',
      ].includes(vehicle.estado_operativo)
    )
    .map((vehicle) => ({
      id: vehicle.id_vehiculo,
      name:
        `${vehicle.identificador} · ` +
        `${vehicle.patente}`,
    }));

  const availableRoutes = routes
    .filter((route) => Boolean(route.activo))
    .map((route) => ({
      id: route.id_recorrido,
      name:
        `Recorrido ${route.id_recorrido} · ` +
        `${route.linea?.codigo ?? `Línea ${route.id_linea}`} · ` +
        `${route.sentido}`,
    }));

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.title}>
          Administración de turnos
        </Text>

        <Text style={styles.subtitle}>
          ADM-03 · Planificación de conductores,
          vehículos y viajes
        </Text>

        {!showForm ? (
          <>
            <Button
              title="+ Crear turno"
              onPress={newShift}
            />

            <Button
              title="Actualizar listado"
              secondary
              onPress={loadData}
            />

            {loading ? (
              <ActivityIndicator
                size="large"
                color={COLORS.primary}
                style={styles.loading}
              />
            ) : null}

            {error ? (
              <Text style={styles.error}>{error}</Text>
            ) : null}

            {!loading && shifts.length === 0 ? (
              <Text style={styles.muted}>
                No hay turnos registrados.
              </Text>
            ) : null}

            {shifts.map((shift) => (
              <View
                key={String(shift.id_turno)}
                style={styles.card}
              >
                <Text style={styles.cardTitle}>
                  Turno #{shift.id_turno}
                </Text>

                <Text style={styles.detail}>
                  Fecha: {shift.fecha_turno}
                </Text>

                <Text style={styles.detail}>
                  Horario: {shift.hora_inicio_plan}
                  {' - '}
                  {shift.hora_fin_plan}
                </Text>

                <Text style={styles.detail}>
                  Conductor:{' '}
                  {shift.conductor?.nombre ??
                    `#${shift.id_conductor}`}
                </Text>

                <Text style={styles.detail}>
                  Vehículo:{' '}
                  {shift.vehiculo?.identificador ??
                    `#${shift.id_vehiculo}`}
                </Text>

                <Text style={styles.detail}>
                  Estado: {shift.estado_turno}
                </Text>

                <Text style={styles.detail}>
                  Tolerancia:{' '}
                  {shift.tolerancia_minutos} minutos
                </Text>

                <Text style={styles.sectionLabel}>
                  Viajes
                </Text>

                {(shift.viajes ?? []).map(
                  (trip, index) => (
                    <Text
                      key={String(trip.id_viaje)}
                      style={styles.tripSummary}
                    >
                      {index + 1}.{' '}
                      {trip.recorrido?.linea?.codigo ??
                        'Línea'}{' '}
                      · {trip.recorrido?.sentido ?? ''}
                      {' · '}
                      {trip.hora_inicio_plan ?? 'Sin plan'}
                      {' - '}
                      {trip.hora_fin_plan ?? 'Sin plan'}
                      {' · '}
                      {trip.estado}
                    </Text>
                  )
                )}

                {shift.estado_turno ===
                'programado' ? (
                  <Button
                    title="Editar turno"
                    secondary
                    onPress={() => editShift(shift)}
                  />
                ) : null}
              </View>
            ))}
          </>
        ) : (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>
              {editingId !== null
                ? `Editar turno #${editingId}`
                : 'Nuevo turno'}
            </Text>

            <Selector
              label="Conductor habilitado"
              items={availableDrivers}
              value={form.id_conductor}
              onChange={(value) =>
                changeField('id_conductor', value)
              }
              renderLabel={(item) => item.name}
            />

            <Selector
              label="Vehículo operativo"
              items={availableVehicles}
              value={form.id_vehiculo}
              onChange={(value) =>
                changeField('id_vehiculo', value)
              }
              renderLabel={(item) => item.name}
            />

            <Field
              label="Fecha del turno (YYYY-MM-DD)"
              value={form.fecha_turno}
              onChangeText={(value) =>
                changeField('fecha_turno', value)
              }
              placeholder="2027-01-18"
            />

            <Field
              label="Inicio del turno (HH:MM)"
              value={form.hora_inicio_plan}
              onChangeText={(value) =>
                changeField('hora_inicio_plan', value)
              }
              placeholder="09:00"
            />

            <Field
              label="Fin del turno (HH:MM)"
              value={form.hora_fin_plan}
              onChangeText={(value) =>
                changeField('hora_fin_plan', value)
              }
              placeholder="12:00"
            />

            <Field
              label="Tolerancia en minutos"
              value={form.tolerancia_minutos}
              keyboardType="number-pad"
              onChangeText={(value) =>
                changeField(
                  'tolerancia_minutos',
                  value
                )
              }
              placeholder="5"
            />

            <Text style={styles.sectionLabel}>
              Viajes del turno
            </Text>

            <Text style={styles.muted}>
              Agrega los viajes en orden cronológico.
              Todos deben estar dentro del horario
              del turno.
            </Text>

            {form.viajes.map((trip, index) => (
              <View
                key={`trip-${index}`}
                style={styles.tripCard}
              >
                <Text style={styles.cardTitle}>
                  Viaje {index + 1}
                </Text>

                <Selector
                  label="Recorrido"
                  items={availableRoutes}
                  value={trip.id_recorrido}
                  onChange={(value) =>
                    changeTrip(
                      index,
                      'id_recorrido',
                      value
                    )
                  }
                  renderLabel={(item) => item.name}
                />

                <Field
                  label="Inicio previsto (HH:MM)"
                  value={trip.hora_inicio_plan}
                  onChangeText={(value) =>
                    changeTrip(
                      index,
                      'hora_inicio_plan',
                      value
                    )
                  }
                  placeholder="09:15"
                />

                <Field
                  label="Fin previsto (HH:MM)"
                  value={trip.hora_fin_plan}
                  onChangeText={(value) =>
                    changeTrip(
                      index,
                      'hora_fin_plan',
                      value
                    )
                  }
                  placeholder="10:00"
                />

                {form.viajes.length > 1 ? (
                  <Button
                    title="Quitar viaje"
                    danger
                    onPress={() => removeTrip(index)}
                  />
                ) : null}
              </View>
            ))}

            <Button
              title="+ Agregar viaje"
              secondary
              onPress={addTrip}
            />

            <Button
              title={
                saving
                  ? 'Guardando...'
                  : editingId !== null
                    ? 'Guardar cambios'
                    : 'Crear turno'
              }
              onPress={saveShift}
              disabled={saving}
            />

            <Button
              title="Cancelar"
              secondary
              onPress={() => setShowForm(false)}
              disabled={saving}
            />
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: {
    padding: 16,
    paddingBottom: 50,
  },
  title: {
    fontSize: 23,
    fontWeight: 'bold',
    color: COLORS.dark,
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 13,
    color: COLORS.muted,
    marginBottom: 16,
  },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 12,
    padding: 15,
    marginTop: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: 'bold',
    color: COLORS.dark,
    marginBottom: 10,
  },
  detail: {
    color: COLORS.text,
    fontSize: 14,
    marginBottom: 5,
  },
  muted: {
    color: COLORS.muted,
    fontSize: 13,
    marginVertical: 8,
  },
  error: {
    color: COLORS.danger,
    marginVertical: 12,
  },
  sectionLabel: {
    fontSize: 15,
    fontWeight: 'bold',
    color: COLORS.dark,
    marginTop: 16,
    marginBottom: 8,
  },
  tripSummary: {
    fontSize: 13,
    color: COLORS.text,
    marginBottom: 6,
  },
  tripCard: {
    backgroundColor: COLORS.background,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 12,
    marginVertical: 10,
  },
  field: {
    marginBottom: 14,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.text,
    marginBottom: 7,
  },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    backgroundColor: COLORS.white,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 15,
    color: COLORS.text,
  },
  options: {
    flexGrow: 0,
  },
  option: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginRight: 8,
  },
  optionSelected: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primary,
  },
  optionText: {
    fontSize: 12,
    color: COLORS.text,
  },
  optionTextSelected: {
    color: COLORS.white,
    fontWeight: 'bold',
  },
  button: {
    backgroundColor: COLORS.primary,
    paddingVertical: 12,
    paddingHorizontal: 15,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 10,
  },
  secondaryButton: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.primary,
  },
  dangerButton: {
    backgroundColor: COLORS.danger,
  },
  disabled: {
    opacity: 0.55,
  },
  buttonText: {
    color: COLORS.white,
    fontWeight: 'bold',
  },
  secondaryButtonText: {
    color: COLORS.primary,
  },
  loading: {
    marginVertical: 25,
  },
});
