const { Trip, TripLocation, RouteStop, Stop } = require('../models');

// Intervalo de simulación (ms) y fracción de avance por tick hacia el siguiente paradero
const SIMULATOR_INTERVAL_MS = 4000;
const STEP_RATIO = 0.25;

// Coordenadas por defecto en Antofagasta si un viaje aún no tiene ubicación inicial
const DEFAULT_LAT = -23.6509;
const DEFAULT_LNG = -70.3975;

class TripSimulatorService {
  constructor() {
    this.timer = null;
    this.isRunningTick = false;
  }

  start(intervalMs = SIMULATOR_INTERVAL_MS) {
    if (this.timer) return;

    // Ejecuta un primer avance corto tras iniciar y luego repite periódicamente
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

  async tick() {
    if (this.isRunningTick) return;
    this.isRunningTick = true;

    try {
      const activeTrips = await Trip.findAll({
        where: { estado: 'en_curso' },
      });

      if (!activeTrips || activeTrips.length === 0) return;

      const nowIso = new Date().toISOString();

      for (const trip of activeTrips) {
        let currentLat = Number(trip.ultima_latitud);
        let currentLng = Number(trip.ultima_longitud);

        if (!Number.isFinite(currentLat) || !Number.isFinite(currentLng)) {
          currentLat = DEFAULT_LAT;
          currentLng = DEFAULT_LNG;
        }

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

        let nextLat = currentLat;
        let nextLng = currentLng;

        if (validStops.length > 0) {
          // Selecciona el primer paradero que no esté ya prácticamente encima (< ~25m)
          let targetStop = validStops[0];
          for (const stopPt of validStops) {
            const dLat = stopPt.lat - currentLat;
            const dLng = stopPt.lng - currentLng;
            const approxDegDist = Math.sqrt(dLat * dLat + dLng * dLng);
            if (approxDegDist > 0.00025) {
              targetStop = stopPt;
              break;
            }
          }

          const dLat = targetStop.lat - currentLat;
          const dLng = targetStop.lng - currentLng;
          const dist = Math.sqrt(dLat * dLat + dLng * dLng);

          if (dist <= 0.00025) {
            nextLat = targetStop.lat;
            nextLng = targetStop.lng;
          } else {
            nextLat = currentLat + dLat * STEP_RATIO;
            nextLng = currentLng + dLng * STEP_RATIO;
          }
        } else {
          // Pequeño avance de respaldo si el recorrido no tiene paraderos configurados
          nextLat = currentLat + 0.00025;
          nextLng = currentLng + 0.00015;
        }

        trip.ultima_latitud = Number(nextLat.toFixed(6));
        trip.ultima_longitud = Number(nextLng.toFixed(6));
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