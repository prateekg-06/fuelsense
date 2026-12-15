/**
 * Computes the Erlang C probability that an arriving vehicle must wait in queue.
 * Uses the numerically stable Erlang B recurrence to avoid large factorials.
 *
 * @param {number} c - Number of active bays (positive integer).
 * @param {number} a - Offered load (arrival rate * average service time).
 * @returns {number|null} Probability in [0, 1), or null when unstable (rho >= 1) or invalid.
 */
export function erlangC(c, a) {
  if (
    !Number.isInteger(c) ||
    c < 1 ||
    typeof a !== 'number' ||
    !Number.isFinite(a) ||
    a < 0
  ) {
    return null;
  }

  const rho = a / c;
  if (rho >= 1) {
    return null;
  }
  if (a === 0) {
    return 0;
  }

  // Numerically stable Erlang B recurrence: B(k, a) in [0, 1]
  let erlangB = 1;
  for (let k = 1; k <= c; k += 1) {
    erlangB = (a * erlangB) / (k + a * erlangB);
  }

  return (c * erlangB) / (c - a * (1 - erlangB));
}

/**
 * Computes expected queue wait time in minutes before service starts (M/M/c).
 * Does not include service time.
 *
 * @param {{ arrivalsPerMin: number, avgServiceMin: number, bays: number }} params
 * @returns {number|null} Expected wait in minutes, or null when unstable or invalid.
 */
export function expectedWaitMmc({ arrivalsPerMin, avgServiceMin, bays }) {
  if (
    !Number.isInteger(bays) ||
    bays < 1 ||
    typeof arrivalsPerMin !== 'number' ||
    !Number.isFinite(arrivalsPerMin) ||
    arrivalsPerMin < 0 ||
    typeof avgServiceMin !== 'number' ||
    !Number.isFinite(avgServiceMin) ||
    avgServiceMin <= 0
  ) {
    return null;
  }

  if (arrivalsPerMin === 0) {
    return 0;
  }

  const a = arrivalsPerMin * avgServiceMin;
  if (a >= bays) {
    return null;
  }

  const pWait = erlangC(bays, a);
  if (pWait === null) {
    return null;
  }

  return (pWait * avgServiceMin) / (bays - a);
}

/**
 * Computes expected number of vehicles waiting in queue (Little's law).
 *
 * @param {{ arrivalsPerMin: number, avgServiceMin: number, bays: number }} params
 * @returns {number|null} Expected queue length, or null when unstable or invalid.
 */
export function expectedQueueLength({ arrivalsPerMin, avgServiceMin, bays }) {
  const wait = expectedWaitMmc({ arrivalsPerMin, avgServiceMin, bays });
  if (wait === null) {
    return null;
  }
  return arrivalsPerMin * wait;
}

/**
 * Infers the arrival rate (vehicles per minute) whose M/M/c expected queue length
 * matches vehiclesWaiting, using bisection on utilisation in [0, 0.9999].
 *
 * @param {{ vehiclesWaiting: number, avgServiceMin: number, bays: number }} params
 * @returns {number|null} Inferred arrival rate in vehicles/min, or null if invalid.
 */
export function inferArrivalRate({ vehiclesWaiting, avgServiceMin, bays }) {
  if (
    !Number.isInteger(bays) ||
    bays < 1 ||
    typeof vehiclesWaiting !== 'number' ||
    !Number.isFinite(vehiclesWaiting) ||
    vehiclesWaiting < 0 ||
    typeof avgServiceMin !== 'number' ||
    !Number.isFinite(avgServiceMin) ||
    avgServiceMin <= 0
  ) {
    return null;
  }

  if (vehiclesWaiting === 0) {
    return 0;
  }

  let low = 0;
  let high = 0.9999;

  // 60 bisection iterations give utilisation precision ~1e-18 (well within 1e-6).
  for (let i = 0; i < 60; i += 1) {
    const midRho = (low + high) / 2;
    const lambda = (midRho * bays) / avgServiceMin;
    const queueLen = expectedQueueLength({
      arrivalsPerMin: lambda,
      avgServiceMin,
      bays,
    });

    if (queueLen === null || queueLen > vehiclesWaiting) {
      high = midRho;
    } else {
      low = midRho;
    }
  }

  const rho = (low + high) / 2;
  return (rho * bays) / avgServiceMin;
}

/**
 * Estimates M/M/c wait time in minutes from an observed/simulated queue count.
 * Parameter order matches the baseline wait function so the two can be swapped.
 *
 * @param {number} vehiclesWaiting
 * @param {number} activeBays
 * @param {number} avgServiceMin
 * @returns {number|null} Expected wait in minutes, or null if inputs are invalid.
 */
export function estimateWaitMmcFromQueue(
  vehiclesWaiting,
  activeBays,
  avgServiceMin,
) {
  if (
    !Number.isInteger(activeBays) ||
    activeBays < 1 ||
    typeof vehiclesWaiting !== 'number' ||
    !Number.isFinite(vehiclesWaiting) ||
    vehiclesWaiting < 0 ||
    typeof avgServiceMin !== 'number' ||
    !Number.isFinite(avgServiceMin) ||
    avgServiceMin <= 0
  ) {
    return null;
  }

  if (vehiclesWaiting === 0) {
    return 0;
  }

  const arrivalsPerMin = inferArrivalRate({
    vehiclesWaiting,
    avgServiceMin,
    bays: activeBays,
  });

  if (arrivalsPerMin === null) {
    return null;
  }

  return expectedWaitMmc({
    arrivalsPerMin,
    avgServiceMin,
    bays: activeBays,
  });
}
