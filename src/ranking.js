/**
 * Computes total expected time (travel + wait) in minutes.
 * Returns null when either component is unavailable.
 * @param {number|null|undefined} travelTimeMinutes
 * @param {number|null|undefined} waitTimeMinutes
 * @returns {number|null} Total expected time in minutes, or null if unavailable.
 */
export function calculateTotalExpectedTime(travelTimeMinutes, waitTimeMinutes) {
  if (
    typeof travelTimeMinutes !== 'number' ||
    !Number.isFinite(travelTimeMinutes) ||
    travelTimeMinutes < 0 ||
    typeof waitTimeMinutes !== 'number' ||
    !Number.isFinite(waitTimeMinutes) ||
    waitTimeMinutes < 0
  ) {
    return null;
  }
  return travelTimeMinutes + waitTimeMinutes;
}

/**
 * Filters out unreachable, infeasible, or incomplete stations, computes totals,
 * and sorts by lowest total expected time (ties broken by shorter road distance).
 * @param {Array<object>} stations
 * @returns {Array<object>} Sorted list of ranked stations with totalTimeMinutes.
 */
export function rankStations(stations) {
  if (!Array.isArray(stations) || stations.length === 0) {
    return [];
  }

  const eligible = [];
  for (const station of stations) {
    if (!station || !station.routeAvailable || !station.feasible) {
      continue;
    }
    if (
      typeof station.roadDistanceKm !== 'number' ||
      !Number.isFinite(station.roadDistanceKm) ||
      station.roadDistanceKm < 0
    ) {
      continue;
    }
    const totalTimeMinutes = calculateTotalExpectedTime(
      station.travelTimeMinutes,
      station.waitTimeMinutes,
    );
    if (totalTimeMinutes === null) {
      continue;
    }
    eligible.push({
      ...station,
      totalTimeMinutes,
    });
  }

  eligible.sort((a, b) => {
    if (a.totalTimeMinutes !== b.totalTimeMinutes) {
      return a.totalTimeMinutes - b.totalTimeMinutes;
    }
    return a.roadDistanceKm - b.roadDistanceKm;
  });

  return eligible;
}

function formatMinutes(value) {
  return Number.isInteger(value) ? String(value) : String(Number(value.toFixed(1)));
}

function isSameStation(a, b) {
  if (a.id !== undefined && b.id !== undefined) {
    return a.id === b.id;
  }
  return a.name === b.name;
}

/**
 * Returns one plain sentence explaining the recommendation.
 * @param {Array<object>} rankedStations - Sorted output from rankStations.
 * @param {Array<object>} [allStations=rankedStations] - Optional full station list to find nearer reachable stations.
 * @returns {string} Plain-sentence explanation.
 */
export function explainRecommendation(
  rankedStations,
  allStations = rankedStations,
) {
  if (!Array.isArray(rankedStations) || rankedStations.length === 0) {
    return 'No fuel-feasible station was found.';
  }

  const winner = rankedStations[0];
  const travel = formatMinutes(winner.travelTimeMinutes);
  const wait = formatMinutes(winner.waitTimeMinutes);
  const total = formatMinutes(winner.totalTimeMinutes);
  const dataLabel = (winner.queueLabel || 'Simulated').toLowerCase();

  const candidates = Array.isArray(allStations) ? allStations : rankedStations;
  let nearestReachable = null;

  for (const station of candidates) {
    if (!station || !station.routeAvailable || !station.feasible) {
      continue;
    }
    if (
      typeof station.roadDistanceKm !== 'number' ||
      !Number.isFinite(station.roadDistanceKm)
    ) {
      continue;
    }
    const candidateTotal =
      typeof station.totalTimeMinutes === 'number' &&
      Number.isFinite(station.totalTimeMinutes)
        ? station.totalTimeMinutes
        : calculateTotalExpectedTime(
            station.travelTimeMinutes,
            station.waitTimeMinutes,
          );
    if (candidateTotal === null) {
      continue;
    }
    if (
      nearestReachable === null ||
      station.roadDistanceKm < nearestReachable.roadDistanceKm
    ) {
      nearestReachable = { ...station, totalTimeMinutes: candidateTotal };
    }
  }

  if (
    nearestReachable &&
    !isSameStation(nearestReachable, winner) &&
    nearestReachable.roadDistanceKm < winner.roadDistanceKm
  ) {
    const nearestTotal = formatMinutes(nearestReachable.totalTimeMinutes);
    return `${winner.name} is recommended (${travel} min travel + ${wait} min ${dataLabel} wait = ${total} min total), beating the nearest reachable station, ${nearestReachable.name} (${nearestTotal} min total).`;
  }

  return `${winner.name} is recommended (${travel} min travel + ${wait} min ${dataLabel} wait = ${total} min total).`;
}
