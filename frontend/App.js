import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { NavigationContainer, useFocusEffect } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import {
  ActivityIndicator,
  Animated,
  Dimensions,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import LeafletMapView from './src/components/LeafletMapView';

import LoginScreen from './src/screens/LoginScreen';
import RegisterScreen from './src/screens/RegisterScreen';
import ProfileScreen from './src/screens/ProfileScreen';
import HistoryScreen from './src/screens/HistoryScreen';
import PassengerScreen from './src/screens/PassengerScreen';
import DriverScreen from './src/screens/DriverScreen';
import NotificationsScreen from './src/screens/NotificationsScreen';

import AdminNetworkScreen from './src/screens/AdminNetworkScreen';
import AdminFleetScreen from './src/screens/AdminFleetScreen';
import AdminShiftsScreen from './src/screens/AdminShiftsScreen';
import AdminMonitoringScreen from './src/screens/AdminMonitoringScreen';

import LinesScreen from './src/screens/LinesScreen';
import LineDetailScreen from './src/screens/LineDetailScreen';
import StopsScreen from './src/screens/StopsScreen';
import StopDetailScreen from './src/screens/StopDetailScreen';
import VehiclesMapScreen from './src/screens/VehiclesMapScreen';

import api from './src/services/api';

import {
  PreferencesProvider,
  usePreferences,
} from './src/context/PreferencesContext';

const Stack = createNativeStackNavigator();
const { height: SCREEN_HEIGHT } = Dimensions.get('window');

const SHEET_COLLAPSED_HEIGHT = 112;
const SHEET_MENU_HEIGHT = Math.min(SCREEN_HEIGHT * 0.66, 510);
const SHEET_PANEL_HEIGHT = Math.min(SCREEN_HEIGHT * 0.72, 560);

// Pantalla principal con mapa y menú inferior
function HomeScreen({ navigation }) {
  const { activeColors, t } = usePreferences();

  const styles = useMemo(
    () => createHomeStyles(activeColors),
    [activeColors]
  );

  const [user, setUser] = useState(null);
  const [checkingSession, setCheckingSession] = useState(true);

  const [activeMode, setActiveMode] = useState('home');
  const [expanded, setExpanded] = useState(false);

  const [vehicles, setVehicles] = useState([]);
  const [selectedVehicle, setSelectedVehicle] = useState(null);

  const [stops, setStops] = useState([]);
  const [stopsSearch, setStopsSearch] = useState('');
  const [loadingStops, setLoadingStops] = useState(false);

  const [lines, setLines] = useState([]);
  const [linesSearch, setLinesSearch] = useState('');
  const [loadingLines, setLoadingLines] = useState(false);

  const [selectedLineFilter, setSelectedLineFilter] = useState(null);

  const sheetHeight = useRef(
    new Animated.Value(SHEET_COLLAPSED_HEIGHT)
  ).current;

  // Abre o cierra el panel inferior
  const animateSheet = (targetHeight, isExpanded) => {
    setExpanded(isExpanded);

    Animated.spring(sheetHeight, {
      toValue: targetHeight,
      useNativeDriver: false,
      friction: 8,
      tension: 65,
    }).start();
  };

  const handleToggleCollapse = () => {
    if (expanded) {
      animateSheet(SHEET_COLLAPSED_HEIGHT, false);
    } else {
      animateSheet(
        activeMode === 'home'
          ? SHEET_MENU_HEIGHT
          : SHEET_PANEL_HEIGHT,
        true
      );
    }
  };

  // Consulta vehículos activos para el mapa
  const fetchVehicles = async (lineId = selectedLineFilter) => {
    try {
      const params = {};

      if (lineId) {
        params.idLinea = lineId;
      }

      const response = await api.get('/red/vehicles', { params });
      const result = response.data?.data ?? response.data;

      setVehicles(
        Array.isArray(result)
          ? result
          : result?.vehicles ?? []
      );
    } catch (error) {
      // Conserva el mapa aunque falle una actualización.
    }
  };

  // Consulta paraderos por código o nombre
  const fetchStops = async (term = '') => {
    try {
      setLoadingStops(true);

      const params = {};

      if (term.trim()) {
        params.q = term.trim();
      }

      const response = await api.get('/red/stops', { params });
      const result = response.data?.data ?? response.data;

      setStops(
        Array.isArray(result)
          ? result
          : result?.stops ?? []
      );
    } catch (error) {
      setStops([]);
    } finally {
      setLoadingStops(false);
    }
  };

  // Consulta las líneas disponibles
  const fetchLines = async (term = '') => {
    try {
      setLoadingLines(true);

      const params = {};

      if (term.trim()) {
        params.q = term.trim();
      }

      const response = await api.get('/red/lines', { params });
      const result = response.data?.data ?? response.data;

      setLines(
        Array.isArray(result)
          ? result
          : result?.lines ?? []
      );
    } catch (error) {
      setLines([]);
    } finally {
      setLoadingLines(false);
    }
  };

  // Cambia el contenido del panel
  const openMode = async (mode) => {
    setActiveMode(mode);
    animateSheet(SHEET_PANEL_HEIGHT, true);

    if (mode === 'stops' && stops.length === 0) {
      await fetchStops('');
    }

    if (mode === 'lines' && lines.length === 0) {
      await fetchLines('');
    }

    if (mode === 'vehicles') {
      await fetchVehicles(selectedLineFilter);

      if (lines.length === 0) {
        await fetchLines('');
      }
    }
  };

  // Recupera la sesión y actualiza periódicamente los vehículos cada 2 segundos
  useFocusEffect(
    useCallback(() => {
      const loadSession = async () => {
        try {
          const storedUser = await AsyncStorage.getItem('voybus_user');

          setUser(
            storedUser ? JSON.parse(storedUser) : null
          );
        } catch (error) {
          setUser(null);
        } finally {
          setCheckingSession(false);
        }
      };

      loadSession();
      fetchVehicles(selectedLineFilter);

      const interval = setInterval(() => {
        fetchVehicles(selectedLineFilter);
      }, 2000);

      return () => clearInterval(interval);
    }, [selectedLineFilter])
  );

  // Normaliza la información de vehículos para el mapa
  const normalizedVehicles = useMemo(() => {
    return vehicles
      .map((item) => {
        const vehicle = item.vehiculo ?? item.vehicle ?? {};
        const linea = item.linea ?? {};
        const recorrido = item.recorrido ?? {};
        const ubicacion = item.ubicacion ?? {};

        const latitude = Number(ubicacion.latitud);
        const longitude = Number(ubicacion.longitud);

        return {
          id: item.id_viaje ?? vehicle.id_vehiculo,
          identifier:
            vehicle.identificador ??
            `Vehículo ${vehicle.id_vehiculo ?? ''}`,
          patente: vehicle.patente ?? '',
          lineId: linea.id_linea,
          lineCode: linea.codigo ?? '',
          lineName: linea.nombre ?? '',
          lineColor: linea.color ?? activeColors.primary,
          direction: recorrido.sentido ?? '',
          latitude,
          longitude,
          updatedAt: ubicacion.ultima_actualizacion ?? '',
        };
      })
      .filter(
        (item) =>
          Number.isFinite(item.latitude) &&
          Number.isFinite(item.longitude)
      );
  }, [vehicles, activeColors.primary]);

  // Normaliza las coordenadas de los paraderos
  const normalizedStops = useMemo(() => {
    return stops.map((item) => {
      const latitud = Number(
        item.latitud ?? item.latitude ?? item.lat
      );

      const longitud = Number(
        item.longitud ?? item.longitude ?? item.lng
      );

      return {
        id_paradero: item.id_paradero,
        codigo:
          item.codigo ??
          item.codigo_paradero ??
          '',
        nombre:
          item.nombre ??
          item.nombre_paradero ??
          t('stops').slice(0, -1),
        latitud,
        longitud,
        hasCoords:
          Number.isFinite(latitud) &&
          Number.isFinite(longitud),
      };
    });
  }, [stops, t]);

  // Construye los marcadores visibles en el mapa
  const homeMapMarkers = useMemo(() => {
    if (activeMode === 'stops') {
      return normalizedStops
        .filter((stop) => stop.hasCoords)
        .map((stop) => ({
          id: `stop-${String(stop.id_paradero)}`,
          latitude: stop.latitud,
          longitude: stop.longitud,
          title: `${stop.codigo} ${stop.nombre}`,
          description: t('voybusStop'),
          color: activeColors.primary,
        }));
    }

    return normalizedVehicles.map((vehicle) => ({
      id: String(vehicle.id),
      latitude: vehicle.latitude,
      longitude: vehicle.longitude,
      title: vehicle.identifier,
      description:
        `${vehicle.lineCode} ${vehicle.lineName}` +
        (vehicle.direction ? ` · ${vehicle.direction}` : ''),
      color: vehicle.lineColor || activeColors.primary,
      rawVehicle: vehicle,
    }));
  }, [
    activeMode,
    normalizedStops,
    normalizedVehicles,
    activeColors.primary,
    t,
  ]);

  if (checkingSession) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator
          size="large"
          color={activeColors.text}
        />

        <Text style={styles.loadingText}>
          {t('loadingVoyBus')}
        </Text>
      </View>
    );
  }

  const rol = user?.rol?.toLowerCase() ?? 'invitado';
  const isGuest = !user;

  const canUsePassenger =
    isGuest ||
    rol === 'pasajero' ||
    rol === 'admin';

  const canUseDriver =
    rol === 'conductor' ||
    rol === 'admin';

  const canUseProfile = Boolean(user);
  const canUseAdmin = rol === 'admin';

  const modeTitleMap = {
    home: isGuest
      ? t('guestMode')
      : t('helloUser', { name: user.nombre }),
    stops: t('stops'),
    lines: t('linesAndRoutes'),
    vehicles: t('vehiclesInCirculation'),
  };

  const modeSubtitleMap = {
    home: isGuest
      ? t('guestSubtitle')
      : t('roleSubtitle', { role: rol, count: normalizedVehicles.length }),
    stops: t('stopsCountSubtitle', { count: normalizedStops.length }),
    lines: t('linesCountSubtitle', { count: lines.length }),
    vehicles: t('vehiclesCountSubtitle', { count: normalizedVehicles.length }),
  };

  return (
    <View style={styles.mapScreenContainer}>
      <LeafletMapView
        style={styles.mapBackground}
        latitude={-23.6509}
        longitude={-70.3975}
        zoom={13}
        markers={homeMapMarkers}
        onMarkerPress={(marker) => {
          if (marker.rawVehicle) {
            setSelectedVehicle(marker.rawVehicle);
          } else {
            setSelectedVehicle(null);
          }
        }}
      />

      {selectedVehicle && (
        <View style={styles.selectedBanner}>
          <View style={styles.selectedInfo}>
            <Text style={styles.selectedTitle}>
              {selectedVehicle.identifier}
            </Text>

            <Text style={styles.selectedSub}>
              {selectedVehicle.lineCode}{' '}
              {selectedVehicle.lineName}
              {selectedVehicle.direction
                ? ` · ${selectedVehicle.direction}`
                : ''}
            </Text>
          </View>

          <TouchableOpacity
            style={styles.selectedAction}
            onPress={() => navigation.navigate('Vehicles')}
          >
            <Text style={styles.selectedActionText}>
              {t('detail')}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      <Animated.View
        style={[
          styles.bottomSheet,
          { height: sheetHeight },
        ]}
      >
        <TouchableOpacity
          style={styles.sheetHandleArea}
          activeOpacity={0.85}
          onPress={handleToggleCollapse}
        >
          <View style={styles.handleBar} />

          <View style={styles.sheetHeaderRow}>
            {activeMode !== 'home' && (
              <TouchableOpacity
                style={styles.backChip}
                onPress={() => {
                  setActiveMode('home');
                  animateSheet(SHEET_MENU_HEIGHT, true);
                }}
              >
                <Text style={styles.backChipText}>
                  {t('backMenu')}
                </Text>
              </TouchableOpacity>
            )}

            <View style={styles.sessionCompact}>
              <Text
                style={styles.sessionTitle}
                numberOfLines={1}
              >
                {modeTitleMap[activeMode]}
              </Text>

              <Text
                style={styles.sessionText}
                numberOfLines={1}
              >
                {modeSubtitleMap[activeMode]}
              </Text>
            </View>

            <TouchableOpacity
              style={styles.expandChip}
              onPress={handleToggleCollapse}
            >
              <Text style={styles.expandChipText}>
                {expanded ? t('lowerMap') : t('open')}
              </Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>

        <ScrollView
          style={styles.sheetScroll}
          contentContainerStyle={styles.sheetScrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Menú principal */}
          {activeMode === 'home' && (
            <>
              <TouchableOpacity
                style={styles.button}
                onPress={() => openMode('lines')}
              >
                <Text style={styles.buttonText}>
                  {t('linesAndRoutes')}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.button}
                onPress={() => openMode('stops')}
              >
                <Text style={styles.buttonText}>
                  {t('stops')}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.button}
                onPress={() => openMode('vehicles')}
              >
                <Text style={styles.buttonText}>
                  {t('vehiclesInCirculation')}
                </Text>
              </TouchableOpacity>

              {canUsePassenger && (
                <TouchableOpacity
                  style={[styles.button, styles.secondaryButton]}
                  onPress={() => navigation.navigate('Passenger')}
                >
                  <Text style={styles.buttonText}>
                    {t('passengerModule')}
                  </Text>
                </TouchableOpacity>
              )}

              {canUseDriver && (
                <TouchableOpacity
                  style={[styles.button, styles.secondaryButton]}
                  onPress={() => navigation.navigate('Driver')}
                >
                  <Text style={styles.buttonText}>
                    {t('driverModule')}
                  </Text>
                </TouchableOpacity>
              )}

              {/* ADM-01: Líneas, recorridos y paraderos */}
              {canUseAdmin && (
                <TouchableOpacity
                  style={[styles.button, styles.secondaryButton]}
                  onPress={() => navigation.navigate('AdminNetwork')}
                >
                  <Text style={styles.buttonText}>
                    {t('adminNetworkTitle')}
                  </Text>
                </TouchableOpacity>
              )}

              {/* ADM-02: Conductores y vehículos */}
              {canUseAdmin && (
                <TouchableOpacity
                  style={[styles.button, styles.secondaryButton]}
                  onPress={() => navigation.navigate('AdminFleet')}
                >
                  <Text style={styles.buttonText}>
                    {t('adminFleetTitle')}
                  </Text>
                </TouchableOpacity>
              )}

              {/* ADM-03: Turnos y viajes programados */}
              {canUseAdmin && (
                <TouchableOpacity
                  style={[styles.button, styles.secondaryButton]}
                  onPress={() => navigation.navigate('AdminShifts')}
                >
                  <Text style={styles.buttonText}>
                    {t('adminShiftsTitle')}
                  </Text>
                </TouchableOpacity>
              )}

              {/* ADM-04: Monitoreo de la operación */}
              {canUseAdmin && (
                <TouchableOpacity
                  style={[styles.button, styles.secondaryButton]}
                  onPress={() => navigation.navigate('AdminMonitoring')}
                >
                  <Text style={styles.buttonText}>
                    {t('adminMonitoringTitle')}
                  </Text>
                </TouchableOpacity>
              )}

              {canUseProfile && (
                <TouchableOpacity
                  style={[styles.button, styles.secondaryButton]}
                  onPress={() => navigation.navigate('Profile')}
                >
                  <Text style={styles.buttonText}>
                    {t('myProfileSettings')}
                  </Text>
                </TouchableOpacity>
              )}

              {isGuest && (
                <View style={styles.accessContainer}>
                  <TouchableOpacity
                    style={styles.loginButton}
                    onPress={() => navigation.navigate('Login')}
                  >
                    <Text style={styles.loginButtonText}>
                      {t('signIn')}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.registerButton}
                    onPress={() => navigation.navigate('Register')}
                  >
                    <Text style={styles.registerButtonText}>
                      {t('createAccount')}
                    </Text>
                  </TouchableOpacity>
                </View>
              )}
            </>
          )}

          {/* Consulta de paraderos */}
          {activeMode === 'stops' && (
            <>
              <View style={styles.searchRow}>
                <TextInput
                  style={styles.searchInput}
                  value={stopsSearch}
                  onChangeText={setStopsSearch}
                  placeholder={t('searchStopPlaceholder')}
                  placeholderTextColor="#6B7280"
                  returnKeyType="search"
                  onSubmitEditing={() => fetchStops(stopsSearch)}
                />

                <TouchableOpacity
                  style={styles.searchBtn}
                  onPress={() => fetchStops(stopsSearch)}
                >
                  <Text style={styles.searchBtnText}>
                    {t('search')}
                  </Text>
                </TouchableOpacity>
              </View>

              {stopsSearch.length > 0 && (
                <TouchableOpacity
                  style={styles.clearLink}
                  onPress={() => {
                    setStopsSearch('');
                    fetchStops('');
                  }}
                >
                  <Text style={styles.clearLinkText}>
                    {t('clearSearch')}
                  </Text>
                </TouchableOpacity>
              )}

              {loadingStops ? (
                <ActivityIndicator
                  size="small"
                  color={activeColors.text}
                  style={styles.inlineLoader}
                />
              ) : normalizedStops.length === 0 ? (
                <Text style={styles.emptyNotice}>
                  {t('noStopsFound')}
                </Text>
              ) : (
                normalizedStops.map((stop) => (
                  <View
                    key={String(stop.id_paradero)}
                    style={styles.itemCard}
                  >
                    <View style={styles.stopBadge}>
                      <Text style={styles.stopBadgeText}>
                        {t('stopBadge')}
                      </Text>
                    </View>

                    <View style={styles.itemBody}>
                      <Text style={styles.itemCode}>
                        {stop.codigo}
                      </Text>

                      <Text style={styles.itemTitle}>
                        {stop.nombre}
                      </Text>

                      <TouchableOpacity
                        style={styles.smallActionBtn}
                        onPress={() =>
                          navigation.navigate('StopDetail', {
                            idParadero: stop.id_paradero,
                            codigo: stop.codigo,
                            nombre: stop.nombre,
                          })
                        }
                      >
                        <Text style={styles.smallActionText}>
                          {t('viewDetail')}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ))
              )}
            </>
          )}

          {/* Consulta de líneas y recorridos */}
          {activeMode === 'lines' && (
            <>
              <View style={styles.searchRow}>
                <TextInput
                  style={styles.searchInput}
                  value={linesSearch}
                  onChangeText={setLinesSearch}
                  placeholder={t('searchLinePlaceholder')}
                  placeholderTextColor="#6B7280"
                  returnKeyType="search"
                  onSubmitEditing={() => fetchLines(linesSearch)}
                />

                <TouchableOpacity
                  style={styles.searchBtn}
                  onPress={() => fetchLines(linesSearch)}
                >
                  <Text style={styles.searchBtnText}>
                    {t('search')}
                  </Text>
                </TouchableOpacity>
              </View>

              {linesSearch.length > 0 && (
                <TouchableOpacity
                  style={styles.clearLink}
                  onPress={() => {
                    setLinesSearch('');
                    fetchLines('');
                  }}
                >
                  <Text style={styles.clearLinkText}>
                    {t('clearSearch')}
                  </Text>
                </TouchableOpacity>
              )}

              {loadingLines ? (
                <ActivityIndicator
                  size="small"
                  color={activeColors.text}
                  style={styles.inlineLoader}
                />
              ) : lines.length === 0 ? (
                <Text style={styles.emptyNotice}>
                  {t('noLinesFound')}
                </Text>
              ) : (
                lines.map((line) => {
                  const codigo =
                    line.codigo ?? line.codigo_linea ?? '';

                  const nombre =
                    line.nombre ?? line.nombre_linea ?? t('lineDefault');

                  const estado = line.estado ?? 'activo';
                  const recorridos = line.recorridos ?? [];

                  return (
                    <View
                      key={String(line.id_linea)}
                      style={styles.itemCard}
                    >
                      <View
                        style={[
                          styles.colorBar,
                          {
                            backgroundColor:
                              line.color || activeColors.primary,
                          },
                        ]}
                      />

                      <View style={styles.itemBody}>
                        <Text style={styles.itemCode}>
                          {codigo} · {estado}
                        </Text>

                        <Text style={styles.itemTitle}>
                          {nombre}
                        </Text>

                        <Text style={styles.itemMeta}>
                          {t('routesCount', { count: recorridos.length })}
                        </Text>

                        <TouchableOpacity
                          style={styles.smallActionBtn}
                          onPress={() =>
                            navigation.navigate('LineDetail', {
                              idLinea: line.id_linea,
                              codigo,
                              nombre,
                            })
                          }
                        >
                          <Text style={styles.smallActionText}>
                            {t('viewRoutes')}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  );
                })
              )}
            </>
          )}

          {/* Consulta de vehículos en circulación */}
          {activeMode === 'vehicles' && (
            <>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.filterStrip}
              >
                <TouchableOpacity
                  style={[
                    styles.filterPill,
                    selectedLineFilter === null &&
                      styles.filterPillActive,
                  ]}
                  onPress={() => {
                    setSelectedLineFilter(null);
                    fetchVehicles(null);
                  }}
                >
                  <Text style={styles.filterPillText}>
                    {t('allFilter')}
                  </Text>
                </TouchableOpacity>

                {lines.map((line) => (
                  <TouchableOpacity
                    key={`flt-${String(line.id_linea)}`}
                    style={[
                      styles.filterPill,
                      selectedLineFilter === line.id_linea &&
                        styles.filterPillActive,
                    ]}
                    onPress={() => {
                      setSelectedLineFilter(line.id_linea);
                      fetchVehicles(line.id_linea);
                    }}
                  >
                    <Text style={styles.filterPillText}>
                      {line.codigo}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              {normalizedVehicles.length === 0 ? (
                <Text style={styles.emptyNotice}>
                  {t('noActiveVehiclesFilter')}
                </Text>
              ) : (
                normalizedVehicles.map((bus) => (
                  <View
                    key={`list-bus-${String(bus.id)}`}
                    style={styles.itemCard}
                  >
                    <View
                      style={[
                        styles.colorBar,
                        { backgroundColor: bus.lineColor },
                      ]}
                    />

                    <View style={styles.itemBody}>
                      <Text style={styles.itemTitle}>
                        {bus.identifier}
                      </Text>

                      <Text style={styles.itemMeta}>
                        {t('lineLabel', {
                          line: `${bus.lineCode} ${bus.lineName}`.trim(),
                        })}
                      </Text>

                      {bus.direction ? (
                        <Text style={styles.itemMeta}>
                          {t('directionLabel', { direction: bus.direction })}
                        </Text>
                      ) : null}

                      {bus.patente ? (
                        <Text style={styles.itemMeta}>
                          {t('plateLabel', { plate: bus.patente })}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                ))
              )}

              <TouchableOpacity
                style={styles.secondaryFullBtn}
                onPress={() => navigation.navigate('Vehicles')}
              >
                <Text style={styles.buttonText}>
                  {t('openFullVehiclesView')}
                </Text>
              </TouchableOpacity>
            </>
          )}
        </ScrollView>
      </Animated.View>
    </View>
  );
}

// Botón de notificaciones en la cabecera con indicador ● cuando hay no leídas
function HeaderNotificationsButton({ navigation, styles, activeColors, t }) {
  const [hasUnread, setHasUnread] = useState(false);

  const checkUnread = useCallback(async () => {
    try {
      const storedUser = await AsyncStorage.getItem('voybus_user');
      const storedLink = await AsyncStorage.getItem('voybus_active_link_id');
      const parsedUser = storedUser ? JSON.parse(storedUser) : null;

      const userId = parsedUser?.id_usuario || parsedUser?.id || null;
      const userRole = String(parsedUser?.rol || 'invitado').toLowerCase();

      let response;
      if (userRole === 'admin') {
        response = await api.get('/notifications/admin');
      } else if (userRole === 'conductor') {
        response = await api.get('/notifications/driver', {
          params: { id_conductor: userId },
        });
      } else {
        const params = {};
        if (userId) params.id_usuario = userId;
        if (storedLink) params.id_vinculacion = Number(storedLink);
        response = await api.get('/notifications/passenger', { params });
      }

      const list = response.data?.data;
      const unreadExists =
        Array.isArray(list) && list.some((item) => !item?.leida);
      setHasUnread(Boolean(unreadExists));
    } catch (_e) {
      // Mantiene el último estado conocido si hay error de red
    }
  }, []);

  useEffect(() => {
    checkUnread();
    const interval = setInterval(checkUnread, 5000);
    return () => clearInterval(interval);
  }, [checkUnread]);

  useEffect(() => {
    const unsubscribe = navigation?.addListener?.('focus', checkUnread);
    return unsubscribe;
  }, [navigation, checkUnread]);

  return (
    <TouchableOpacity
      style={[
        styles.headerNotifBtn,
        {
          backgroundColor: activeColors.surface,
          borderColor: activeColors.text,
        },
      ]}
      onPress={() => navigation.navigate('Notifications')}
    >
      {hasUnread && (
        <Text
          style={[
            styles.headerNotifDot,
            { color: '#D90429' },
          ]}
        >
          ●
        </Text>
      )}
      <Text
        style={[
          styles.headerNotifText,
          { color: activeColors.text },
        ]}
      >
        {t('notifications')}
      </Text>
    </TouchableOpacity>
  );
}

// Navegación de todas las pantallas de VoyBus
function AppNavigator() {
  const { activeColors, t } = usePreferences();

  const loadingStyles = useMemo(
    () => createLoadingStyles(activeColors),
    [activeColors]
  );

  const [checkingSession, setCheckingSession] = useState(true);
  const [initialRoute, setInitialRoute] = useState('Login');

  useEffect(() => {
    const restoreSession = async () => {
      try {
        const token = await AsyncStorage.getItem('voybus_token');
        const user = await AsyncStorage.getItem('voybus_user');

        setInitialRoute(
          token && user ? 'Home' : 'Login'
        );
      } catch (error) {
        setInitialRoute('Login');
      } finally {
        setCheckingSession(false);
      }
    };

    restoreSession();
  }, []);

  if (checkingSession) {
    return (
      <View style={loadingStyles.loadingContainer}>
        <ActivityIndicator
          size="large"
          color={activeColors.text}
        />

        <Text style={loadingStyles.loadingText}>
          {t('startingVoyBus')}
        </Text>
      </View>
    );
  }

  return (
    <NavigationContainer>
      <Stack.Navigator
        initialRouteName={initialRoute}
        screenOptions={{
          headerStyle: {
            backgroundColor: activeColors.primary,
          },
          headerTintColor: activeColors.text,
          headerTitleStyle: {
            fontWeight: 'bold',
          },
        }}
      >
        <Stack.Screen
          name="Login"
          component={LoginScreen}
          options={{ title: t('loginTitle') }}
        />

        <Stack.Screen
          name="Register"
          component={RegisterScreen}
          options={{ title: t('registerTitle') }}
        />

        <Stack.Screen
          name="Home"
          component={HomeScreen}
          options={({ navigation }) => ({
            title: t('homeTitle'),
            headerRight: () => (
              <HeaderNotificationsButton
                navigation={navigation}
                styles={loadingStyles}
                activeColors={activeColors}
                t={t}
              />
            ),
          })}
        />

        <Stack.Screen
          name="Lines"
          component={LinesScreen}
          options={{ title: t('linesScreenTitle') }}
        />

        <Stack.Screen
          name="LineDetail"
          component={LineDetailScreen}
          options={{ title: t('lineDetailTitle') }}
        />

        <Stack.Screen
          name="Stops"
          component={StopsScreen}
          options={{ title: t('stopsScreenTitle') }}
        />

        <Stack.Screen
          name="StopDetail"
          component={StopDetailScreen}
          options={{ title: t('stopDetailTitle') }}
        />

        <Stack.Screen
          name="Vehicles"
          component={VehiclesMapScreen}
          options={{ title: t('vehiclesScreenTitle') }}
        />

        <Stack.Screen
          name="Passenger"
          component={PassengerScreen}
          options={{ title: t('passengerPanelTitle') }}
        />

        <Stack.Screen
          name="Notifications"
          component={NotificationsScreen}
          options={{ title: t('notifications') }}
        />

        <Stack.Screen
          name="Driver"
          component={DriverScreen}
          options={{ title: t('driverPanelTitle') }}
        />

        {/* ADM-01: Administración de la red */}
        <Stack.Screen
          name="AdminNetwork"
          component={AdminNetworkScreen}
          options={{ title: t('adminNetworkTitle') }}
        />

        {/* ADM-02: Administración de flota */}
        <Stack.Screen
          name="AdminFleet"
          component={AdminFleetScreen}
          options={{ title: t('adminFleetTitle') }}
        />

        {/* ADM-03: Administración de turnos */}
        <Stack.Screen
          name="AdminShifts"
          component={AdminShiftsScreen}
          options={{ title: t('adminShiftsTitle') }}
        />

        {/* ADM-04: Monitoreo de la operación */}
        <Stack.Screen
          name="AdminMonitoring"
          component={AdminMonitoringScreen}
          options={{ title: t('adminMonitoringTitle') }}
        />

        <Stack.Screen
          name="Profile"
          component={ProfileScreen}
          options={{ title: t('profileScreenTitle') }}
        />

        <Stack.Screen
          name="History"
          component={HistoryScreen}
          options={{ title: t('historyScreenTitle') }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

// Punto de entrada de la aplicación
export default function App() {
  return (
    <PreferencesProvider>
      <AppNavigator />
    </PreferencesProvider>
  );
}

// Estilos de carga y cabecera
const createLoadingStyles = (palette) =>
  StyleSheet.create({
    loadingContainer: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: palette.background,
    },
    loadingText: {
      marginTop: 12,
      color: palette.text,
    },
    headerNotifBtn: {
      position: 'relative',
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 8,
      borderWidth: 1,
    },
    headerNotifDot: {
      position: 'absolute',
      top: -6,
      left: -4,
      fontSize: 13,
      lineHeight: 14,
      fontWeight: 'bold',
    },
    headerNotifText: {
      fontSize: 12,
      fontWeight: 'bold',
    },
  });

// Estilos de la pantalla principal
const createHomeStyles = (palette) =>
  StyleSheet.create({
    mapScreenContainer: {
      flex: 1,
      backgroundColor: palette.background,
    },
    mapBackground: {
      ...StyleSheet.absoluteFillObject,
      zIndex: 1,
    },
    loadingContainer: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: palette.background,
    },
    loadingText: {
      marginTop: 12,
      color: palette.text,
    },
    selectedBanner: {
      position: 'absolute',
      top: 12,
      left: 12,
      right: 12,
      zIndex: 5,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      backgroundColor: palette.surface,
      borderWidth: 1,
      borderColor: palette.text,
      borderRadius: 12,
      padding: 12,
      elevation: 4,
    },
    selectedInfo: {
      flex: 1,
      marginRight: 10,
    },
    selectedTitle: {
      fontSize: 15,
      fontWeight: 'bold',
      color: palette.text,
    },
    selectedSub: {
      fontSize: 12,
      color: palette.text,
      marginTop: 2,
    },
    selectedAction: {
      backgroundColor: palette.primary,
      paddingHorizontal: 10,
      paddingVertical: 7,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: palette.text,
    },
    selectedActionText: {
      fontSize: 12,
      fontWeight: 'bold',
      color: palette.text,
    },
    bottomSheet: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      zIndex: 10,
      backgroundColor: palette.background,
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      borderTopWidth: 1.5,
      borderLeftWidth: 1,
      borderRightWidth: 1,
      borderColor: palette.text,
      overflow: 'hidden',
      elevation: 8,
    },
    sheetHandleArea: {
      backgroundColor: palette.surface,
      paddingTop: 8,
      paddingHorizontal: 16,
      paddingBottom: 12,
      borderBottomWidth: 1,
      borderBottomColor: palette.border,
    },
    handleBar: {
      width: 42,
      height: 4,
      borderRadius: 2,
      backgroundColor: palette.text,
      alignSelf: 'center',
      marginBottom: 8,
      opacity: 0.7,
    },
    sheetHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    backChip: {
      backgroundColor: palette.background,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: palette.text,
      marginRight: 8,
    },
    backChipText: {
      fontSize: 12,
      fontWeight: 'bold',
      color: palette.text,
    },
    sessionCompact: {
      flex: 1,
      marginRight: 10,
    },
    sessionTitle: {
      fontSize: 15,
      fontWeight: 'bold',
      color: palette.text,
    },
    sessionText: {
      fontSize: 12,
      color: palette.text,
      marginTop: 2,
    },
    expandChip: {
      backgroundColor: palette.primary,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: palette.text,
    },
    expandChipText: {
      fontSize: 12,
      fontWeight: 'bold',
      color: palette.text,
    },
    sheetScroll: {
      flex: 1,
    },
    sheetScrollContent: {
      padding: 14,
      paddingBottom: 24,
    },
    button: {
      backgroundColor: palette.primary,
      paddingVertical: 11,
      paddingHorizontal: 14,
      borderRadius: 10,
      width: '100%',
      alignItems: 'center',
      marginBottom: 8,
      borderWidth: 1,
      borderColor: palette.text,
    },
    secondaryButton: {
      backgroundColor: palette.surface,
    },
    buttonText: {
      color: palette.text,
      fontSize: 14,
      fontWeight: 'bold',
      textAlign: 'center',
    },
    accessContainer: {
      flexDirection: 'row',
      marginTop: 4,
    },
    loginButton: {
      flex: 1,
      minHeight: 44,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: palette.primary,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: palette.text,
      marginRight: 5,
    },
    registerButton: {
      flex: 1,
      minHeight: 44,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: palette.surface,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: palette.text,
      marginLeft: 5,
    },
    loginButtonText: {
      color: palette.text,
      fontWeight: 'bold',
      fontSize: 13,
    },
    registerButtonText: {
      color: palette.text,
      fontWeight: 'bold',
      fontSize: 13,
    },
    searchRow: {
      flexDirection: 'row',
      marginBottom: 6,
    },
    searchInput: {
      flex: 1,
      minHeight: 42,
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: 10,
      paddingHorizontal: 12,
      backgroundColor: palette.background,
      color: palette.text,
      fontSize: 14,
      marginRight: 8,
    },
    searchBtn: {
      minHeight: 42,
      justifyContent: 'center',
      paddingHorizontal: 14,
      backgroundColor: palette.primary,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: palette.text,
    },
    searchBtnText: {
      color: palette.text,
      fontWeight: 'bold',
      fontSize: 13,
    },
    clearLink: {
      alignSelf: 'flex-start',
      paddingVertical: 4,
      marginBottom: 6,
    },
    clearLinkText: {
      fontSize: 12,
      color: palette.text,
      textDecorationLine: 'underline',
    },
    inlineLoader: {
      marginVertical: 18,
    },
    emptyNotice: {
      textAlign: 'center',
      color: palette.text,
      paddingVertical: 16,
      fontSize: 13,
    },
    itemCard: {
      flexDirection: 'row',
      backgroundColor: palette.surface,
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: 12,
      padding: 12,
      marginBottom: 8,
    },
    stopBadge: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: palette.primary,
      borderWidth: 1,
      borderColor: palette.text,
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: 10,
    },
    stopBadgeText: {
      fontWeight: 'bold',
      color: palette.text,
      fontSize: 15,
    },
    colorBar: {
      width: 8,
      borderRadius: 4,
      marginRight: 10,
      borderWidth: 1,
      borderColor: palette.border,
    },
    itemBody: {
      flex: 1,
    },
    itemCode: {
      fontSize: 12,
      fontWeight: 'bold',
      color: palette.text,
    },
    itemTitle: {
      fontSize: 15,
      fontWeight: 'bold',
      color: palette.text,
      marginTop: 2,
      marginBottom: 4,
    },
    itemMeta: {
      fontSize: 12,
      color: palette.text,
      marginBottom: 2,
    },
    smallActionBtn: {
      alignSelf: 'flex-start',
      backgroundColor: palette.primary,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: palette.text,
      marginTop: 6,
    },
    smallActionText: {
      fontSize: 12,
      fontWeight: 'bold',
      color: palette.text,
    },
    filterStrip: {
      maxHeight: 42,
      marginBottom: 8,
    },
    filterPill: {
      paddingHorizontal: 14,
      height: 34,
      justifyContent: 'center',
      alignItems: 'center',
      backgroundColor: palette.surface,
      borderWidth: 1,
      borderColor: palette.text,
      borderRadius: 17,
      marginRight: 8,
    },
    filterPillActive: {
      backgroundColor: palette.primary,
    },
    filterPillText: {
      fontSize: 12,
      fontWeight: 'bold',
      color: palette.text,
    },
    secondaryFullBtn: {
      backgroundColor: palette.primary,
      paddingVertical: 10,
      paddingHorizontal: 12,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: palette.text,
      marginTop: 4,
    },
  });
