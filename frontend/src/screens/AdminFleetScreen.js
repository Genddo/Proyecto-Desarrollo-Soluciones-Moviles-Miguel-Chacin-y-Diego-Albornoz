import React, { useEffect, useState } from 'react';

import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import api from '../services/api';
import { COLORS } from '../theme/colors';

const EMPTY_DRIVER = {
  nombre: '',
  correo: '',
  telefono: '',
  password: '',
  estado: 'activo',
};

const EMPTY_VEHICLE = {
  identificador: '',
  patente: '',
  capacidad: '',
  estado_operativo: 'operativo',
};

const VEHICLE_STATES = [
  'operativo',
  'operativo_con_observaciones',
  'mantenimiento',
  'fuera_de_servicio',
];

const DRIVER_STATES = ['activo', 'inactivo'];

export default function AdminFleetScreen() {
  const [section, setSection] = useState('drivers');
  const [drivers, setDrivers] = useState([]);
  const [vehicles, setVehicles] = useState([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [modalVisible, setModalVisible] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);

  const [driverForm, setDriverForm] = useState(EMPTY_DRIVER);
  const [vehicleForm, setVehicleForm] = useState(EMPTY_VEHICLE);

  // Consulta los registros de la pestaña seleccionada
  useEffect(() => {
    loadData();
  }, [section]);

  const loadData = async () => {
    try {
      setLoading(true);
      setError('');

      const endpoint =
        section === 'drivers'
          ? '/admin/fleet/drivers'
          : '/admin/fleet/vehicles';

      const response = await api.get(endpoint);
      const records = response.data?.data ?? [];

      if (section === 'drivers') {
        setDrivers(records);
      } else {
        setVehicles(records);
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
          'No se pudo cargar la información.'
      );
    } finally {
      setLoading(false);
    }
  };

  const updateDriverForm = (field, value) => {
    setDriverForm((current) => ({
      ...current,
      [field]: value,
    }));
  };

  const updateVehicleForm = (field, value) => {
    setVehicleForm((current) => ({
      ...current,
      [field]: value,
    }));
  };

  // Prepara un formulario nuevo
  const openCreate = () => {
    setEditing(null);
    setDriverForm({ ...EMPTY_DRIVER });
    setVehicleForm({ ...EMPTY_VEHICLE });
    setModalVisible(true);
  };

  // Carga los datos del registro que se va a editar
  const openEditDriver = (driver) => {
    setEditing(driver);
    setDriverForm({
      nombre: driver.nombre ?? '',
      correo: driver.correo ?? '',
      telefono: driver.telefono ?? '',
      password: '',
      estado: driver.estado ?? 'activo',
    });
    setModalVisible(true);
  };

  const openEditVehicle = (vehicle) => {
    setEditing(vehicle);
    setVehicleForm({
      identificador: vehicle.identificador ?? '',
      patente: vehicle.patente ?? '',
      capacidad: String(vehicle.capacidad ?? ''),
      estado_operativo:
        vehicle.estado_operativo === 'fuera_servicio'
          ? 'fuera_de_servicio'
          : vehicle.estado_operativo ?? 'operativo',
    });
    setModalVisible(true);
  };

  const closeModal = () => {
    if (saving) return;

    setModalVisible(false);
    setEditing(null);
  };

  // Valida los datos antes de enviar un conductor
  const saveDriver = async () => {
    const nombre = driverForm.nombre.trim();
    const correo = driverForm.correo.trim().toLowerCase();
    const telefono = driverForm.telefono.trim();

    if (!nombre || !correo || !telefono) {
      Alert.alert(
        'Datos requeridos',
        'Completa nombre, correo y teléfono.'
      );
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) {
      Alert.alert(
        'Correo inválido',
        'Ingresa un correo electrónico válido.'
      );
      return;
    }

    if (!editing) {
      const passwordRegex =
        /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,15}$/;

      if (!passwordRegex.test(driverForm.password)) {
        Alert.alert(
          'Contraseña inválida',
          'Utiliza entre 8 y 15 caracteres, con mayúscula, minúscula, número y símbolo.'
        );
        return;
      }
    }

    try {
      setSaving(true);

      if (editing) {
        // Edita los datos sin cambiar el rol ni la contraseña
        await api.put(
          `/admin/fleet/drivers/${editing.id_usuario}`,
          {
            nombre,
            correo,
            telefono,
            estado: driverForm.estado,
          }
        );
      } else {
        // El backend establece el rol conductor
        await api.post('/admin/fleet/drivers', {
          nombre,
          correo,
          telefono,
          password: driverForm.password,
        });
      }

      setModalVisible(false);
      setEditing(null);
      await loadData();

      Alert.alert(
        'Operación correcta',
        editing
          ? 'Conductor actualizado correctamente.'
          : 'Conductor creado correctamente.'
      );
    } catch (err) {
      Alert.alert(
        'No se pudo guardar',
        err.response?.data?.message ||
          'Ocurrió un problema al guardar el conductor.'
      );
    } finally {
      setSaving(false);
    }
  };

  // Valida los datos antes de enviar un vehículo
  const saveVehicle = async () => {
    const identificador =
      vehicleForm.identificador.trim().toUpperCase();

    const patente =
      vehicleForm.patente.trim().toUpperCase();

    const capacidadTexto = vehicleForm.capacidad.trim();
    const capacidad = Number(capacidadTexto);

    if (!identificador || !patente) {
      Alert.alert(
        'Datos requeridos',
        'Completa identificador y patente.'
      );
      return;
    }

    if (
      !capacidadTexto ||
      !Number.isInteger(capacidad) ||
      capacidad <= 0
    ) {
      Alert.alert(
        'Capacidad inválida',
        'Ingresa un número entero mayor que cero.'
      );
      return;
    }

    const payload = {
      identificador,
      patente,
      capacidad,
      estado_operativo: vehicleForm.estado_operativo,
    };

    try {
      setSaving(true);

      if (editing) {
        await api.put(
          `/admin/fleet/vehicles/${editing.id_vehiculo}`,
          payload
        );
      } else {
        await api.post('/admin/fleet/vehicles', payload);
      }

      setModalVisible(false);
      setEditing(null);
      await loadData();

      Alert.alert(
        'Operación correcta',
        editing
          ? 'Vehículo actualizado correctamente.'
          : 'Vehículo creado correctamente.'
      );
    } catch (err) {
      Alert.alert(
        'No se pudo guardar',
        err.response?.data?.message ||
          'Ocurrió un problema al guardar el vehículo.'
      );
    } finally {
      setSaving(false);
    }
  };

  // Muestra los conductores con acceso a su edición
  const renderDrivers = () => {
    if (drivers.length === 0) {
      return (
        <Text style={styles.empty}>
          No hay conductores registrados.
        </Text>
      );
    }

    return drivers.map((driver) => (
      <View key={driver.id_usuario} style={styles.card}>
        <Text style={styles.code}>
          Conductor #{driver.id_usuario}
        </Text>
        <Text style={styles.name}>{driver.nombre}</Text>
        <Text style={styles.detail}>Correo: {driver.correo}</Text>
        <Text style={styles.detail}>
          Teléfono: {driver.telefono || 'Sin teléfono'}
        </Text>
        <Text style={styles.detail}>
          Estado: {driver.estado}
        </Text>

        <TouchableOpacity
          style={styles.editButton}
          onPress={() => openEditDriver(driver)}
        >
          <Text style={styles.buttonText}>
            Editar conductor
          </Text>
        </TouchableOpacity>
      </View>
    ));
  };

  // Muestra los vehículos registrados
  const renderVehicles = () => {
    if (vehicles.length === 0) {
      return (
        <Text style={styles.empty}>
          No hay vehículos registrados.
        </Text>
      );
    }

    return vehicles.map((vehicle) => (
      <View key={vehicle.id_vehiculo} style={styles.card}>
        <Text style={styles.code}>
          Vehículo #{vehicle.id_vehiculo}
        </Text>
        <Text style={styles.name}>
          {vehicle.identificador}
        </Text>
        <Text style={styles.detail}>
          Patente: {vehicle.patente}
        </Text>
        <Text style={styles.detail}>
          Capacidad: {vehicle.capacidad} pasajeros
        </Text>
        <Text style={styles.detail}>
          Estado: {vehicle.estado_operativo}
        </Text>

        <TouchableOpacity
          style={styles.editButton}
          onPress={() => openEditVehicle(vehicle)}
        >
          <Text style={styles.buttonText}>
            Editar vehículo
          </Text>
        </TouchableOpacity>
      </View>
    ));
  };

  const renderInput = (
    label,
    value,
    onChange,
    placeholder,
    extraProps = {}
  ) => (
    <View>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        style={styles.input}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor="#6B7280"
        {...extraProps}
      />
    </View>
  );

  const renderOption = (label, selected, onPress) => (
    <TouchableOpacity
      key={label}
      style={[
        styles.option,
        selected && styles.optionSelected,
      ]}
      onPress={onPress}
    >
      <Text style={styles.optionText}>
        {selected ? '◉ ' : '○ '}
        {label.replaceAll('_', ' ')}
      </Text>
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      <Text style={styles.title}>
        Administración de flota
      </Text>

      <Text style={styles.subtitle}>
        Gestiona conductores y vehículos de VoyBus.
      </Text>

      <View style={styles.tabs}>
        {[
          { id: 'drivers', label: 'Conductores' },
          { id: 'vehicles', label: 'Vehículos' },
        ].map((tab) => (
          <TouchableOpacity
            key={tab.id}
            style={[
              styles.tab,
              section === tab.id && styles.activeTab,
            ]}
            onPress={() => setSection(tab.id)}
          >
            <Text style={styles.tabText}>{tab.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <TouchableOpacity
        style={styles.createButton}
        onPress={openCreate}
      >
        <Text style={styles.buttonText}>
          {section === 'drivers'
            ? '+ Nuevo conductor'
            : '+ Nuevo vehículo'}
        </Text>
      </TouchableOpacity>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator
            size="large"
            color={COLORS.text}
          />
          <Text style={styles.detail}>
            Cargando información...
          </Text>
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Text style={styles.error}>{error}</Text>
          <TouchableOpacity
            style={styles.editButton}
            onPress={loadData}
          >
            <Text style={styles.buttonText}>Reintentar</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.list}
          keyboardShouldPersistTaps="handled"
        >
          {section === 'drivers'
            ? renderDrivers()
            : renderVehicles()}
        </ScrollView>
      )}

      {/* Formulario de creación y edición */}
      <Modal
        visible={modalVisible}
        transparent
        animationType="slide"
        onRequestClose={closeModal}
      >
        <KeyboardAvoidingView
          style={styles.overlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.modalCard}>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <Text style={styles.modalTitle}>
                {section === 'drivers'
                  ? editing
                    ? 'Editar conductor'
                    : 'Nuevo conductor'
                  : editing
                    ? 'Editar vehículo'
                    : 'Nuevo vehículo'}
              </Text>

              {section === 'drivers' ? (
                <>
                  {renderInput(
                    'Nombre',
                    driverForm.nombre,
                    (value) => updateDriverForm('nombre', value),
                    'Nombre del conductor'
                  )}

                  {renderInput(
                    'Correo electrónico',
                    driverForm.correo,
                    (value) => updateDriverForm('correo', value),
                    'conductor@voybus.cl',
                    {
                      autoCapitalize: 'none',
                      keyboardType: 'email-address',
                    }
                  )}

                  {renderInput(
                    'Teléfono',
                    driverForm.telefono,
                    (value) => updateDriverForm('telefono', value),
                    '+56912345678',
                    { keyboardType: 'phone-pad' }
                  )}

                  {!editing &&
                    renderInput(
                      'Contraseña',
                      driverForm.password,
                      (value) => updateDriverForm('password', value),
                      'Contraseña del conductor',
                      { secureTextEntry: true }
                    )}

                  {editing && (
                    <>
                      <Text style={styles.label}>Estado</Text>
                      {DRIVER_STATES.map((state) =>
                        renderOption(
                          state,
                          driverForm.estado === state,
                          () => updateDriverForm('estado', state)
                        )
                      )}
                    </>
                  )}
                </>
              ) : (
                <>
                  {renderInput(
                    'Identificador',
                    vehicleForm.identificador,
                    (value) =>
                      updateVehicleForm('identificador', value),
                    'BUS-112'
                  )}

                  {renderInput(
                    'Patente',
                    vehicleForm.patente,
                    (value) =>
                      updateVehicleForm('patente', value),
                    'MM222MM'
                  )}

                  {renderInput(
                    'Capacidad',
                    vehicleForm.capacidad,
                    (value) =>
                      updateVehicleForm('capacidad', value),
                    '40',
                    { keyboardType: 'number-pad' }
                  )}

                  <Text style={styles.label}>Estado operativo</Text>

                  {VEHICLE_STATES.map((state) =>
                    renderOption(
                      state,
                      vehicleForm.estado_operativo === state,
                      () =>
                        updateVehicleForm(
                          'estado_operativo',
                          state
                        )
                    )
                  )}
                </>
              )}

              <View style={styles.actions}>
                <TouchableOpacity
                  style={styles.cancelButton}
                  onPress={closeModal}
                  disabled={saving}
                >
                  <Text style={styles.buttonText}>Cancelar</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.saveButton}
                  onPress={
                    section === 'drivers'
                      ? saveDriver
                      : saveVehicle
                  }
                  disabled={saving}
                >
                  {saving ? (
                    <ActivityIndicator color={COLORS.text} />
                  ) : (
                    <Text style={styles.buttonText}>Guardar</Text>
                  )}
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
    padding: 18,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: COLORS.text,
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 14,
    color: COLORS.text,
    marginBottom: 18,
  },
  tabs: {
    flexDirection: 'row',
    marginBottom: 14,
  },
  tab: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 9,
    marginHorizontal: 3,
  },
  activeTab: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.text,
  },
  tabText: {
    fontWeight: 'bold',
    color: COLORS.text,
  },
  createButton: {
    backgroundColor: COLORS.primary,
    borderWidth: 1,
    borderColor: COLORS.text,
    borderRadius: 10,
    padding: 12,
    marginBottom: 15,
  },
  buttonText: {
    fontWeight: 'bold',
    color: COLORS.text,
    textAlign: 'center',
  },
  list: {
    paddingBottom: 30,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 15,
    marginBottom: 10,
  },
  code: {
    fontSize: 13,
    fontWeight: 'bold',
    color: COLORS.text,
    marginBottom: 4,
  },
  name: {
    fontSize: 17,
    fontWeight: 'bold',
    color: COLORS.text,
    marginBottom: 8,
  },
  detail: {
    fontSize: 13,
    color: COLORS.text,
    marginBottom: 5,
  },
  editButton: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.primary,
    borderWidth: 1,
    borderColor: COLORS.text,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginTop: 10,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  empty: {
    color: COLORS.text,
    textAlign: 'center',
    marginTop: 25,
  },
  error: {
    color: '#B91C1C',
    textAlign: 'center',
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 18,
  },
  modalCard: {
    maxHeight: '85%',
    backgroundColor: COLORS.background,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 18,
  },
  modalTitle: {
    fontSize: 21,
    fontWeight: 'bold',
    color: COLORS.text,
    marginBottom: 16,
  },
  label: {
    fontSize: 13,
    fontWeight: 'bold',
    color: COLORS.text,
    marginBottom: 6,
    marginTop: 8,
  },
  input: {
    backgroundColor: COLORS.surface,
    color: COLORS.text,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 11,
    marginBottom: 10,
  },
  option: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    padding: 11,
    marginBottom: 7,
  },
  optionSelected: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.text,
  },
  optionText: {
    color: COLORS.text,
    fontWeight: 'bold',
    textTransform: 'capitalize',
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 20,
    marginBottom: 8,
  },
  cancelButton: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.text,
    borderRadius: 9,
    padding: 12,
  },
  saveButton: {
    flex: 1,
    backgroundColor: COLORS.primary,
    borderWidth: 1,
    borderColor: COLORS.text,
    borderRadius: 9,
    padding: 12,
  },
});