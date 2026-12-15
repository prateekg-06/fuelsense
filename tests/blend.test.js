import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { blendQueueData } from '../src/blend.js';

describe('blend', () => {
  const simulated = {
    vehiclesWaiting: 4,
    activeBays: 3,
    averageServiceTime: 3,
  };

  it('returns simulated values unchanged with label Simulated when there are no reports', () => {
    const result = blendQueueData(simulated, []);
    assert.deepEqual(result, {
      vehiclesWaiting: 4,
      activeBays: 3,
      averageServiceTime: 3,
      label: 'Simulated',
      confidence: 'low',
      share: 0,
      reportsUsed: 0,
    });
  });

  it('gives blend in (15, 20) and label Recently reported for a 1-min-old report of 20 vs simulated 4', () => {
    const result = blendQueueData(simulated, [
      { ageMinutes: 1, vehiclesWaiting: 20, activeBays: 3 },
    ]);
    assert.ok(result.vehiclesWaiting > 15 && result.vehiclesWaiting < 20);
    assert.equal(result.label, 'Recently reported');
    assert.equal(result.confidence, 'medium');
    assert.equal(result.reportsUsed, 1);
  });

  it('ignores reports older than 120 minutes', () => {
    const result = blendQueueData(simulated, [
      { ageMinutes: 150, vehiclesWaiting: 40, activeBays: 5 },
    ]);
    assert.equal(result.vehiclesWaiting, 4);
    assert.equal(result.activeBays, 3);
    assert.equal(result.label, 'Simulated');
    assert.equal(result.reportsUsed, 0);
  });

  it('weights a fresh report saying 10 much more strongly than a 90-min-old report saying 30', () => {
    const result = blendQueueData(simulated, [
      { ageMinutes: 1, vehiclesWaiting: 10, activeBays: 3 },
      { ageMinutes: 90, vehiclesWaiting: 30, activeBays: 3 },
    ]);
    assert.ok(Math.abs(result.vehiclesWaiting - 10) < Math.abs(result.vehiclesWaiting - 30));
    assert.equal(result.reportsUsed, 2);
  });

  it('ignores invalid reports (non-numeric or out-of-range counts)', () => {
    const result = blendQueueData(simulated, [
      { ageMinutes: 5, vehiclesWaiting: -1, activeBays: 3 },
      { ageMinutes: 5, vehiclesWaiting: 61, activeBays: 3 },
      { ageMinutes: 5, vehiclesWaiting: '10', activeBays: 3 },
      { ageMinutes: 5, vehiclesWaiting: 10, activeBays: 0 },
      { ageMinutes: 5, vehiclesWaiting: 10, activeBays: 13 },
      { ageMinutes: Number.NaN, vehiclesWaiting: 10, activeBays: 3 },
    ]);
    assert.equal(result.reportsUsed, 0);
    assert.equal(result.label, 'Simulated');
  });

  it('gives confidence high when at least 2 usable reports are under 30 minutes old', () => {
    const result = blendQueueData(simulated, [
      { ageMinutes: 2, vehiclesWaiting: 8, activeBays: 4 },
      { ageMinutes: 5, vehiclesWaiting: 9, activeBays: 4 },
    ]);
    assert.equal(result.label, 'Recently reported');
    assert.equal(result.confidence, 'high');
    assert.equal(result.reportsUsed, 2);
  });

  it('is deterministic for identical inputs', () => {
    const reports = [
      { ageMinutes: -2, vehiclesWaiting: 6, activeBays: 2 },
      { ageMinutes: 20, vehiclesWaiting: 12, activeBays: 4 },
    ];
    assert.deepEqual(
      blendQueueData(simulated, reports),
      blendQueueData(simulated, reports),
    );
  });
});
