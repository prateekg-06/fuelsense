import { DEFAULT_SAFETY_FACTOR, isStationFeasible } from '../src/feasibility.js';
import { estimateWait } from '../src/queue.js';
import { rankStations } from '../src/ranking.js';

/**
 * Picks the station with the smallest road distance, ignoring fuel feasibility.
 * @param {Array<object>} stations
 * @returns {object|null}
 */
export function nearest(stations) {
  if (!Array.isArray(stations) || stations.length === 0) {
    return null;
  }

  let best = null;
  for (const station of stations) {
    if (
      !station ||
      station.routeAvailable === false ||
      typeof station.roadDistanceKm !== 'number' ||
      !Number.isFinite(station.roadDistanceKm)
    ) {
      continue;
    }
    if (!best || station.roadDistanceKm < best.roadDistanceKm) {
      best = station;
    }
  }
  return best;
}

/**
 * Picks the station with the smallest road distance among fuel-feasible stations.
 * @param {Array<object>} stations
 * @param {{ mileage: number, remainingFuel: number }} vehicle
 * @returns {object|null}
 */
export function nearestFeasible(stations, vehicle) {
  if (!Array.isArray(stations) || stations.length === 0 || !vehicle) {
    return null;
  }

  let best = null;
  for (const station of stations) {
    if (
      !station ||
      station.routeAvailable === false ||
      typeof station.roadDistanceKm !== 'number' ||
      !Number.isFinite(station.roadDistanceKm)
    ) {
      continue;
    }
    const feasible = isStationFeasible(
      station.roadDistanceKm,
      vehicle.mileage,
      vehicle.remainingFuel,
      DEFAULT_SAFETY_FACTOR,
    );
    if (!feasible) {
      continue;
    }
    if (!best || station.roadDistanceKm < best.roadDistanceKm) {
      best = station;
    }
  }
  return best;
}

/**
 * Runs the full FuelSense engine (feasibility, M/M/c wait estimate, and ranking)
 * and returns the top-ranked station or null.
 * @param {Array<object>} stations
 * @param {{ mileage: number, remainingFuel: number }} vehicle
 * @returns {object|null}
 */
export function fuelsense(stations, vehicle) {
  if (!Array.isArray(stations) || stations.length === 0 || !vehicle) {
    return null;
  }

  const evaluated = stations.map((station) => {
    const feasible = isStationFeasible(
      station.roadDistanceKm,
      vehicle.mileage,
      vehicle.remainingFuel,
      DEFAULT_SAFETY_FACTOR,
    );
    const waitTimeMinutes = station.queueSnapshot
      ? estimateWait(
          station.queueSnapshot.vehiclesWaiting,
          station.queueSnapshot.activeBays,
          station.queueSnapshot.averageServiceTime,
          'mmc',
        )
      : null;

    return {
      ...station,
      routeAvailable: station.routeAvailable !== false,
      feasible,
      waitTimeMinutes,
    };
  });

  const ranked = rankStations(evaluated);
  return ranked[0] ?? null;
}
