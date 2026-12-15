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

import MapView, { Marker } from 'react-native-maps';

import api from '../services/api';
import { COLORS } from '../theme/colors';

const DEFAULT_STOP_COORDS = {
  latitude: -23.6509,
  longitude: -70.3980,
};

const LINE_COLOR_OPTIONS = [
  // Rojos y corales
  { label: 'Rojo intenso', hex: '#D62828' },
  { label: 'Rojo vivo', hex: '#E63946' },
  { label: 'Carmesí', hex: '#C1121F' },
  { label: 'Coral', hex: '#F25C54' },
  { label: 'Salmón', hex: '#FF8A80' },
  { label: 'Granate', hex: '#780000' },

  // Naranjos y ámbar
  { label: 'Naranjo', hex: '#F77F00' },
  { label: 'Mandarina', hex: '#FB8500' },
  { label: 'Ámbar', hex: '#F59E0B' },
  { label: 'Durazno', hex: '#FFAD69' },
  { label: 'Terracota', hex: '#E07A5F' },
  { label: 'Calabaza', hex: '#D97706' },

  // Amarillos y limas
  { label: 'Amarillo', hex: '#FFD166' },
  { label: 'Oro', hex: '#EAB308' },
  { label: 'Mostaza', hex: '#D4A373' },
  { label: 'Limón', hex: '#D9F99D' },
  { label: 'Lima', hex: '#8AC926' },
  { label: 'Chartreuse', hex: '#84CC16' },

  // Verdes
  { label: 'Verde', hex: '#2A9D8F' },
  { label: 'Esmeralda', hex: '#10B981' },
  { label: 'Bosque', hex: '#15803D' },
  { label: 'Menta', hex: '#52B788' },
  { label: 'Oliva', hex: '#65A30D' },
  { label: 'Pino', hex: '#1B4332' },

  // Turquesas y celestes
  { label: 'Celeste', hex: '#90E0EF' },
  { label: 'Turquesa', hex: '#00B4D8' },
  { label: 'Cian', hex: '#06B6D4' },
  { label: 'Aguamarina', hex: '#48CAE4' },
  { label: 'Cerúleo', hex: '#0284C7' },
  { label: 'Glaciar', hex: '#BAE6FD' },

  // Azules e índigos
  { label: 'Azul', hex: '#0077B6' },
  { label: 'Cobalto', hex: '#1D4ED8' },
  { label: 'Zafiro', hex: '#2563EB' },
  { label: 'Marino', hex: '#023E8A' },
  { label: 'Índigo', hex: '#4F46E5' },
  { label: 'Medianoche', hex: '#1E3A8A' },

  // Morados, violetas y rosados
  { label: 'Morado', hex: '#8338EC' },
  { label: 'Violeta', hex: '#7C3AED' },
  { label: 'Lavanda', hex: '#A78BFA' },
  { label: 'Púrpura', hex: '#6D28D9' },
  { label: 'Magenta', hex: '#C026D3' },
  { label: 'Rosado', hex: '#FF4D6D' },

  // Marrones y neutros
  { label: 'Fucsia', hex: '#EC4899' },
  { label: 'Café', hex: '#7F4F24' },
  { label: 'Chocolate', hex: '#582F0E' },
  { label: 'Pizarra', hex: '#475569' },
  { label: 'Carbón', hex: '#334155' },
  { label: 'Grafito', hex: '#1E293B' },
];

const INITIAL_LINE = {
  codigo: '',
  nombre: '',
  color: '#90E0EF',
  estado: 'activo',
};

const INITIAL_STOP = {
  codigo: '',
  nombre: '',
  latitud: String(DEFAULT_STOP_COORDS.latitude),
  longitud: String(DEFAULT_STOP_COORDS.longitude),
  activo: 1,
};

const INITIAL_ROUTE = {
  id_linea: '',
  sentido: 'Ida',
  dias_funcionamiento: 'Lunes a Domingo',
  hora_inicio: '06:00',
  hora_fin: '22:00',
  activo: 1,
};

