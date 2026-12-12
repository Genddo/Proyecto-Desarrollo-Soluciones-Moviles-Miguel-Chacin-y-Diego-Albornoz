
const { sequelize, Trip } = require('../models');
const PlannedTrip = require('../models/plannedTrip.model');

// Identifica exclusivamente los cuatro viajes del seed original
const viajesDemo = [
  { id_viaje: 1, id_turno: 1, id_recorrido: 1, id_vehiculo: 1 },
  { id_viaje: 2, id_turno: 2, id_recorrido: 3, id_vehiculo: 2 },
  { id_viaje: 3, id_turno: 3, id_recorrido: 5, id_vehiculo: 3 },
  { id_viaje: 4, id_turno: 4, id_recorrido: 2, id_vehiculo: 4 },
];

async function corregir() {
  try {
    await sequelize.authenticate();

    let corregidos = 0;

    await sequelize.transaction(async (transaction) => {
      for (const original of viajesDemo) {
        const viaje = await Trip.findByPk(original.id_viaje, {
          transaction,
        });

        if (!viaje) {
          console.log(`Viaje ${original.id_viaje}: no existe.`);
          continue;
        }

        // Evita modificar viajes que hayan cambiado respecto del seed
        const coincide =
          Number(viaje.id_turno) === original.id_turno &&
          Number(viaje.id_recorrido) === original.id_recorrido &&
          Number(viaje.id_vehiculo) === original.id_vehiculo;

        if (!coincide) {
          console.log(
            `Viaje ${original.id_viaje}: datos distintos, no se modifica.`
          );
          continue;
        }

        // No modifica viajes que tengan planificación administrativa
        const planificacion = await PlannedTrip.findByPk(
          original.id_viaje,
          { transaction }
        );

        if (planificacion) {
          console.log(
            `Viaje ${original.id_viaje}: tiene planificación, se conserva.`
          );
          continue;
        }

        // Desvincula el viaje demo sin eliminarlo
        await viaje.update(
          { id_turno: null },
          { transaction }
        );

        corregidos++;
        console.log(
          `Viaje ${original.id_viaje}: asociación antigua corregida.`
        );
      }
    });

    console.log(
      `Corrección terminada. Viajes desvinculados: ${corregidos}.`
    );
  } catch (error) {
    console.error('Error al corregir viajes:', error);
    process.exitCode = 1;
  } finally {
    await sequelize.close();
  }
}

corregir();
