import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { simulateQueue } from '../simulator/queueSim.js';
import { generateScenario, CITY_SIZE_KM } from '../simulator/scenario.js';
import { expectedWaitMmc } from '../src/mmc.js';

describe('simulator core', () => {
  it('produces identical scenarios and queue simulations for the same seed', () => {
    const s1 = generateScenario('city-seed-42');
    const s2 = generateScenario('city-seed-42');
    assert.deepEqual(s1, s2);

    const q1 = simulateQueue({
      arrivalsPerMin: 0.8,
      avgServiceMin: 1,
      bays: 2,
      customers: 1000,
      seed: 'queue-seed-42',
    });
    const q2 = simulateQueue({
      arrivalsPerMin: 0.8,
      avgServiceMin: 1,
      bays: 2,
      customers: 1000,
      seed: 'queue-seed-42',
    });
    assert.deepEqual(q1, q2);
  });

  it('validates M/M/1 (lambda=0.5, S=1, 200000 customers) within 10% of 1.0 min', () => {
    const { averageWait } = simulateQueue({
      arrivalsPerMin: 0.5,
      avgServiceMin: 1,
      bays: 1,
      customers: 200000,
      seed: 'mm1-validation',
    });

    assert.ok(
      Math.abs(averageWait - 1.0) <= 0.1,
      `Expected ~1.0 min, got ${averageWait}`,
    );
  });

  it('validates M/M/2 (lambda=1.0, S=1, 300000 customers) within 15% of 0.333 min', () => {
    const expected = 1 / 3;
    const { averageWait } = simulateQueue({
      arrivalsPerMin: 1.0,
      avgServiceMin: 1,
      bays: 2,
      customers: 300000,
      seed: 'mm2-validation',
    });

    assert.ok(
      Math.abs(averageWait - expected) <= expected * 0.15,
      `Expected ~${expected.toFixed(4)} min, got ${averageWait}`,
    );
  });

  it('validates M/M/3 (lambda=2.1, S=1, 400000 customers) within 10% of expectedWaitMmc', () => {
    const expected = expectedWaitMmc({
      arrivalsPerMin: 2.1,
      avgServiceMin: 1,
      bays: 3,
    });
    const { averageWait } = simulateQueue({
      arrivalsPerMin: 2.1,
      avgServiceMin: 1,
      bays: 3,
      customers: 400000,
      seed: 'mm3-validation',
    });

    assert.ok(
      Math.abs(averageWait - expected) <= expected * 0.1,
      `Expected ~${expected.toFixed(4)} min, got ${averageWait}`,
    );
  });

  it('keeps all generated scenario fields, station positions, and ids within spec bounds', () => {
    for (let i = 0; i < 20; i += 1) {
      const scenario = generateScenario(`scenario-${i}`);
      assert.ok(scenario.driver.x >= 0 && scenario.driver.x <= CITY_SIZE_KM);
      assert.ok(scenario.driver.y >= 0 && scenario.driver.y <= CITY_SIZE_KM);
      assert.ok(scenario.stations.length >= 6 && scenario.stations.length <= 15);
      assert.ok(
        scenario.vehicle.mileage >= 8 && scenario.vehicle.mileage <= 25,
      );
      assert.ok(
        scenario.vehicle.remainingFuel >= 0.5 &&
          scenario.vehicle.remainingFuel <= 15,
      );
      assert.ok(
        Number.isInteger(scenario.hour) &&
          scenario.hour >= 0 &&
          scenario.hour <= 23,
      );

      const ids = new Set();
      for (const station of scenario.stations) {
        assert.ok(station.x >= 0 && station.x <= CITY_SIZE_KM);
        assert.ok(station.y >= 0 && station.y <= CITY_SIZE_KM);
        assert.ok(!ids.has(station.id));
        ids.add(station.id);
      }
    }
  });
});
