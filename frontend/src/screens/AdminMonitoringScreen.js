
import React, {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';

import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import { useFocusEffect } from '@react-navigation/native';

import LeafletMapView from '../components/LeafletMapView';
import api from '../services/api';

const REFRESH_MS = 10000;

const C = {
  primary: '#0077B6',
  dark: '#023E8A',
  background: '#F4F8FB',
  white: '#FFFFFF',
  text: '#263238',
  muted: '#64748B',
  border: '#DCE5ED',
  green: '#16803C',
  orange: '#C77700',
  red: '#C62828',
};

function formatDate(value) {
  if (!value) return 'Sin registro';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  return date.toLocaleString('es-CL', {
    dateStyle: 'short',
    timeStyle: 'medium',
  });
}

function gpsLabel(state) {
  if (state === 'actualizada') {
    return 'GPS actualizado';
  }

  if (state === 'atrasada') {
    return 'GPS desactualizado';
  }

  return 'Sin ubicación';
}

function gpsColor(state) {
  if (state === 'actualizada') return C.green;
  if (state === 'atrasada') return C.orange;
  return C.red;
}

function Detail({ label, value }) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>
        {value === null ||
        value === undefined ||
        value === ''
          ? 'No informado'
          : String(value)}
      </Text>
    </View>
  );
}

