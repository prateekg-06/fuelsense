import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  hashString,
  createSeededRandom,
  getTimeOfDayFactor,
  calculateBaselineWaitTime,
  getQueueConfidence,
  simulateQueue,
} from '../src/queue.js';

describe('queue', () => {
  it('computes the three baseline wait-time examples from the spec', () => {
    assert.equal(calculateBaselineWaitTime(10, 2, 3), 15);
    assert.equal(calculateBaselineWaitTime(3, 3, 4), 4);
    assert.equal(calculateBaselineWaitTime(1, 2, 3), 1.5);
  });

  it('returns null (unavailable) when active bays is zero or missing', () => {
    assert.equal(calculateBaselineWaitTime(10, 0, 3), null);
    assert.equal(calculateBaselineWaitTime(10, null, 3), null);
    assert.equal(calculateBaselineWaitTime(10, undefined, 3), null);
    assert.equal(calculateBaselineWaitTime(10, -1, 3), null);
  });

  it('produces deterministic hash and PRNG sequences', () => {
    assert.equal(hashString('node/12345'), hashString('node/12345'));
    assert.notEqual(hashString('node/12345'), hashString('node/12346'));

    const rngA = createSeededRandom(hashString('station-1'));
    const rngB = createSeededRandom(hashString('station-1'));
    assert.deepEqual(
      [rngA(), rngA(), rngA()],
      [rngB(), rngB(), rngB()],
    );
  });

  it('gives identical results for the same station at the same hour', () => {
    const t1 = new Date(2026, 5, 10, 18, 5, 0);
    const t2 = new Date(2026, 5, 10, 18, 45, 0);
    const q1 = simulateQueue('way/98765', t1);
    const q2 = simulateQueue('way/98765', t2);

    assert.equal(q1.source, 'simulated');
    assert.equal(q1.vehiclesWaiting, q2.vehiclesWaiting);
    assert.equal(q1.activeBays, q2.activeBays);
    assert.equal(q1.averageServiceTime, q2.averageServiceTime);
    assert.equal(q1.waitMinutes, q2.waitMinutes);
  });

  it('keeps active bays in [2, 6] and average service time in [2, 5]', () => {
    const sampleTime = new Date(2026, 5, 10, 12, 0, 0);
    for (let i = 0; i < 100; i += 1) {
      const q = simulateQueue(`station-${i}`, sampleTime);
      assert.ok(Number.isInteger(q.activeBays));
      assert.ok(q.activeBays >= 2 && q.activeBays <= 6);
      assert.ok(Number.isInteger(q.averageServiceTime));
      assert.ok(q.averageServiceTime >= 2 && q.averageServiceTime <= 5);
      assert.ok(q.vehiclesWaiting >= 0);
    }
  });

  it('returns the spec time-of-day factors for all hour brackets', () => {
    assert.equal(getTimeOfDayFactor(0), 0.2);
    assert.equal(getTimeOfDayFactor(6), 0.2);
    assert.equal(getTimeOfDayFactor(7), 1.6);
    assert.equal(getTimeOfDayFactor(10), 1.6);
    assert.equal(getTimeOfDayFactor(11), 1.0);
    assert.equal(getTimeOfDayFactor(16), 1.0);
    assert.equal(getTimeOfDayFactor(17), 1.8);
    assert.equal(getTimeOfDayFactor(20), 1.8);
    assert.equal(getTimeOfDayFactor(21), 0.6);
    assert.equal(getTimeOfDayFactor(23), 0.6);
  });

  it('produces larger evening rush queues than middle-of-the-night queues across many stations', () => {
    const eveningRush = new Date(2026, 5, 10, 18, 0, 0);
    const middleOfNight = new Date(2026, 5, 10, 3, 0, 0);

    let eveningTotal = 0;
    let nightTotal = 0;
    for (let i = 0; i < 50; i += 1) {
      const id = `station-rush-${i}`;
      eveningTotal += simulateQueue(id, eveningRush).vehiclesWaiting;
      nightTotal += simulateQueue(id, middleOfNight).vehiclesWaiting;
    }

    assert.ok(eveningTotal > nightTotal);
  });

  it('marks observations older than 30 minutes as "very low" confidence', () => {
    const now = new Date('2026-06-10T12:00:00.000Z');
    const fresh = new Date('2026-06-10T11:30:00.000Z'); // exactly 30 min old
    const stale = new Date('2026-06-10T11:29:00.000Z'); // 31 min old

    assert.equal(getQueueConfidence(fresh, now), 'medium');
    assert.equal(getQueueConfidence(stale, now), 'very low');
  });
});
