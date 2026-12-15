import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateTotalExpectedTime,
  rankStations,
  explainRecommendation,
} from '../src/ranking.js';

describe('ranking', () => {
  it('ranks the Station A/B/C spec example and recommends B even though A is nearest', () => {
    const stations = [
      {
        id: 'A',
        name: 'Station A',
        routeAvailable: true,
        feasible: true,
        roadDistanceKm: 3,
        travelTimeMinutes: 5,
        waitTimeMinutes: 15,
      },
      {
        id: 'B',
        name: 'Station B',
        routeAvailable: true,
        feasible: true,
        roadDistanceKm: 5,
        travelTimeMinutes: 8,
        waitTimeMinutes: 4,
      },
      {
        id: 'C',
        name: 'Station C',
        routeAvailable: true,
        feasible: true,
        roadDistanceKm: 8,
        travelTimeMinutes: 12,
        waitTimeMinutes: 1.5,
      },
    ];

    const ranked = rankStations(stations);
    assert.deepEqual(
      ranked.map((s) => s.id),
      ['B', 'C', 'A'],
    );
    assert.equal(ranked[0].totalTimeMinutes, 12);
    assert.equal(ranked[1].totalTimeMinutes, 13.5);
    assert.equal(ranked[2].totalTimeMinutes, 20);

    const explanation = explainRecommendation(ranked, stations);
    assert.ok(explanation.includes('Station B'));
    assert.ok(explanation.includes('Station A'));
    assert.ok(explanation.includes('8 min'));
    assert.ok(explanation.includes('4 min'));
    assert.ok(explanation.includes('12 min'));
    assert.ok(explanation.includes('20 min'));
  });

  it('never recommends an infeasible station even if it is the fastest', () => {
    const stations = [
      {
        id: 'fast-infeasible',
        name: 'Fast Unreachable Pump',
        routeAvailable: true,
        feasible: false,
        roadDistanceKm: 40,
        travelTimeMinutes: 2,
        waitTimeMinutes: 1,
      },
      {
        id: 'feasible-slower',
        name: 'Reachable Pump',
        routeAvailable: true,
        feasible: true,
        roadDistanceKm: 10,
        travelTimeMinutes: 10,
        waitTimeMinutes: 5,
      },
    ];

    const ranked = rankStations(stations);
    assert.equal(ranked.length, 1);
    assert.equal(ranked[0].id, 'feasible-slower');
  });

  it('skips stations without a route or without a wait time', () => {
    const stations = [
      {
        id: 'no-route',
        name: 'No Route',
        routeAvailable: false,
        feasible: true,
        roadDistanceKm: 2,
        travelTimeMinutes: null,
        waitTimeMinutes: 3,
      },
      {
        id: 'no-wait',
        name: 'No Wait',
        routeAvailable: true,
        feasible: true,
        roadDistanceKm: 3,
        travelTimeMinutes: 5,
        waitTimeMinutes: null,
      },
      {
        id: 'valid',
        name: 'Valid Station',
        routeAvailable: true,
        feasible: true,
        roadDistanceKm: 4,
        travelTimeMinutes: 6,
        waitTimeMinutes: 4,
      },
    ];

    const ranked = rankStations(stations);
    assert.deepEqual(
      ranked.map((s) => s.id),
      ['valid'],
    );
  });

  it('breaks ties by shorter road distance', () => {
    const stations = [
      {
        id: 'farther',
        name: 'Farther Station',
        routeAvailable: true,
        feasible: true,
        roadDistanceKm: 7,
        travelTimeMinutes: 8,
        waitTimeMinutes: 4,
      },
      {
        id: 'nearer',
        name: 'Nearer Station',
        routeAvailable: true,
        feasible: true,
        roadDistanceKm: 4,
        travelTimeMinutes: 7,
        waitTimeMinutes: 5,
      },
    ];

    const ranked = rankStations(stations);
    assert.deepEqual(
      ranked.map((s) => s.id),
      ['nearer', 'farther'],
    );
  });

  it('handles empty input and returns a no-station explanation', () => {
    assert.deepEqual(rankStations([]), []);
    assert.equal(
      explainRecommendation([]),
      'No fuel-feasible station was found.',
    );
    assert.equal(calculateTotalExpectedTime(null, 5), null);
    assert.equal(calculateTotalExpectedTime(5, null), null);
  });

  it('names the station data label in the explanation sentence', () => {
    const ranked = rankStations([
      {
        id: 'R',
        name: 'Reported Pump',
        routeAvailable: true,
        feasible: true,
        roadDistanceKm: 2,
        travelTimeMinutes: 4,
        waitTimeMinutes: 3,
        queueLabel: 'Recently reported',
      },
    ]);
    const sentence = explainRecommendation(ranked);
    assert.ok(sentence.includes('recently reported wait'));
  });
});
