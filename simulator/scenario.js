import { simulateQueue as simulatedQueue } from '../src/queue.js';
import { inferArrivalRate } from '../src/mmc.js';
import { createRng, uniform, randomInt } from './rng.js';

export const CITY_SIZE_KM = 20;
/** Road detour multiplier applied to Euclidean straight-line distance. */
export const DETOUR_FACTOR = 1.3;
export const AVERAGE_CITY_SPEED_KMH = 30;

/**
 * Generates one deterministic synthetic city scenario for evaluating strategies.
 *
 * @param {number|string} seed
 * @returns {{
 *   seed: number|string,
 *   citySizeKm: number,
 *   driver: { x: number, y: number },
 *   vehicle: { mileage: number, remainingFuel: number },
 *   hour: number,
 *   stations: Array<object>
 * }}
 */
export function generateScenario(seed) {
  const rng = createRng(seed);

  const driver = {
    x: uniform(rng, 0, CITY_SIZE_KM),
    y: uniform(rng, 0, CITY_SIZE_KM),
  };

  const stationCount = randomInt(rng, 6, 15);
  const mileage = uniform(rng, 8, 25);
  const remainingFuel = uniform(rng, 0.5, 15);
  const hour = randomInt(rng, 0, 23);
  const date = new Date(2026, 0, 1, hour, 0, 0, 0);

  const stations = [];
  for (let i = 1; i <= stationCount; i += 1) {
    const id = `sim/${i}`;
    const x = uniform(rng, 0, CITY_SIZE_KM);
    const y = uniform(rng, 0, CITY_SIZE_KM);
    const straightLineKm = Math.hypot(x - driver.x, y - driver.y);
    const roadDistanceKm = straightLineKm * DETOUR_FACTOR;
    const travelTimeMinutes = (roadDistanceKm / AVERAGE_CITY_SPEED_KMH) * 60;

    const queueSnapshot = simulatedQueue(id, date);
    const inferredRate =
      inferArrivalRate({
        vehiclesWaiting: queueSnapshot.vehiclesWaiting,
        avgServiceMin: queueSnapshot.averageServiceTime,
        bays: queueSnapshot.activeBays,
      }) ?? 0;

    // Random factor in [0.7, 1.3] exists so the engine's estimate is imperfect.
    // The engine must never see hiddenTrueArrivalRate.
    const hiddenTrueArrivalRate = inferredRate * uniform(rng, 0.7, 1.3);

    stations.push({
      id,
      name: `Station ${i}`,
      x,
      y,
      straightLineKm,
      roadDistanceKm,
      travelTimeMinutes,
      routeAvailable: true,
      queueSnapshot,
      hiddenTrueArrivalRate,
    });
  }

  return {
    seed,
    citySizeKm: CITY_SIZE_KM,
    driver,
    vehicle: {
      mileage,
      remainingFuel,
    },
    hour,
    stations,
  };
}
