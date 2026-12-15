const { Trip, TripLocation, RouteStop, Stop } = require('../models');

// Actualización cada 2 segundos
const SIMULATOR_INTERVAL_MS = 2000;

// Avance máximo por tick (~25-30m aprox) para movimiento fluido y natural
const MAX_STEP_DEG = 0.00028;
const WAYPOINT_REACHED_DEG = 0.00014;

// Coordenadas por defecto en Antofagasta (sector Av. Angamos / centro)
const DEFAULT_LAT = -23.6509;
const DEFAULT_LNG = -70.3975;

// Límites aproximados de Antofagasta para evitar puntos absurdos en el mar o muy lejos del cerro
const MIN_LAT = -23.76;
const MAX_LAT = -23.53;
const MIN_LNG = -70.435; // Evita irse mar adentro hacia el oeste
const MAX_LNG = -70.355;

function clampAntofagasta(lat, lng) {
  return {
    lat: Math.min(MAX_LAT, Math.max(MIN_LAT, lat)),
    lng: Math.min(MAX_LNG, Math.max(MIN_LNG, lng)),
  };
}

function degDistance(lat1, lng1, lat2, lng2) {
  const dLat = lat2 - lat1;
  const dLng = lng2 - lng1;
  return Math.sqrt(dLat * dLat + dLng * dLng);
}

// Consulta ruta por calles en OSRM entre dos coordenadas [ { lat, lng }, ... ]
async function fetchStreetGeometry(fromLat, fromLng, toLat, toLng) {
  if (typeof fetch !== 'function') {
    return [{ lat: toLat, lng: toLng }];
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 3500);

  try {
    // OSRM espera longitud,latitud
    const url =
      `https://router.project-osrm.org/route/v1/driving/` +
      `${fromLng},${fromLat};${toLng},${toLat}` +
      `?overview=full&geometries=geojson`;

    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) {
      return [{ lat: toLat, lng: toLng }];
    }

    const data = await response.json();
    const coords = data?.routes?.[0]?.geometry?.coordinates;

    if (!Array.isArray(coords) || coords.length === 0) {
      return [{ lat: toLat, lng: toLng }];
    }

    const points = coords
      .map(([lng, lat]) => ({
        lat: Number(lat),
        lng: Number(lng),
      }))
      .filter((pt) => Number.isFinite(pt.lat) && Number.isFinite(pt.lng));

    if (points.length === 0) {
      return [{ lat: toLat, lng: toLng }];
    }

    return points;
  } catch (_err) {
    // Si falla la red o OSRM, cae de forma segura al destino directo por pasos pequeños
    return [{ lat: toLat, lng: toLng }];
  } finally {
    clearTimeout(timeoutId);
  }
}

class TripSimulatorService {
  constructor() {
    this.timer = null;
    this.isRunningTick = false;

    // Índice del paradero objetivo por viaje
    this.stopIndexByTrip = new Map();

    // Puntos de calle en caché por tramo: { key, points, pointIndex }
    this.pathByTrip = new Map();
  }