export default function AdminMonitoringScreen() {
  const [data, setData] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadData = useCallback(async (initial = false) => {
    try {
      if (initial) setLoading(true);
      else setRefreshing(true);

      const response = await api.get('/admin/monitoring');
      const result = response.data?.data;

      if (!result || !Array.isArray(result.vehiculos)) {
        throw new Error('Respuesta de monitoreo inválida.');
      }

      setData(result);
      setError('');
    } catch (err) {
      setError(
        err.response?.data?.message ||
        err.message ||
        'No se pudo obtener la operación.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Actualiza el monitoreo mientras la pantalla está abierta
  useFocusEffect(
    useCallback(() => {
      loadData(true);

      const interval = setInterval(() => {
        loadData(false);
      }, REFRESH_MS);

      return () => clearInterval(interval);
    }, [loadData])
  );

  const vehicles = data?.vehiculos ?? [];
  const summary = data?.resumen ?? {};

  // Mantiene la selección durante las actualizaciones
  const selected = useMemo(() => {
    return vehicles.find(
      (vehicle) =>
        Number(vehicle.id_viaje) === Number(selectedId)
    ) ?? null;
  }, [vehicles, selectedId]);

  // Solo utiliza puntos GPS con coordenadas válidas
  const markers = useMemo(() => {
    return vehicles
      .filter(
        (vehicle) =>
          Number.isFinite(vehicle.ubicacion?.latitud) &&
          Number.isFinite(vehicle.ubicacion?.longitud)
      )
      .map((vehicle) => ({
        id: String(vehicle.id_viaje),
        latitude: vehicle.ubicacion.latitud,
        longitude: vehicle.ubicacion.longitud,
        title:
          vehicle.vehiculo?.identificador ??
          `Viaje ${vehicle.id_viaje}`,
        description:
          `${vehicle.linea?.codigo ?? 'Sin línea'} · ` +
          `${vehicle.recorrido?.sentido ?? ''} · ` +
          gpsLabel(vehicle.ubicacion?.estado),
        color: gpsColor(vehicle.ubicacion?.estado),
      }));
  }, [vehicles]);

  if (loading && !data) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={C.primary} />
        <Text style={styles.muted}>
          Consultando vehículos en circulación...
        </Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
    >
      <Text style={styles.title}>
        Monitoreo de la operación
      </Text>

      <Text style={styles.subtitle}>
        ADM-04 · Vehículos, conductores y solicitudes
      </Text>

      <View style={styles.notice}>
        <Text style={styles.noticeText}>
          Las ubicaciones de esta versión provienen
          del simulador GPS del backend.
        </Text>
      </View>

      <View style={styles.summary}>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryNumber}>
            {summary.viajes_en_curso ?? 0}
          </Text>
          <Text style={styles.summaryText}>
            En circulación
          </Text>
        </View>

        <View style={styles.summaryItem}>
          <Text
            style={[
              styles.summaryNumber,
              { color: C.green },
            ]}
          >
            {summary.gps_actualizados ?? 0}
          </Text>
          <Text style={styles.summaryText}>
            GPS reciente
          </Text>
        </View>

        <View style={styles.summaryItem}>
          <Text
            style={[
              styles.summaryNumber,
              { color: C.orange },
            ]}
          >
            {summary.gps_atrasados ?? 0}
          </Text>
          <Text style={styles.summaryText}>
            GPS atrasado
          </Text>
        </View>

        <View style={styles.summaryItem}>
          <Text
            style={[
              styles.summaryNumber,
              { color: C.red },
            ]}
          >
            {summary.sin_ubicacion ?? 0}
          </Text>
          <Text style={styles.summaryText}>
            Sin ubicación
          </Text>
        </View>
      </View>

      <TouchableOpacity
        style={styles.refreshButton}
        onPress={() => loadData(false)}
        disabled={refreshing}
      >
        <Text style={styles.refreshText}>
          {refreshing
            ? 'Actualizando...'
            : 'Actualizar ahora'}
        </Text>
      </TouchableOpacity>

      {error ? (
        <Text style={styles.error}>{error}</Text>
      ) : null}

      <Text style={styles.sectionTitle}>
        Mapa de la operación
      </Text>

      <View style={styles.mapContainer}>
        <LeafletMapView
          style={styles.map}
          latitude={-23.6509}
          longitude={-70.3975}
          zoom={12}
          markers={markers}
          onMarkerPress={(marker) => {
            setSelectedId(Number(marker.id));
          }}
        />
      </View>

      <Text style={styles.mapHelp}>
        Toca un marcador o selecciona un vehículo
        de la lista para ver su detalle.
      </Text>

      <Text style={styles.sectionTitle}>
        Vehículos en circulación ({vehicles.length})
      </Text>

      {vehicles.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.muted}>
            No hay viajes en curso actualmente.
            Los viajes programados o finalizados
            no se muestran como vehículos en circulación.
          </Text>
        </View>
      ) : null}

      {vehicles.map((vehicle) => {
        const isSelected =
          Number(vehicle.id_viaje) === Number(selectedId);

        return (
          <TouchableOpacity
            key={String(vehicle.id_viaje)}
            onPress={() => setSelectedId(vehicle.id_viaje)}
            style={[
              styles.card,
              isSelected && styles.selectedCard,
            ]}
          >
            <Text style={styles.vehicleTitle}>
              {vehicle.vehiculo?.identificador ??
                `Vehículo ${vehicle.id_viaje}`}
            </Text>

            <Text style={styles.detailValue}>
              {vehicle.linea?.codigo ?? 'Sin línea'}
              {' · '}
              {vehicle.recorrido?.sentido ?? 'Sin sentido'}
              {' · '}
              Viaje #{vehicle.id_viaje}
            </Text>

            <Text
              style={[
                styles.gpsText,
                {
                  color: gpsColor(
                    vehicle.ubicacion?.estado
                  ),
                },
              ]}
            >
              {gpsLabel(vehicle.ubicacion?.estado)}
            </Text>

            <Text style={styles.small}>
              Última actualización:{' '}
              {formatDate(
                vehicle.ubicacion?.ultima_actualizacion
              )}
            </Text>
          </TouchableOpacity>
        );
      })}

      {selected ? (
        <View style={styles.detailsCard}>
          <Text style={styles.sectionTitle}>
            Detalle de {selected.vehiculo?.identificador}
          </Text>

          <Detail
            label="Patente"
            value={selected.vehiculo?.patente}
          />

          <Detail
            label="Estado del vehículo"
            value={selected.vehiculo?.estado_operativo}
          />

          <Detail
            label="Conductor"
            value={selected.conductor?.nombre}
          />

          <Detail
            label="Turno"
            value={selected.turno?.id_turno
              ? `#${selected.turno.id_turno}`
              : 'Sin turno asociado'}
          />

          <Detail
            label="Estado del turno"
            value={selected.turno?.estado_turno}
          />

          <Detail
            label="Horario planificado"
            value={selected.turno
              ? `${selected.turno.hora_inicio_plan} - ${selected.turno.hora_fin_plan}`
              : null}
          />

          <Detail
            label="Línea"
            value={selected.linea
              ? `${selected.linea.codigo} · ${selected.linea.nombre}`
              : null}
          />

          <Detail
            label="Recorrido"
            value={selected.recorrido?.id_recorrido}
          />

          <Detail
            label="Sentido"
            value={selected.recorrido?.sentido}
          />

          <Detail
            label="Latitud"
            value={selected.ubicacion?.latitud}
          />

          <Detail
            label="Longitud"
            value={selected.ubicacion?.longitud}
          />

          <Detail
            label="Último GPS"
            value={formatDate(
              selected.ubicacion?.ultima_actualizacion
            )}
          />

          <Text
            style={[
              styles.gpsText,
              {
                color: gpsColor(
                  selected.ubicacion?.estado
                ),
              },
            ]}
          >
            {gpsLabel(selected.ubicacion?.estado)}
          </Text>

          <Text style={styles.sectionTitle}>
            Solicitudes de parada pendientes
          </Text>

          {selected.solicitudes_pendientes.length === 0 ? (
            <Text style={styles.muted}>
              Sin solicitudes pendientes.
            </Text>
          ) : (
            selected.solicitudes_pendientes.map(
              (request) => (
                <View
                  key={String(request.id_solicitud)}
                  style={styles.subCard}
                >
                  <Text style={styles.bold}>
                    {request.codigo ?? 'Paradero'} ·{' '}
                    {request.nombre}
                  </Text>
                  <Text style={styles.small}>
                    Estado: {request.estado}
                  </Text>
                  <Text style={styles.small}>
                    {formatDate(request.fecha_hora)}
                  </Text>
                </View>
              )
            )
          )}

          <Text style={styles.sectionTitle}>
            Incidencias informadas
          </Text>

          {selected.incidencias.length === 0 ? (
            <Text style={styles.muted}>
              Sin incidencias registradas.
            </Text>
          ) : (
            selected.incidencias.map((incident) => (
              <View
                key={String(incident.id_incidencia)}
                style={styles.subCard}
              >
                <Text style={styles.bold}>
                  {incident.tipo}
                </Text>
                <Text style={styles.detailValue}>
                  {incident.descripcion}
                </Text>
                <Text style={styles.small}>
                  Estado: {incident.estado_reportado ??
                    'No informado'}
                </Text>
                <Text style={styles.small}>
                  {formatDate(incident.fecha_registro)}
                </Text>
              </View>
            ))
          )}
        </View>
      ) : null}

      <Text style={styles.footer}>
        Consulta automática cada 10 segundos.
        La falta de señal GPS no finaliza viajes
        ni marca ausente al conductor.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: C.background,
  },
  content: {
    padding: 16,
    paddingBottom: 50,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  title: {
    fontSize: 23,
    fontWeight: 'bold',
    color: C.dark,
  },
  subtitle: {
    marginTop: 5,
    marginBottom: 14,
    fontSize: 13,
    color: C.muted,
  },
  notice: {
    backgroundColor: '#FFF4DD',
    padding: 12,
    borderRadius: 10,
    marginBottom: 12,
  },
  noticeText: {
    color: '#75520B',
    fontSize: 13,
  },
  summary: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  summaryItem: {
    width: '48%',
    padding: 14,
    marginBottom: 10,
    backgroundColor: C.white,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: 'center',
  },
  summaryNumber: {
    fontSize: 23,
    fontWeight: 'bold',
    color: C.dark,
  },
  summaryText: {
    fontSize: 12,
    color: C.muted,
    marginTop: 3,
  },
  refreshButton: {
    backgroundColor: C.primary,
    padding: 13,
    borderRadius: 10,
    alignItems: 'center',
    marginBottom: 12,
  },
  refreshText: {
    color: C.white,
    fontWeight: 'bold',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: C.dark,
    marginTop: 16,
    marginBottom: 10,
  },
  mapContainer: {
    height: 310,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: C.border,
  },
  map: {
    flex: 1,
  },
  mapHelp: {
    color: C.muted,
    fontSize: 12,
    marginTop: 8,
  },
  card: {
    backgroundColor: C.white,
    padding: 14,
    marginVertical: 5,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: C.border,
  },
  selectedCard: {
    borderWidth: 2,
    borderColor: C.primary,
  },
  detailsCard: {
    backgroundColor: C.white,
    borderRadius: 12,
    padding: 16,
    marginTop: 16,
    borderWidth: 1,
    borderColor: C.border,
  },
  vehicleTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: C.dark,
    marginBottom: 5,
  },
  detailRow: {
    marginBottom: 10,
  },
  detailLabel: {
    fontSize: 12,
    color: C.muted,
    marginBottom: 2,
  },
  detailValue: {
    fontSize: 14,
    color: C.text,
  },
  gpsText: {
    fontWeight: 'bold',
    marginTop: 6,
    marginBottom: 5,
    fontSize: 13,
  },
  subCard: {
    backgroundColor: C.background,
    borderRadius: 8,
    padding: 10,
    marginVertical: 5,
  },
  bold: {
    fontWeight: 'bold',
    color: C.dark,
  },
  muted: {
    color: C.muted,
    fontSize: 13,
    marginVertical: 8,
  },
  small: {
    color: C.muted,
    fontSize: 12,
    marginTop: 4,
  },
  error: {
    color: C.red,
    marginVertical: 10,
  },
  footer: {
    fontSize: 12,
    color: C.muted,
    textAlign: 'center',
    marginTop: 22,
  },
});
