export const SIMULATED_WEIGHT = 0.25;
export const HALF_LIFE_MINUTES = 15;
export const MAX_REPORT_AGE_MINUTES = 120;

function isValidReport(report) {
  if (!report || typeof report !== 'object') {
    return false;
  }
  const { ageMinutes, vehiclesWaiting, activeBays } = report;
  if (
    typeof ageMinutes !== 'number' ||
    !Number.isFinite(ageMinutes) ||
    ageMinutes > MAX_REPORT_AGE_MINUTES
  ) {
    return false;
  }
  if (
    typeof vehiclesWaiting !== 'number' ||
    !Number.isInteger(vehiclesWaiting) ||
    vehiclesWaiting < 0 ||
    vehiclesWaiting > 60
  ) {
    return false;
  }
  if (
    typeof activeBays !== 'number' ||
    !Number.isInteger(activeBays) ||
    activeBays < 1 ||
    activeBays > 12
  ) {
    return false;
  }
  return true;
}

/**
 * Blends recent crowdsourced queue reports with a simulated queue estimate
 * using exponential age decay (15-minute half-life). Pure and deterministic;
 * does not read the system clock.
 *
 * @param {{ vehiclesWaiting: number, activeBays: number, averageServiceTime: number }} simulated
 * @param {Array<{ ageMinutes: number, vehiclesWaiting: number, activeBays: number }>} [reports=[]]
 * @returns {{
 *   vehiclesWaiting: number,
 *   activeBays: number,
 *   averageServiceTime: number,
 *   label: 'Simulated'|'Mixed'|'Recently reported',
 *   confidence: 'low'|'medium'|'high',
 *   share: number,
 *   reportsUsed: number
 * }}
 */
export function blendQueueData(simulated, reports = []) {
  const usable = Array.isArray(reports) ? reports.filter(isValidReport) : [];

  if (usable.length === 0) {
    return {
      vehiclesWaiting: simulated.vehiclesWaiting,
      activeBays: simulated.activeBays,
      averageServiceTime: simulated.averageServiceTime,
      label: 'Simulated',
      confidence: 'low',
      share: 0,
      reportsUsed: 0,
    };
  }

  let sumWeights = 0;
  let weightedWaiting = 0;
  let weightedBays = 0;
  let freshUnder30Count = 0;

  for (const report of usable) {
    const effectiveAge = Math.max(0, report.ageMinutes);
    const weight = Math.pow(0.5, effectiveAge / HALF_LIFE_MINUTES);
    sumWeights += weight;
    weightedWaiting += weight * report.vehiclesWaiting;
    weightedBays += weight * report.activeBays;
    if (effectiveAge < 30) {
      freshUnder30Count += 1;
    }
  }

  const totalWeight = SIMULATED_WEIGHT + sumWeights;
  const vehiclesWaiting =
    (SIMULATED_WEIGHT * simulated.vehiclesWaiting + weightedWaiting) /
    totalWeight;
  const activeBays = Math.max(
    1,
    Math.round(
      (SIMULATED_WEIGHT * simulated.activeBays + weightedBays) / totalWeight,
    ),
  );
  const share = sumWeights / totalWeight;

  let label;
  if (share >= 0.7) {
    label = 'Recently reported';
  } else if (share >= 0.2) {
    label = 'Mixed';
  } else {
    label = 'Simulated';
  }

  let confidence;
  if (label === 'Simulated') {
    confidence = 'low';
  } else if (label === 'Recently reported') {
    confidence = freshUnder30Count >= 2 ? 'high' : 'medium';
  } else {
    confidence = 'medium';
  }

  return {
    vehiclesWaiting,
    activeBays,
    averageServiceTime: simulated.averageServiceTime,
    label,
    confidence,
    share,
    reportsUsed: usable.length,
  };
}