export default function AdminNetworkScreen() {
  const [section, setSection] = useState('lines');

  const [lines, setLines] = useState([]);
  const [stops, setStops] = useState([]);
  const [routes, setRoutes] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Controla el formulario de líneas
  const [lineModalVisible, setLineModalVisible] = useState(false);
  const [editingLine, setEditingLine] = useState(null);
  const [savingLine, setSavingLine] = useState(false);
  const [lineForm, setLineForm] = useState(INITIAL_LINE);

  // Controla el formulario de paraderos
  const [stopModalVisible, setStopModalVisible] = useState(false);
  const [editingStop, setEditingStop] = useState(null);
  const [savingStop, setSavingStop] = useState(false);
  const [stopForm, setStopForm] = useState(INITIAL_STOP);
  const [mapRegion, setMapRegion] = useState({
    latitude: DEFAULT_STOP_COORDS.latitude,
    longitude: DEFAULT_STOP_COORDS.longitude,
    latitudeDelta: 0.015,
    longitudeDelta: 0.015,
  });

  // Controla el formulario de recorridos
  const [routeModalVisible, setRouteModalVisible] = useState(false);
  const [editingRoute, setEditingRoute] = useState(null);
  const [savingRoute, setSavingRoute] = useState(false);
  const [routeForm, setRouteForm] = useState(INITIAL_ROUTE);

  // Controla los paraderos asociados a un recorrido
  const [routeStopsVisible, setRouteStopsVisible] = useState(false);
  const [selectedRoute, setSelectedRoute] = useState(null);
  const [selectedStopIds, setSelectedStopIds] = useState([]);
  const [savingRouteStops, setSavingRouteStops] = useState(false);

  useEffect(() => {
    loadData();
  }, [section]);

  // Consulta los datos de la sección seleccionada
  const loadData = async () => {
    try {
      setLoading(true);
      setError('');

      if (section === 'lines') {
        const response = await api.get('/admin/network/lines');
        setLines(response.data?.data ?? []);
      }

      if (section === 'stops') {
        const response = await api.get('/admin/network/stops');
        setStops(response.data?.data ?? []);
      }

      if (section === 'routes') {
        const [routesResponse, linesResponse, stopsResponse] =
          await Promise.all([
            api.get('/admin/network/routes'),
            api.get('/admin/network/lines'),
            api.get('/admin/network/stops'),
          ]);

        setRoutes(routesResponse.data?.data ?? []);
        setLines(linesResponse.data?.data ?? []);
        setStops(stopsResponse.data?.data ?? []);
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

  // Actualiza los campos de los formularios
  const updateForm = (setter, field, value) => {
    setter((current) => ({
      ...current,
      [field]: value,
    }));
  };

  // =====================================================
  // ADMINISTRACIÓN DE LÍNEAS
  // =====================================================

  const openCreateLine = () => {
    setEditingLine(null);
    setLineForm({ ...INITIAL_LINE });
    setLineModalVisible(true);
  };

  const openEditLine = (line) => {
    setEditingLine(line);

    setLineForm({
      codigo: line.codigo ?? '',
      nombre: line.nombre ?? '',
      color: (line.color ?? '#90E0EF').toUpperCase(),
      estado: line.estado ?? 'activo',
    });

    setLineModalVisible(true);
  };

  const closeLineModal = () => {
    if (savingLine) return;

    setLineModalVisible(false);
    setEditingLine(null);
  };

  // Crea o actualiza una línea
  const saveLine = async () => {
    const codigo = lineForm.codigo.trim().toUpperCase();
    const nombre = lineForm.nombre.trim();
    const color = lineForm.color.trim().toUpperCase();

    if (!codigo || !nombre) {
      Alert.alert(
        'Datos requeridos',
        'Debes completar el código y nombre de la línea.'
      );
      return;
    }

    if (!/^#[0-9A-F]{6}$/i.test(color)) {
      Alert.alert(
        'Color inválido',
        'Selecciona un color de la paleta o ingresa un código hexadecimal válido (ej: #90E0EF).'
      );
      return;
    }

    try {
      setSavingLine(true);

      const payload = {
        codigo,
        nombre,
        color,
        estado: lineForm.estado,
      };

      if (editingLine) {
        await api.put(
          `/admin/network/lines/${editingLine.id_linea}`,
          payload
        );
      } else {
        await api.post('/admin/network/lines', payload);
      }

      setLineModalVisible(false);
      setEditingLine(null);

      await loadData();

      Alert.alert(
        'Operación correcta',
        editingLine
          ? 'Línea actualizada correctamente.'
          : 'Línea creada correctamente.'
      );
    } catch (err) {
      Alert.alert(
        'No se pudo guardar',
        err.response?.data?.message ||
          'Ocurrió un problema al guardar la línea.'
      );
    } finally {
      setSavingLine(false);
    }
  };

  // =====================================================
  // ADMINISTRACIÓN DE PARADEROS
  // =====================================================

  const openCreateStop = () => {
    setEditingStop(null);
    setStopForm({ ...INITIAL_STOP });
    setMapRegion({
      latitude: DEFAULT_STOP_COORDS.latitude,
      longitude: DEFAULT_STOP_COORDS.longitude,
      latitudeDelta: 0.015,
      longitudeDelta: 0.015,
    });
    setStopModalVisible(true);
  };

  const openEditStop = (stop) => {
    setEditingStop(stop);

    const parsedLat = Number(stop.latitud);
    const parsedLng = Number(stop.longitud);
    const validLat = Number.isFinite(parsedLat)
      ? parsedLat
      : DEFAULT_STOP_COORDS.latitude;
    const validLng = Number.isFinite(parsedLng)
      ? parsedLng
      : DEFAULT_STOP_COORDS.longitude;

    setStopForm({
      codigo: stop.codigo ?? '',
      nombre: stop.nombre ?? '',
      latitud: String(validLat),
      longitud: String(validLng),
      activo: stop.activo ? 1 : 0,
    });

    setMapRegion({
      latitude: validLat,
      longitude: validLng,
      latitudeDelta: 0.012,
      longitudeDelta: 0.012,
    });

    setStopModalVisible(true);
  };

  const closeStopModal = () => {
    if (savingStop) return;

    setStopModalVisible(false);
    setEditingStop(null);
  };

  const handleSelectMapCoordinate = (coordinate) => {
    if (!coordinate) return;

    const lat = Number(coordinate.latitude).toFixed(6);
    const lng = Number(coordinate.longitude).toFixed(6);

    setStopForm((current) => ({
      ...current,
      latitud: lat,
      longitud: lng,
    }));

    setMapRegion((current) => ({
      ...current,
      latitude: Number(lat),
      longitude: Number(lng),
    }));
  };

  // Valida las coordenadas y guarda el paradero
  const saveStop = async () => {
    const codigo = stopForm.codigo.trim().toUpperCase();
    const nombre = stopForm.nombre.trim();

    const latitudTexto = String(stopForm.latitud)
      .trim()
      .replace(',', '.');

    const longitudTexto = String(stopForm.longitud)
      .trim()
      .replace(',', '.');

    const latitud = Number(latitudTexto);
    const longitud = Number(longitudTexto);

    if (!codigo || !nombre) {
      Alert.alert(
        'Datos requeridos',
        'Debes completar el código y nombre del paradero.'
      );
      return;
    }

    if (
      !latitudTexto ||
      !Number.isFinite(latitud) ||
      latitud < -90 ||
      latitud > 90
    ) {
      Alert.alert('Latitud inválida', 'Selecciona una ubicación válida en el mapa.');
      return;
    }

    if (
      !longitudTexto ||
      !Number.isFinite(longitud) ||
      longitud < -180 ||
      longitud > 180
    ) {
      Alert.alert('Longitud inválida', 'Selecciona una ubicación válida en el mapa.');
      return;
    }

    try {
      setSavingStop(true);

      const payload = {
        codigo,
        nombre,
        latitud,
        longitud,
        activo: stopForm.activo,
      };

      if (editingStop) {
        await api.put(
          `/admin/network/stops/${editingStop.id_paradero}`,
          payload
        );
      } else {
        await api.post('/admin/network/stops', payload);
      }

      setStopModalVisible(false);
      setEditingStop(null);

      await loadData();

      Alert.alert(
        'Operación correcta',
        editingStop
          ? 'Paradero actualizado correctamente.'
          : 'Paradero creado correctamente.'
      );
    } catch (err) {
      Alert.alert(
        'No se pudo guardar',
        err.response?.data?.message ||
          'Ocurrió un problema al guardar el paradero.'
      );
    } finally {
      setSavingStop(false);
    }
  };

  // =====================================================
  // ADMINISTRACIÓN DE RECORRIDOS
  // =====================================================

  const openCreateRoute = () => {
    setEditingRoute(null);

    setRouteForm({
      ...INITIAL_ROUTE,
      id_linea: lines[0]?.id_linea
        ? String(lines[0].id_linea)
        : '',
    });

    setRouteModalVisible(true);
  };

  const openEditRoute = (route) => {
    setEditingRoute(route);

    setRouteForm({
      id_linea: String(route.id_linea ?? ''),
      sentido: route.sentido ?? 'Ida',
      dias_funcionamiento: route.dias_funcionamiento ?? '',
      hora_inicio: route.hora_inicio ?? '',
      hora_fin: route.hora_fin ?? '',
      activo: route.activo ? 1 : 0,
    });

    setRouteModalVisible(true);
  };

  const closeRouteModal = () => {
    if (savingRoute) return;

    setRouteModalVisible(false);
    setEditingRoute(null);
  };

  // Valida los horarios y guarda el recorrido
  const saveRoute = async () => {
    const idLinea = Number(routeForm.id_linea);
    const sentido = routeForm.sentido.trim();
    const dias = routeForm.dias_funcionamiento.trim();
    const horaInicio = routeForm.hora_inicio.trim();
    const horaFin = routeForm.hora_fin.trim();

    if (!idLinea || !sentido || !dias || !horaInicio || !horaFin) {
      Alert.alert(
        'Datos requeridos',
        'Debes completar todos los datos del recorrido.'
      );
      return;
    }

    const formatoHora = /^([01]\d|2[0-3]):[0-5]\d$/;

    if (
      !formatoHora.test(horaInicio) ||
      !formatoHora.test(horaFin)
    ) {
      Alert.alert(
        'Horario inválido',
        'Utiliza el formato HH:MM, por ejemplo 07:00.'
      );
      return;
    }

    if (horaInicio >= horaFin) {
      Alert.alert(
        'Horario inválido',
        'La hora de término debe ser posterior a la de inicio.'
      );
      return;
    }

    try {
      setSavingRoute(true);

      const payload = {
        id_linea: idLinea,
        sentido,
        dias_funcionamiento: dias,
        hora_inicio: horaInicio,
        hora_fin: horaFin,
        activo: routeForm.activo,
      };

      if (editingRoute) {
        await api.put(
          `/admin/network/routes/${editingRoute.id_recorrido}`,
          payload
        );
      } else {
        await api.post('/admin/network/routes', payload);
      }

      setRouteModalVisible(false);
      setEditingRoute(null);

      await loadData();

      Alert.alert(
        'Operación correcta',
        editingRoute
          ? 'Recorrido actualizado correctamente.'
          : 'Recorrido creado. Ahora puedes asignarle paraderos.'
      );
    } catch (err) {
      Alert.alert(
        'No se pudo guardar',
        err.response?.data?.message ||
          'Ocurrió un problema al guardar el recorrido.'
      );
    } finally {
      setSavingRoute(false);
    }
  };

  // =====================================================
  // PARADEROS ASOCIADOS A UN RECORRIDO
  // =====================================================

  const openRouteStops = (route) => {
    setSelectedRoute(route);

    // Recupera los paraderos respetando su orden actual
    const orderedStops = [
      ...(route.paraderosRecorrido ?? []),
    ].sort((a, b) => Number(a.orden) - Number(b.orden));

    setSelectedStopIds(
      orderedStops.map((item) => Number(item.id_paradero))
    );

    setRouteStopsVisible(true);
  };

  const closeRouteStops = () => {
    if (savingRouteStops) return;

    setRouteStopsVisible(false);
    setSelectedRoute(null);
    setSelectedStopIds([]);
  };

  // Agrega o quita un paradero del recorrido
  const toggleRouteStop = (idParadero) => {
    const id = Number(idParadero);

    setSelectedStopIds((current) => {
      if (current.includes(id)) {
        return current.filter((item) => item !== id);
      }

      return [...current, id];
    });
  };

  // Mueve el paradero hacia arriba o hacia abajo
  const moveRouteStop = (index, direction) => {
    setSelectedStopIds((current) => {
      const next = [...current];
      const newIndex = index + direction;

      if (newIndex < 0 || newIndex >= next.length) {
        return current;
      }

      [next[index], next[newIndex]] = [
        next[newIndex],
        next[index],
      ];

      return next;
    });
  };

  // Guarda la lista completa y su nuevo orden
  const saveRouteStops = async () => {
    if (!selectedRoute) return;

    if (selectedStopIds.length < 2) {
      Alert.alert(
        'Paraderos insuficientes',
        'Debes seleccionar al menos dos paraderos.'
      );
      return;
    }

    try {
      setSavingRouteStops(true);

      await api.put(
        `/admin/network/routes/${selectedRoute.id_recorrido}/stops`,
        {
          paraderos: selectedStopIds,
        }
      );

      setRouteStopsVisible(false);
      setSelectedRoute(null);

      await loadData();

      Alert.alert(
        'Operación correcta',
        'Los paraderos y su orden fueron guardados correctamente.'
      );
    } catch (err) {
      Alert.alert(
        'No se pudo guardar',
        err.response?.data?.message ||
          'Ocurrió un problema al guardar los paraderos.'
      );
    } finally {
      setSavingRouteStops(false);
    }
  };

  // =====================================================
  // LISTADOS
  // =====================================================

  const renderLines = () => {
    if (lines.length === 0) {
      return <Text style={styles.emptyText}>No hay líneas registradas.</Text>;
    }

    return lines.map((line) => (
      <View key={line.id_linea} style={styles.card}>
        <View style={styles.cardHeader}>
          <View
            style={[
              styles.colorBar,
              { backgroundColor: line.color || COLORS.primary },
            ]}
          />

          <View style={styles.cardBody}>
            <Text style={styles.code}>{line.codigo}</Text>
            <Text style={styles.name}>{line.nombre}</Text>
            <Text style={styles.detail}>Estado: {line.estado}</Text>
            <Text style={styles.detail}>
              Recorridos: {line.recorridos?.length ?? 0}
            </Text>

            <TouchableOpacity
              style={styles.editButton}
              onPress={() => openEditLine(line)}
            >
              <Text style={styles.editButtonText}>Editar línea</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    ));
  };

  const renderStops = () => {
    if (stops.length === 0) {
      return <Text style={styles.emptyText}>No hay paraderos registrados.</Text>;
    }

    return stops.map((stop) => (
      <View key={stop.id_paradero} style={styles.card}>
        <Text style={styles.code}>{stop.codigo}</Text>
        <Text style={styles.name}>{stop.nombre}</Text>
        <Text style={styles.detail}>
          Estado: {stop.activo ? 'Activo' : 'Desactivado'}
        </Text>
        <Text style={styles.detail}>Latitud: {stop.latitud}</Text>
        <Text style={styles.detail}>Longitud: {stop.longitud}</Text>

        <TouchableOpacity
          style={styles.editButton}
          onPress={() => openEditStop(stop)}
        >
          <Text style={styles.editButtonText}>Editar paradero</Text>
        </TouchableOpacity>
      </View>
    ));
  };

  const renderRoutes = () => {
    if (routes.length === 0) {
      return <Text style={styles.emptyText}>No hay recorridos registrados.</Text>;
    }

    return routes.map((route) => (
      <View key={route.id_recorrido} style={styles.card}>
        <Text style={styles.code}>
          Recorrido #{route.id_recorrido}
        </Text>

        <Text style={styles.name}>
          {route.linea?.codigo ?? 'Sin línea'} - {route.sentido}
        </Text>

        <Text style={styles.detail}>
          Días: {route.dias_funcionamiento}
        </Text>

        <Text style={styles.detail}>
          Horario: {route.hora_inicio} - {route.hora_fin}
        </Text>

        <Text style={styles.detail}>
          Estado: {route.activo ? 'Activo' : 'Desactivado'}
        </Text>

        <Text style={styles.detail}>
          Paraderos: {route.paraderosRecorrido?.length ?? 0}
        </Text>

        <TouchableOpacity
          style={styles.editButton}
          onPress={() => openEditRoute(route)}
        >
          <Text style={styles.editButtonText}>Editar recorrido</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.editButton}
          onPress={() => openRouteStops(route)}
        >
          <Text style={styles.editButtonText}>
            Administrar paraderos del recorrido
          </Text>
        </TouchableOpacity>
      </View>
    ));
  };

  // =====================================================
  // COMPONENTES DE FORMULARIOS
  // =====================================================

  const formInput = (label, value, onChangeText, placeholder, extraProps = {}) => (
    <View>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        style={styles.input}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#6B7280"
        {...extraProps}
      />
    </View>
  );

  const formOption = (label, selected, onPress) => (
    <TouchableOpacity
      key={label}
      style={[
        styles.optionButton,
        selected && styles.optionButtonActive,
      ]}
      onPress={onPress}
    >
      <Text style={styles.optionText}>{label}</Text>
    </TouchableOpacity>
  );

  const modalButtons = (onCancel, onSave, saving) => (
    <View style={styles.modalActions}>
      <TouchableOpacity
        style={styles.cancelButton}
        onPress={onCancel}
        disabled={saving}
      >
        <Text style={styles.buttonText}>Cancelar</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.saveButton}
        onPress={onSave}
        disabled={saving}
      >
        {saving ? (
          <ActivityIndicator color={COLORS.text} />
        ) : (
          <Text style={styles.buttonText}>Guardar</Text>
        )}
      </TouchableOpacity>
    </View>
  );

  const renderModal = (visible, close, title, content) => (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={close}
    >
      <KeyboardAvoidingView
        style={styles.modalOverlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.modalCard}>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.modalTitle}>{title}</Text>
            {content}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );

  const parsedMarkerLat = Number(String(stopForm.latitud).replace(',', '.'));
  const parsedMarkerLng = Number(String(stopForm.longitud).replace(',', '.'));
  const markerCoordinate = {
    latitude: Number.isFinite(parsedMarkerLat)
      ? parsedMarkerLat
      : DEFAULT_STOP_COORDS.latitude,
    longitude: Number.isFinite(parsedMarkerLng)
      ? parsedMarkerLng
      : DEFAULT_STOP_COORDS.longitude,
  };

  const normalizedLineColor = lineForm.color.trim().toUpperCase();
  const previewLineColor = /^#[0-9A-F]{6}$/i.test(normalizedLineColor)
    ? normalizedLineColor
    : '#90E0EF';

  const colorRows = [];
  for (let i = 0; i < LINE_COLOR_OPTIONS.length; i += 2) {
    colorRows.push(LINE_COLOR_OPTIONS.slice(i, i + 2));
  }

  // =====================================================
  // PANTALLA PRINCIPAL
  // =====================================================

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Administración de la red</Text>

      <Text style={styles.subtitle}>
        Gestiona líneas, recorridos y paraderos de VoyBus.
      </Text>

      <View style={styles.tabs}>
        {[
          { id: 'lines', label: 'Líneas' },
          { id: 'stops', label: 'Paraderos' },
          { id: 'routes', label: 'Recorridos' },
        ].map((item) => (
          <TouchableOpacity
            key={item.id}
            style={[
              styles.tab,
              section === item.id && styles.activeTab,
            ]}
            onPress={() => setSection(item.id)}
          >
            <Text style={styles.tabText}>{item.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {section === 'lines' && (
        <TouchableOpacity style={styles.createButton} onPress={openCreateLine}>
          <Text style={styles.buttonText}>+ Nueva línea</Text>
        </TouchableOpacity>
      )}

      {section === 'stops' && (
        <TouchableOpacity style={styles.createButton} onPress={openCreateStop}>
          <Text style={styles.buttonText}>+ Nuevo paradero</Text>
        </TouchableOpacity>
      )}

      {section === 'routes' && (
        <TouchableOpacity style={styles.createButton} onPress={openCreateRoute}>
          <Text style={styles.buttonText}>+ Nuevo recorrido</Text>
        </TouchableOpacity>
      )}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.text} />
          <Text style={styles.loadingText}>Cargando información...</Text>
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity style={styles.createButton} onPress={loadData}>
            <Text style={styles.buttonText}>Reintentar</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.list}>
          {section === 'lines' && renderLines()}
          {section === 'stops' && renderStops()}
          {section === 'routes' && renderRoutes()}
        </ScrollView>
      )}

      {/* Formulario de líneas */}
      {renderModal(
        lineModalVisible,
        closeLineModal,
        editingLine ? 'Editar línea' : 'Nueva línea',
        <>
          {formInput(
            'Código',
            lineForm.codigo,
            (value) => updateForm(setLineForm, 'codigo', value),
            'Ej: L05'
          )}

          {formInput(
            'Nombre',
            lineForm.nombre,
            (value) => updateForm(setLineForm, 'nombre', value),
            'Nombre de la línea'
          )}

          <Text style={styles.label}>
            Color identificador ({LINE_COLOR_OPTIONS.length} tonos)
          </Text>
          <Text style={styles.mapHint}>
            Desliza horizontalmente la paleta y toca un color para elegirlo:
          </Text>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator
            nestedScrollEnabled
            style={styles.colorScroll}
          >
            <View>
              {[0, 1].map((rowIndex) => (
                <View key={`color-row-${rowIndex}`} style={styles.colorRow}>
                  {colorRows.map((pair) => {
                    const option = pair[rowIndex];
                    if (!option) return null;

                    const isSelected = normalizedLineColor === option.hex;

                    return (
                      <TouchableOpacity
                        key={option.hex}
                        style={[
                          styles.colorChip,
                          isSelected && styles.colorChipSelected,
                        ]}
                        onPress={() =>
                          updateForm(setLineForm, 'color', option.hex)
                        }
                      >
                        <View
                          style={[
                            styles.colorSwatch,
                            { backgroundColor: option.hex },
                          ]}
                        />
                        <Text style={styles.colorChipText}>{option.label}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              ))}
            </View>
          </ScrollView>

          <View style={styles.colorPreviewRow}>
            <View
              style={[
                styles.colorPreviewBox,
                { backgroundColor: previewLineColor },
              ]}
            />
            <Text style={styles.colorPreviewText}>
              Color seleccionado: {normalizedLineColor || '#90E0EF'}
            </Text>
          </View>

          {formInput(
            'Código hexadecimal (opcional)',
            lineForm.color,
            (value) => updateForm(setLineForm, 'color', value),
            '#90E0EF',
            { autoCapitalize: 'characters' }
          )}

          <Text style={styles.label}>Estado</Text>

          {['activo', 'suspendido', 'desactivado'].map((state) =>
            formOption(
              state,
              lineForm.estado === state,
              () => updateForm(setLineForm, 'estado', state)
            )
          )}

          {modalButtons(closeLineModal, saveLine, savingLine)}
        </>
      )}

      {/* Formulario de paraderos */}
      {renderModal(
        stopModalVisible,
        closeStopModal,
        editingStop ? 'Editar paradero' : 'Nuevo paradero',
        <>
          {formInput(
            'Código',
            stopForm.codigo,
            (value) => updateForm(setStopForm, 'codigo', value),
            'Ej: P-012'
          )}

          {formInput(
            'Nombre',
            stopForm.nombre,
            (value) => updateForm(setStopForm, 'nombre', value),
            'Nombre del paradero'
          )}

          <Text style={styles.label}>Ubicación en el mapa</Text>
          <Text style={styles.mapHint}>
            Toca un punto del mapa o mantén presionado y arrastra el marcador.
          </Text>

          <View style={styles.mapPickerBox}>
            <MapView
              style={styles.mapPicker}
              region={mapRegion}
              onRegionChangeComplete={setMapRegion}
              onPress={(event) =>
                handleSelectMapCoordinate(event.nativeEvent.coordinate)
              }
            >
              <Marker
                coordinate={markerCoordinate}
                draggable
                title={stopForm.nombre || 'Nuevo paradero'}
                description={stopForm.codigo || 'Ubicación seleccionada'}
                onDragEnd={(event) =>
                  handleSelectMapCoordinate(event.nativeEvent.coordinate)
                }
              />
            </MapView>
          </View>

          {formInput(
            'Latitud',
            stopForm.latitud,
            (value) => updateForm(setStopForm, 'latitud', value),
            '-23.6509',
            { keyboardType: 'numbers-and-punctuation' }
          )}

          {formInput(
            'Longitud',
            stopForm.longitud,
            (value) => updateForm(setStopForm, 'longitud', value),
            '-70.3980',
            { keyboardType: 'numbers-and-punctuation' }
          )}

          <Text style={styles.label}>Estado</Text>

          {formOption(
            'Activo',
            stopForm.activo === 1,
            () => updateForm(setStopForm, 'activo', 1)
          )}

          {formOption(
            'Desactivado',
            stopForm.activo === 0,
            () => updateForm(setStopForm, 'activo', 0)
          )}

          {modalButtons(closeStopModal, saveStop, savingStop)}
        </>
      )}

      {/* Formulario de recorridos */}
      {renderModal(
        routeModalVisible,
        closeRouteModal,
        editingRoute ? 'Editar recorrido' : 'Nuevo recorrido',
        <>
          <Text style={styles.label}>Línea del recorrido</Text>

          {lines.map((line) =>
            formOption(
              `${line.codigo} - ${line.nombre}`,
              Number(routeForm.id_linea) === Number(line.id_linea),
              () =>
                updateForm(
                  setRouteForm,
                  'id_linea',
                  String(line.id_linea)
                )
            )
          )}

          <Text style={styles.label}>Sentido</Text>

          {['Ida', 'Vuelta'].map((sentido) =>
            formOption(
              sentido,
              routeForm.sentido === sentido,
              () => updateForm(setRouteForm, 'sentido', sentido)
            )
          )}

          {formInput(
            'Días de funcionamiento',
            routeForm.dias_funcionamiento,
            (value) =>
              updateForm(setRouteForm, 'dias_funcionamiento', value),
            'Lunes a Domingo'
          )}

          {formInput(
            'Hora de inicio',
            routeForm.hora_inicio,
            (value) => updateForm(setRouteForm, 'hora_inicio', value),
            '06:00'
          )}

          {formInput(
            'Hora de término',
            routeForm.hora_fin,
            (value) => updateForm(setRouteForm, 'hora_fin', value),
            '22:00'
          )}

          <Text style={styles.label}>Estado del recorrido</Text>

          {formOption(
            'Activo',
            routeForm.activo === 1,
            () => updateForm(setRouteForm, 'activo', 1)
          )}

          {formOption(
            'Desactivado',
            routeForm.activo === 0,
            () => updateForm(setRouteForm, 'activo', 0)
          )}

          {modalButtons(closeRouteModal, saveRoute, savingRoute)}
        </>
      )}

      {/* Selección y orden de paraderos del recorrido */}
      {renderModal(
        routeStopsVisible,
        closeRouteStops,
        `Paraderos del recorrido #${selectedRoute?.id_recorrido ?? ''}`,
        <>
          <Text style={styles.instructions}>
            Selecciona los paraderos y utiliza las flechas para definir
            el orden en que se recorrerán.
          </Text>

          <Text style={styles.sectionTitle}>
            Paraderos seleccionados ({selectedStopIds.length})
          </Text>

          {selectedStopIds.length === 0 && (
            <Text style={styles.emptyText}>
              Todavía no se han seleccionado paraderos.
            </Text>
          )}

          {selectedStopIds.map((id, index) => {
            const stop = stops.find(
              (item) => Number(item.id_paradero) === id
            );

            return (
              <View key={`ordered-${id}`} style={styles.orderedStop}>
                <View style={styles.orderedStopInfo}>
                  <Text style={styles.code}>
                    {index + 1}. {stop?.codigo ?? `Paradero ${id}`}
                  </Text>
                  <Text style={styles.detail}>
                    {stop?.nombre ?? 'Paradero'}
                  </Text>
                </View>

                <TouchableOpacity
                  style={styles.arrowButton}
                  disabled={index === 0}
                  onPress={() => moveRouteStop(index, -1)}
                >
                  <Text style={styles.arrowText}>↑</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.arrowButton}
                  disabled={index === selectedStopIds.length - 1}
                  onPress={() => moveRouteStop(index, 1)}
                >
                  <Text style={styles.arrowText}>↓</Text>
                </TouchableOpacity>
              </View>
            );
          })}

          <Text style={styles.sectionTitle}>
            Paraderos disponibles
          </Text>

          {stops
            .filter((stop) => stop.activo)
            .map((stop) => {
              const selected = selectedStopIds.includes(
                Number(stop.id_paradero)
              );

              return (
                <TouchableOpacity
                  key={`available-${stop.id_paradero}`}
                  style={[
                    styles.optionButton,
                    selected && styles.optionButtonActive,
                  ]}
                  onPress={() => toggleRouteStop(stop.id_paradero)}
                >
                  <Text style={styles.optionText}>
                    {selected ? '☑' : '☐'} {stop.codigo} - {stop.nombre}
                  </Text>
                </TouchableOpacity>
              );
            })}

          {modalButtons(
            closeRouteStops,
            saveRouteStops,
            savingRouteStops
          )}
        </>
      )}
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
    fontSize: 25,
    fontWeight: 'bold',
    color: COLORS.text,
    marginBottom: 5,
  },
  subtitle: {
    fontSize: 14,
    color: COLORS.text,
    marginBottom: 18,
  },
  tabs: {
    flexDirection: 'row',
    marginBottom: 12,
  },
  tab: {
    flex: 1,
    paddingVertical: 11,
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.text,
    marginHorizontal: 3,
    borderRadius: 9,
  },
  activeTab: {
    backgroundColor: COLORS.primary,
  },
  tabText: {
    color: COLORS.text,
    fontWeight: 'bold',
    fontSize: 13,
  },
  createButton: {
    backgroundColor: COLORS.primary,
    borderWidth: 1,
    borderColor: COLORS.text,
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
    marginBottom: 14,
  },
  buttonText: {
    color: COLORS.text,
    fontWeight: 'bold',
    textAlign: 'center',
    fontSize: 14,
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
  cardHeader: {
    flexDirection: 'row',
  },
  colorBar: {
    width: 8,
    borderRadius: 4,
    marginRight: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardBody: {
    flex: 1,
  },
  code: {
    fontSize: 13,
    fontWeight: 'bold',
    color: COLORS.text,
    marginBottom: 3,
  },
  name: {
    fontSize: 17,
    fontWeight: 'bold',
    color: COLORS.text,
    marginBottom: 7,
  },
  detail: {
    fontSize: 13,
    color: COLORS.text,
    marginBottom: 3,
  },
  editButton: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.primary,
    borderWidth: 1,
    borderColor: COLORS.text,
    borderRadius: 8,
    paddingHorizontal: 13,
    paddingVertical: 7,
    marginTop: 9,
    marginRight: 8,
  },
  editButtonText: {
    color: COLORS.text,
    fontWeight: 'bold',
    fontSize: 12,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  loadingText: {
    marginTop: 10,
    color: COLORS.text,
  },
  errorText: {
    color: COLORS.text,
    textAlign: 'center',
    marginBottom: 15,
  },
  emptyText: {
    color: COLORS.text,
    textAlign: 'center',
    paddingVertical: 16,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 18,
  },
  modalCard: {
    backgroundColor: COLORS.background,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: COLORS.text,
    padding: 18,
    maxHeight: '85%',
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: COLORS.text,
    marginBottom: 18,
  },
  label: {
    fontSize: 13,
    fontWeight: 'bold',
    color: COLORS.text,
    marginBottom: 6,
    marginTop: 8,
  },
  mapHint: {
    fontSize: 12,
    color: COLORS.text,
    marginBottom: 8,
  },
  colorScroll: {
    marginBottom: 10,
  },
  colorRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  colorChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingVertical: 7,
    paddingHorizontal: 10,
  },
  colorChipSelected: {
    borderColor: COLORS.text,
    borderWidth: 2,
    backgroundColor: COLORS.primary,
  },
  colorSwatch: {
    width: 16,
    height: 16,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: COLORS.text,
    marginRight: 6,
  },
  colorChipText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  colorPreviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    padding: 9,
    marginBottom: 10,
  },
  colorPreviewBox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: COLORS.text,
    marginRight: 10,
  },
  colorPreviewText: {
    fontSize: 13,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  mapPickerBox: {
    height: 220,
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 12,
  },
  mapPicker: {
    flex: 1,
  },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: COLORS.surface,
    color: COLORS.text,
    marginBottom: 12,
  },
  optionButton: {
    borderWidth: 1,
    borderColor: COLORS.text,
    borderRadius: 8,
    paddingVertical: 11,
    paddingHorizontal: 12,
    marginBottom: 7,
    backgroundColor: COLORS.surface,
  },
  optionButtonActive: {
    backgroundColor: COLORS.primary,
  },
  optionText: {
    color: COLORS.text,
    fontWeight: 'bold',
    fontSize: 13,
  },
  modalActions: {
    flexDirection: 'row',
    marginTop: 18,
    marginBottom: 10,
  },
  cancelButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: COLORS.text,
    backgroundColor: COLORS.surface,
    borderRadius: 9,
    paddingVertical: 12,
    alignItems: 'center',
    marginRight: 5,
  },
  saveButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: COLORS.text,
    backgroundColor: COLORS.primary,
    borderRadius: 9,
    paddingVertical: 12,
    alignItems: 'center',
    marginLeft: 5,
  },
  instructions: {
    color: COLORS.text,
    fontSize: 13,
    marginBottom: 18,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: 'bold',
    color: COLORS.text,
    marginTop: 12,
    marginBottom: 10,
  },
  orderedStop: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 9,
    marginBottom: 6,
  },
  orderedStopInfo: {
    flex: 1,
  },
  arrowButton: {
    backgroundColor: COLORS.primary,
    borderWidth: 1,
    borderColor: COLORS.text,
    borderRadius: 8,
    paddingHorizontal: 13,
    paddingVertical: 8,
    marginLeft: 6,
  },
  arrowText: {
    fontSize: 19,
    fontWeight: 'bold',
    color: COLORS.text,
  },
});