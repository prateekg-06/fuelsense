import { estimateWaitMmcFromQueue } from './mmc.js';

/**
 * Computes a deterministic 32-bit unsigned FNV-1a hash for a string.
 * @param {string} value - Input string (e.g. station id).
 * @returns {number} Unsigned 32-bit integer hash.
 */
export function hashString(value) {
  const str = String(value ?? '');
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Creates a deterministic Mulberry32 pseudo-random number generator.
 * @param {number} seed - Numeric seed.
 * @returns {() => number} Function returning a float in [0, 1).
 */
export function createSeededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Returns the time-of-day demand multiplier for a local hour (0-23).
 * @param {number} hour - Local hour of day (0 to 23).
 * @returns {number} Demand multiplier.
 */
export function getTimeOfDayFactor(hour) {
  const normalizedHour = ((Math.floor(hour) % 24) + 24) % 24;
  if (normalizedHour >= 7 && normalizedHour <= 10) {
    return 1.6;
  }
  if (normalizedHour >= 11 && normalizedHour <= 16) {
    return 1.0;
  }
  if (normalizedHour >= 17 && normalizedHour <= 20) {
    return 1.8;
  }
  if (normalizedHour >= 21 && normalizedHour <= 23) {
    return 0.6;
  }
  return 0.2;
}

/**
 * Calculates queue wait time in minutes.
 * Baseline formula to be replaced later by an M/M/c queue model or real data.
 * @param {number} vehiclesWaiting - Number of vehicles in queue.
 * @param {number} activeBays - Number of active fuelling bays.
 * @param {number} averageServiceTime - Average service time per vehicle in minutes.
 * @returns {number|null} Wait time in minutes, or null when unavailable.
 */
export function calculateBaselineWaitTime(
  vehiclesWaiting,
  activeBays,
  averageServiceTime,
) {
  if (
    typeof activeBays !== 'number' ||
    !Number.isFinite(activeBays) ||
    activeBays <= 0 ||
    typeof vehiclesWaiting !== 'number' ||
    !Number.isFinite(vehiclesWaiting) ||
    vehiclesWaiting < 0 ||
    typeof averageServiceTime !== 'number' ||
    !Number.isFinite(averageServiceTime) ||
    averageServiceTime < 0
  ) {
    return null;
  }

  return (vehiclesWaiting / activeBays) * averageServiceTime;
}

/**
 * Alias for the baseline wait-time formula.
 */
export const estimateWaitMin = calculateBaselineWaitTime;

/**
 * Estimates queue wait time in minutes using the selected wait model.
 * Defaults to 'mmc' and supports 'baseline' for comparison.
 * @param {number} vehiclesWaiting
 * @param {number} activeBays
 * @param {number} avgServiceMin
 * @param {'mmc'|'baseline'} [model='mmc']
 * @returns {number|null} Wait time in minutes, or null when unavailable.
 */
export function estimateWait(
  vehiclesWaiting,
  activeBays,
  avgServiceMin,
  model = 'mmc',
) {
  if (model === 'baseline') {
    return calculateBaselineWaitTime(vehiclesWaiting, activeBays, avgServiceMin);
  }
  if (model === 'mmc') {
    return estimateWaitMmcFromQueue(vehiclesWaiting, activeBays, avgServiceMin);
  }
  return null;
}

/**
 * Computes confidence label based on observation age.
 * Observations older than 30 minutes get confidence "very low".
 * @param {Date|string|number} observedAt - Observation timestamp.
 * @param {Date|string|number} [now=new Date()] - Current reference timestamp.
 * @returns {'medium'|'very low'} Confidence label.
 */
export function getQueueConfidence(observedAt, now = new Date()) {
  const observedMs = new Date(observedAt).getTime();
  const nowMs = new Date(now).getTime();
  if (!Number.isFinite(observedMs) || !Number.isFinite(nowMs)) {
    return 'very low';
  }
  const ageMinutes = (nowMs - observedMs) / 60000;
  if (ageMinutes > 30) {
    return 'very low';
  }
  return 'medium';
}

/**
 * Generates deterministic simulated queue data for a station at a given time.
 * @param {string} stationId - Unique station identifier.
 * @param {Date|string|number} [now=new Date()] - Reference local date/time.
 * @returns {{
 *   source: 'simulated',
 *   observedAt: string,
 *   confidence: 'medium'|'very low',
 *   vehiclesWaiting: number,
 *   activeBays: number,
 *   averageServiceTime: number,
 *   waitMinutes: number|null
 * }}
 */
export function simulateQueue(stationId, now = new Date(), model = 'mmc') {
  const date = now instanceof Date ? now : new Date(now);
  const hour = date.getHours();

  const stationRng = createSeededRandom(hashString(stationId));
  const activeBays = 2 + Math.floor(stationRng() * 5); // 2 to 6
  const averageServiceTime = 2 + Math.floor(stationRng() * 4); // 2 to 5
  const baseLoad = 2 + Math.floor(stationRng() * 11); // 2 to 12

  const hourRng = createSeededRandom(hashString(`${stationId}:hour:${hour}`));
  const hourlyVariation = 0.8 + hourRng() * 0.4; // 0.8 to 1.2
  const factor = getTimeOfDayFactor(hour);
  const vehiclesWaiting = Math.max(
    0,
    Math.round(baseLoad * factor * hourlyVariation),
  );

  const waitMinutes = estimateWait(
    vehiclesWaiting,
    activeBays,
    averageServiceTime,
    model,
  );

  const observedAt = date.toISOString();
  const confidence = getQueueConfidence(date, date);

  return {
    source: 'simulated',
    observedAt,
    confidence,
    vehiclesWaiting,
    activeBays,
    averageServiceTime,
    waitMinutes,
  };
}
