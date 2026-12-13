import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SAFETY_FACTOR,
  calculateRemainingRange,
  calculateSafeRange,
  calculateFuelRequired,
  isStationFeasible,
  validateFeasibilityInput,
} from '../src/feasibility.js';

describe('feasibility', () => {
  it('exports DEFAULT_SAFETY_FACTOR as 0.8', () => {
    assert.equal(DEFAULT_SAFETY_FACTOR, 0.8);
  });

  it('handles the spec example: mileage 15, fuel 3 L -> range 45 km, safe range 36 km', () => {
    assert.equal(calculateRemainingRange(15, 3), 45);
    assert.equal(calculateSafeRange(15, 3), 36);
    assert.equal(isStationFeasible(40, 15, 3), false);
    assert.equal(isStationFeasible(30, 15, 3), true);
  });

  it('handles zero fuel: range is 0 and only 0 km distance is feasible', () => {
    assert.equal(calculateRemainingRange(15, 0), 0);
    assert.equal(calculateSafeRange(15, 0), 0);
    assert.equal(isStationFeasible(0, 15, 0), true);
    assert.equal(isStationFeasible(0.1, 15, 0), false);
  });

  it('treats distance exactly equal to safe range as feasible and just above as not feasible', () => {
    const safeRange = calculateSafeRange(15, 3); // 36 km
    assert.equal(isStationFeasible(safeRange, 15, 3), true);
    assert.equal(isStationFeasible(safeRange + 0.001, 15, 3), false);
  });

  it('calculates fuel required for a given road distance and mileage', () => {
    assert.equal(calculateFuelRequired(30, 15), 2);
    assert.equal(calculateFuelRequired(0, 15), 0);
    assert.equal(calculateFuelRequired(10, 0), null);
    assert.equal(calculateFuelRequired(-5, 15), null);
  });

  it('validates valid inputs and rejects invalid inputs with clear messages', () => {
    assert.equal(
      validateFeasibilityInput({ mileage: 15, remainingFuel: 3 }),
      null,
    );
    assert.equal(
      validateFeasibilityInput({ mileage: 100, remainingFuel: 200, safetyFactor: 1 }),
      null,
    );
    assert.equal(
      validateFeasibilityInput({ mileage: 0.1, remainingFuel: 0, safetyFactor: 0.1 }),
      null,
    );

    // Invalid mileage
    assert.ok(validateFeasibilityInput({ mileage: 0, remainingFuel: 3 }));
    assert.ok(validateFeasibilityInput({ mileage: -5, remainingFuel: 3 }));
    assert.ok(validateFeasibilityInput({ mileage: 100.1, remainingFuel: 3 }));
    assert.ok(validateFeasibilityInput({ mileage: Number.NaN, remainingFuel: 3 }));

    // Invalid remaining fuel
    assert.ok(validateFeasibilityInput({ mileage: 15, remainingFuel: -0.1 }));
    assert.ok(validateFeasibilityInput({ mileage: 15, remainingFuel: 200.1 }));
    assert.ok(validateFeasibilityInput({ mileage: 15, remainingFuel: '3' }));

    // Invalid safety factor
    assert.ok(validateFeasibilityInput({ mileage: 15, remainingFuel: 3, safetyFactor: 0.09 }));
    assert.ok(validateFeasibilityInput({ mileage: 15, remainingFuel: 3, safetyFactor: 1.01 }));
    assert.ok(validateFeasibilityInput({ mileage: 15, remainingFuel: 3, safetyFactor: null }));
  });
});
