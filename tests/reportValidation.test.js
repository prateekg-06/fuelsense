import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { validateQueueReport } from '../src/reportValidation.js';

describe('reportValidation', () => {
  it('accepts valid queue reports including boundary values', () => {
    assert.equal(
      validateQueueReport({
        stationId: 'node/123',
        vehiclesWaiting: 0,
        activeBays: 1,
      }),
      null,
    );
    assert.equal(
      validateQueueReport({
        stationId: 'way/456',
        vehiclesWaiting: 60,
        activeBays: 12,
      }),
      null,
    );
  });

  it('rejects empty or non-string stationId', () => {
    assert.ok(
      validateQueueReport({ stationId: '', vehiclesWaiting: 3, activeBays: 2 }),
    );
    assert.ok(
      validateQueueReport({
        stationId: '   ',
        vehiclesWaiting: 3,
        activeBays: 2,
      }),
    );
    assert.ok(
      validateQueueReport({
        stationId: null,
        vehiclesWaiting: 3,
        activeBays: 2,
      }),
    );
  });

  it('rejects invalid vehiclesWaiting values', () => {
    assert.ok(
      validateQueueReport({
        stationId: 'node/1',
        vehiclesWaiting: -1,
        activeBays: 2,
      }),
    );
    assert.ok(
      validateQueueReport({
        stationId: 'node/1',
        vehiclesWaiting: 61,
        activeBays: 2,
      }),
    );
    assert.ok(
      validateQueueReport({
        stationId: 'node/1',
        vehiclesWaiting: 2.5,
        activeBays: 2,
      }),
    );
  });

  it('rejects invalid activeBays values', () => {
    assert.ok(
      validateQueueReport({
        stationId: 'node/1',
        vehiclesWaiting: 3,
        activeBays: 0,
      }),
    );
    assert.ok(
      validateQueueReport({
        stationId: 'node/1',
        vehiclesWaiting: 3,
        activeBays: 13,
      }),
    );
    assert.ok(
      validateQueueReport({
        stationId: 'node/1',
        vehiclesWaiting: 3,
        activeBays: 2.5,
      }),
    );
  });
});
