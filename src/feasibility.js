/**
 * Default conservative multiplier applied to remaining range.
 */
export const DEFAULT_SAFETY_FACTOR = 0.8;

/**
 * Calculates total remaining range in kilometres.
 * @param {number} mileage - Vehicle mileage in km per litre.
 * @param {number} remainingFuel - Remaining fuel in litres.
 * @returns {number} Remaining range in km.
 */
export function calculateRemainingRange(mileage, remainingFuel) {
  return mileage * remainingFuel;
}

/**
 * Calculates safe reachable range in kilometres after applying the safety factor.
 * @param {number} mileage - Vehicle mileage in km per litre.
 * @param {number} remainingFuel - Remaining fuel in litres.
 * @param {number} [safetyFactor=DEFAULT_SAFETY_FACTOR] - Safety factor (0.1 to 1).
 * @returns {number} Safe range in km.
 */
export function calculateSafeRange(
  mileage,
  remainingFuel,
  safetyFactor = DEFAULT_SAFETY_FACTOR,
) {
  return calculateRemainingRange(mileage, remainingFuel) * safetyFactor;
}

/**
 * Calculates fuel required in litres to travel a given road distance.
 * @param {number} roadDistanceKm - Road distance in km.
 * @param {number} mileage - Vehicle mileage in km per litre.
 * @returns {number|null} Fuel required in litres, or null if inputs are invalid.
 */
export function calculateFuelRequired(roadDistanceKm, mileage) {
  if (
    typeof roadDistanceKm !== 'number' ||
    !Number.isFinite(roadDistanceKm) ||
    roadDistanceKm < 0 ||
    typeof mileage !== 'number' ||
    !Number.isFinite(mileage) ||
    mileage <= 0
  ) {
    return null;
  }
  return roadDistanceKm / mileage;
}

/**
 * Determines whether a station at roadDistanceKm is reachable within the safe range.
 * @param {number} roadDistanceKm - Road distance in km.
 * @param {number} mileage - Vehicle mileage in km per litre.
 * @param {number} remainingFuel - Remaining fuel in litres.
 * @param {number} [safetyFactor=DEFAULT_SAFETY_FACTOR] - Safety factor (0.1 to 1).
 * @returns {boolean} True if feasible, false otherwise.
 */
export function isStationFeasible(
  roadDistanceKm,
  mileage,
  remainingFuel,
  safetyFactor = DEFAULT_SAFETY_FACTOR,
) {
  if (
    typeof roadDistanceKm !== 'number' ||
    !Number.isFinite(roadDistanceKm) ||
    roadDistanceKm < 0 ||
    validateFeasibilityInput({ mileage, remainingFuel, safetyFactor }) !== null
  ) {
    return false;
  }
  const safeRange = calculateSafeRange(mileage, remainingFuel, safetyFactor);
  return roadDistanceKm <= safeRange;
}

/**
 * Validates feasibility form inputs.
 * @param {{ mileage: number, remainingFuel: number, safetyFactor?: number }} input
 * @returns {string|null} An error message, or null when all inputs are valid.
 */
export function validateFeasibilityInput({
  mileage,
  remainingFuel,
  safetyFactor = DEFAULT_SAFETY_FACTOR,
}) {
  if (
    typeof mileage !== 'number' ||
    !Number.isFinite(mileage) ||
    mileage <= 0 ||
    mileage > 100
  ) {
    return 'Mileage must be a number above 0 and at most 100 km/l.';
  }

  if (
    typeof remainingFuel !== 'number' ||
    !Number.isFinite(remainingFuel) ||
    remainingFuel < 0 ||
    remainingFuel > 200
  ) {
    return 'Remaining fuel must be a number from 0 to 200 litres.';
  }

  if (
    typeof safetyFactor !== 'number' ||
    !Number.isFinite(safetyFactor) ||
    safetyFactor < 0.1 ||
    safetyFactor > 1
  ) {
    return 'Safety factor must be a number from 0.1 to 1.';
  }

  return null;
}
