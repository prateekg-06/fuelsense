import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  erlangC,
  expectedWaitMmc,
  expectedQueueLength,
  inferArrivalRate,
  estimateWaitMmcFromQueue,
} from '../src/mmc.js';
import {
  calculateBaselineWaitTime,
  estimateWaitMin,
  estimateWait,
} from '../src/queue.js';

describe('mmc queue model', () => {
  it('computes exact known values for c=1, lambda=0.5, S=1', () => {
    const arrivalsPerMin = 0.5;
    const avgServiceMin = 1;
    const bays = 1;
    const a = arrivalsPerMin * avgServiceMin;

    assert.equal(a / bays, 0.5);
    assert.ok(Math.abs(erlangC(bays, a) - 0.5) < 1e-12);
    assert.ok(
      Math.abs(
        expectedWaitMmc({ arrivalsPerMin, avgServiceMin, bays }) - 1,
      ) < 1e-12,
    );
    assert.ok(
      Math.abs(
        expectedQueueLength({ arrivalsPerMin, avgServiceMin, bays }) - 0.5,
      ) < 1e-12,
    );
  });

  it('computes exact known values for c=2, lambda=1, S=1', () => {
    const arrivalsPerMin = 1;
    const avgServiceMin = 1;
    const bays = 2;
    const a = arrivalsPerMin * avgServiceMin;

    assert.ok(Math.abs(erlangC(bays, a) - 1 / 3) < 1e-12);
    assert.ok(
      Math.abs(
        expectedWaitMmc({ arrivalsPerMin, avgServiceMin, bays }) - 1 / 3,
      ) < 1e-12,
    );
  });

  it('returns null for unstable queues (rho >= 1)', () => {
    assert.equal(erlangC(2, 2), null);
    assert.equal(erlangC(2, 3), null);
    assert.equal(
      expectedWaitMmc({ arrivalsPerMin: 2, avgServiceMin: 1, bays: 2 }),
      null,
    );
    assert.equal(
      expectedWaitMmc({ arrivalsPerMin: 3, avgServiceMin: 1, bays: 2 }),
      null,
    );
    assert.equal(
      expectedQueueLength({ arrivalsPerMin: 2, avgServiceMin: 1, bays: 2 }),
      null,
    );
  });

  it('returns 0 when lambda is 0', () => {
    assert.equal(erlangC(2, 0), 0);
    assert.equal(
      expectedWaitMmc({ arrivalsPerMin: 0, avgServiceMin: 3, bays: 2 }),
      0,
    );
    assert.equal(
      expectedQueueLength({ arrivalsPerMin: 0, avgServiceMin: 3, bays: 2 }),
      0,
    );
  });

  it('gives a lower wait with more bays for the same lambda and service time', () => {
    const wait2Bays = expectedWaitMmc({
      arrivalsPerMin: 1.5,
      avgServiceMin: 1,
      bays: 2,
    });
    const wait3Bays = expectedWaitMmc({
      arrivalsPerMin: 1.5,
      avgServiceMin: 1,
      bays: 3,
    });
    assert.ok(wait2Bays !== null && wait3Bays !== null);
    assert.ok(wait3Bays < wait2Bays);
  });

  it('never returns a negative wait across a grid of valid inputs', () => {
    for (let bays = 1; bays <= 6; bays += 1) {
      for (const avgServiceMin of [1, 2, 4]) {
        for (const rho of [0, 0.1, 0.5, 0.85, 0.95]) {
          const arrivalsPerMin = (rho * bays) / avgServiceMin;
          const wait = expectedWaitMmc({ arrivalsPerMin, avgServiceMin, bays });
          assert.ok(wait !== null && wait >= 0);
        }
      }
    }
  });

  it('round-trips arrival rate through expectedQueueLength and inferArrivalRate', () => {
    const avgServiceMin = 3;
    const bays = 4;
    const originalLambda = 0.9;

    const queueLen = expectedQueueLength({
      arrivalsPerMin: originalLambda,
      avgServiceMin,
      bays,
    });
    const inferredLambda = inferArrivalRate({
      vehiclesWaiting: queueLen,
      avgServiceMin,
      bays,
    });

    assert.ok(inferredLambda !== null);
    assert.ok(Math.abs(inferredLambda - originalLambda) < 1e-5);
    assert.equal(
      inferArrivalRate({ vehiclesWaiting: 0, avgServiceMin, bays }),
      0,
    );
  });

  it('handles estimateWaitMmcFromQueue edge cases and monotonicity', () => {
    assert.equal(estimateWaitMmcFromQueue(5, 0, 3), null);
    assert.equal(estimateWaitMmcFromQueue(5, 2.5, 3), null);
    assert.equal(estimateWaitMmcFromQueue(5, 2, 0), null);
    assert.equal(estimateWaitMmcFromQueue(0, 3, 4), 0);

    const waitSmall = estimateWaitMmcFromQueue(2, 3, 4);
    const waitLarge = estimateWaitMmcFromQueue(8, 3, 4);
    assert.ok(waitSmall !== null && waitLarge !== null);
    assert.ok(waitLarge > waitSmall);
  });

  it('supports baseline and mmc models via estimateWait with mmc as default', () => {
    assert.equal(
      estimateWait(10, 2, 3, 'baseline'),
      calculateBaselineWaitTime(10, 2, 3),
    );
    assert.equal(estimateWait(10, 2, 3, 'baseline'), estimateWaitMin(10, 2, 3));
    assert.equal(
      estimateWait(10, 2, 3),
      estimateWaitMmcFromQueue(10, 2, 3),
    );
  });
});
