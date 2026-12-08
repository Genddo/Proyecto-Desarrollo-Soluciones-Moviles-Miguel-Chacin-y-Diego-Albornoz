const { Op } = require('sequelize');
const {
  TripLink,
  StopRequest,
  Trip,
  Route,
  Line,
  Stop,
  Vehicle
} = require('../models');

class HistoryService {
  /**
   * ACC-07 - Obtiene el historial personal de viajes vinculados y solicitudes
   * del pasajero autenticado, ordenado desde el más reciente.
   */
  async getPersonalHistory(userId, { fecha, idLinea } = {}) {
    if (!userId) {
      const error = new Error('Usuario no autenticado.');
      error.statusCode = 401;
      throw error;
    }

    const linkWhere = {
      id_usuario: userId
    };

    if (fecha && String(fecha).trim()) {
      const fechaLimpia = String(fecha).trim();
      const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fechaLimpia);
      if (match) {
        const start = new Date(`${fechaLimpia}T00:00:00.000`);
        const end = new Date(`${fechaLimpia}T23:59:59.999`);
        if (!Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime())) {
          linkWhere.createdAt = {
            [Op.between]: [start, end]
          };
        }
      }
    }

    const lineFilterId =
      idLinea !== undefined && idLinea !== null && String(idLinea).trim() !== ''
        ? Number(idLinea)
        : null;

    const routeInclude = {
      model: Route,
      as: 'recorrido',
      required: false,
      include: [
        {
          model: Line,
          as: 'linea',
          required: Boolean(lineFilterId),
          where: lineFilterId ? { id_linea: lineFilterId } : undefined
        }
      ]
    };

    const tripInclude = {
      model: Trip,
      required: Boolean(lineFilterId),
      include: [
        routeInclude,
        {
          model: Vehicle,
          as: 'vehiculo',
          required: false
        }
      ]
    };

    const links = await TripLink.findAll({
      where: linkWhere,
      include: [
        tripInclude,
        {
          model: StopRequest,
          required: false,
          include: [
            {
              model: Stop,
              required: false
            }
          ]
        }
      ],
      order: [
        ['createdAt', 'DESC'],
        ['id_vinculacion', 'DESC']
      ]
    });

    const items = links.map((link) => {
      const plain = link.toJSON();
      const trip = plain.Trip || plain.trip || {};
      const route = trip.recorrido || {};
      const line = route.linea || {};
      const vehicle = trip.vehiculo || {};
      const requests = Array.isArray(plain.StopRequests)
        ? plain.StopRequests
        : Array.isArray(plain.stopRequests)
          ? plain.stopRequests
          : [];

      const latestRequest = requests.length > 0 ? requests[requests.length - 1] : null;
      const requestedStop = latestRequest?.Stop || latestRequest?.stop || null;

      const rawStatus = String(
        latestRequest?.estado ||
          latestRequest?.estado_solicitud ||
          plain.estado ||
          'finalizada'
      ).toLowerCase();

      let estadoFinal = 'Cerrada';
      if (rawStatus.includes('pend') || rawStatus.includes('envi') || rawStatus.includes('prox')) {
        estadoFinal = rawStatus.includes('prox') ? 'Próxima' : 'Enviada';
      }

      const motivoCierre =
        latestRequest?.motivo_cierre ||
        latestRequest?.motivo ||
        plain.motivo_cierre ||
        (trip.estado === 'finalizado'
          ? 'Viaje finalizado por el conductor'
          : plain.estado === 'desvinculado'
            ? 'Vinculación finalizada por el pasajero'
            : 'Registro cerrado');

      const fechaRegistro =
        plain.createdAt ||
        trip.hora_inicio ||
        trip.createdAt ||
        new Date().toISOString();

      return {
        id_registro: plain.id_vinculacion,
        id_vinculacion: plain.id_vinculacion,
        id_viaje: trip.id_viaje ?? plain.id_viaje,
        fecha: fechaRegistro,
        linea: {
          id_linea: line.id_linea ?? null,
          codigo: line.codigo || line.codigo_linea || '—',
          nombre: line.nombre || line.nombre_linea || 'Línea no disponible'
        },
        recorrido: {
          id_recorrido: route.id_recorrido ?? null,
          nombre: route.nombre || route.sentido || 'Recorrido no disponible',
          sentido: route.sentido || ''
        },
        vehiculo: {
          id_vehiculo: vehicle.id_vehiculo ?? null,
          identificador: vehicle.identificador || '',
          patente: vehicle.patente || ''
        },
        paradero_solicitado: requestedStop
          ? {
              id_paradero: requestedStop.id_paradero,
              codigo: requestedStop.codigo || '',
              nombre: requestedStop.nombre || `Paradero #${requestedStop.id_paradero}`
            }
          : null,
        estado_final: estadoFinal,
        motivo_cierre: motivoCierre,
        nota_bajada:
          'Paradero solicitado en la app (no confirma descenso físico del vehículo).',
        solicitudes: requests.map((reqItem) => {
          const st = reqItem.Stop || reqItem.stop || {};
          return {
            id_solicitud: reqItem.id_solicitud ?? reqItem.id,
            estado: reqItem.estado || reqItem.estado_solicitud || 'cerrada',
            motivo_cierre: reqItem.motivo_cierre || reqItem.motivo || motivoCierre,
            paradero: st.id_paradero
              ? {
                  id_paradero: st.id_paradero,
                  codigo: st.codigo || '',
                  nombre: st.nombre || `Paradero #${st.id_paradero}`
                }
              : null
          };
        })
      };
    });

    return items;
  }
}

module.exports = new HistoryService();