  start(intervalMs = SIMULATOR_INTERVAL_MS) {
    if (this.timer) return;

    this.timer = setInterval(() => {
      this.tick().catch((err) => {
        console.error('Error en simulador de viajes:', err.message);
      });
    }, intervalMs);

    console.log(
      `Simulador GPS de viajes activo (cada ${intervalMs / 1000}s).`
    );
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async getStreetPathForLeg(tripKey, fromLat, fromLng, toLat, toLng, stopIdx) {
    const legKey = `${stopIdx}:${fromLat.toFixed(4)},${fromLng.toFixed(4)}->${toLat.toFixed(4)},${toLng.toFixed(4)}`;
    const cached = this.pathByTrip.get(tripKey);

    if (cached && cached.legKey === legKey && Array.isArray(cached.points) && cached.points.length > 0) {
      return cached;
    }

    const streetPoints = await fetchStreetGeometry(fromLat, fromLng, toLat, toLng);
    const entry = {
      legKey,
      points: streetPoints,
      pointIndex: 0,
    };

    this.pathByTrip.set(tripKey, entry);
    return entry;
  }

  async tick() {
    if (this.isRunningTick) return;
    this.isRunningTick = true;

    try {
      const activeTrips = await Trip.findAll({
        where: { estado: 'en_curso' },
      });

      if (!activeTrips || activeTrips.length === 0) return;

      const activeIds = new Set(activeTrips.map((t) => String(t.id_viaje)));
      for (const key of this.stopIndexByTrip.keys()) {
        if (!activeIds.has(String(key))) {
          this.stopIndexByTrip.delete(key);
          this.pathByTrip.delete(key);
        }
      }

      const nowIso = new Date().toISOString();

      for (const trip of activeTrips) {
        const tripKey = String(trip.id_viaje);

        const routeStops = await RouteStop.findAll({
          where: { id_recorrido: trip.id_recorrido },
          include: [
            {
              model: Stop,
              as: 'paradero',
              attributes: ['id_paradero', 'latitud', 'longitud'],
            },
          ],
          order: [['orden', 'ASC']],
        });

        const validStops = (routeStops || [])
          .map((rs) => ({
            orden: rs.orden,
            lat: Number(rs.paradero?.latitud),
            lng: Number(rs.paradero?.longitud),
          }))
          .filter((s) => Number.isFinite(s.lat) && Number.isFinite(s.lng));

        let currentLat = Number(trip.ultima_latitud);
        let currentLng = Number(trip.ultima_longitud);

        if (!Number.isFinite(currentLat) || !Number.isFinite(currentLng)) {
          if (validStops.length > 0) {
            currentLat = validStops[0].lat;
            currentLng = validStops[0].lng;
          } else {
            currentLat = DEFAULT_LAT;
            currentLng = DEFAULT_LNG;
          }
        }

        const clampedStart = clampAntofagasta(currentLat, currentLng);
        currentLat = clampedStart.lat;
        currentLng = clampedStart.lng;

        let nextLat = currentLat;
        let nextLng = currentLng;

        if (validStops.length > 0) {
          let targetStopIdx = this.stopIndexByTrip.get(tripKey);

          if (
            !Number.isInteger(targetStopIdx) ||
            targetStopIdx < 0 ||
            targetStopIdx >= validStops.length
          ) {
            targetStopIdx = validStops.findIndex(
              (s) =>
                degDistance(currentLat, currentLng, s.lat, s.lng) >
                WAYPOINT_REACHED_DEG
            );
            if (targetStopIdx === -1) {
              targetStopIdx = validStops.length > 1 ? 1 : 0;
            }
          }

          let targetStop = validStops[targetStopIdx];

          // Si llegó al paradero objetivo, pasa al siguiente paradero del recorrido
          if (
            degDistance(currentLat, currentLng, targetStop.lat, targetStop.lng) <=
            WAYPOINT_REACHED_DEG
          ) {
            if (validStops.length > 1) {
              targetStopIdx = (targetStopIdx + 1) % validStops.length;
              targetStop = validStops[targetStopIdx];
              this.pathByTrip.delete(tripKey);
            }
          }

          this.stopIndexByTrip.set(tripKey, targetStopIdx);

          const legData = await this.getStreetPathForLeg(
            tripKey,
            currentLat,
            currentLng,
            targetStop.lat,
            targetStop.lng,
            targetStopIdx
          );

          while (
            legData.pointIndex < legData.points.length - 1 &&
            degDistance(
              currentLat,
              currentLng,
              legData.points[legData.pointIndex].lat,
              legData.points[legData.pointIndex].lng
            ) <= WAYPOINT_REACHED_DEG
          ) {
            legData.pointIndex += 1;
          }

          const waypoint =
            legData.points[legData.pointIndex] || targetStop;

          const dLat = waypoint.lat - currentLat;
          const dLng = waypoint.lng - currentLng;
          const dist = Math.sqrt(dLat * dLat + dLng * dLng);

          if (dist <= MAX_STEP_DEG) {
            nextLat = waypoint.lat;
            nextLng = waypoint.lng;
          } else {
            const ratio = MAX_STEP_DEG / dist;
            nextLat = currentLat + dLat * ratio;
            nextLng = currentLng + dLng * ratio;
          }
        } else {
          // Respaldo si no hay paraderos en el recorrido
          const fallbackTarget = clampAntofagasta(
            currentLat - 0.0002,
            currentLng + 0.0001
          );
          nextLat = fallbackTarget.lat;
          nextLng = fallbackTarget.lng;
        }

        const clampedNext = clampAntofagasta(nextLat, nextLng);

        trip.ultima_latitud = Number(clampedNext.lat.toFixed(6));
        trip.ultima_longitud = Number(clampedNext.lng.toFixed(6));
        trip.fecha_ultima_ubicacion = nowIso;
        await trip.save();

        await TripLocation.create({
          id_viaje: trip.id_viaje,
          latitud: trip.ultima_latitud,
          longitud: trip.ultima_longitud,
          fecha_hora: nowIso,
        });
      }
    } finally {
      this.isRunningTick = false;
    }
  }
}

module.exports = new TripSimulatorService();