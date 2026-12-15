/**
 * Validates a crowdsourced queue report submission.
 * @param {{ stationId: string, vehiclesWaiting: number, activeBays: number }} input
 * @returns {string|null} Error message, or null when valid.
 */
export function validateQueueReport({ stationId, vehiclesWaiting, activeBays }) {
  if (typeof stationId !== 'string' || stationId.trim().length === 0) {
    return 'Please select a fuel station.';
  }

  if (
    typeof vehiclesWaiting !== 'number' ||
    !Number.isInteger(vehiclesWaiting) ||
    vehiclesWaiting < 0 ||
    vehiclesWaiting > 60
  ) {
    return 'Vehicles waiting must be a whole number from 0 to 60.';
  }

  if (
    typeof activeBays !== 'number' ||
    !Number.isInteger(activeBays) ||
    activeBays < 1 ||
    activeBays > 12
  ) {
    return 'Active bays must be a whole number from 1 to 12.';
  }

  return null;
}
