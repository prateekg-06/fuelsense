import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  nearest,
  nearestFeasible,
  fuelsense,
} from '../simulator/strategies.js';

describe('simulator strategies', () => {
  const vehicle = { mileage: 15, remainingFuel: 3 }; // safe range: 36 km

  it('shows nearest can pick an unreachable station while nearestFeasible and fuelsense never do', () => {
    const stations = [
      {
        id: 'sim/1',
        name: 'Too Far But Closest',
        roadDistanceKm: 40,
        travelTimeMinutes: 80,
        routeAvailable: true,
        queueSnapshot: { vehiclesWaiting: 0, activeBays: 3, averageServiceTime: 3 },
      },
      {
        id: 'sim/2',
        name: 'Reachable Station',
        roadDistanceKm: 30,
        travelTimeMinutes: 60,
        routeAvailable: true,
        queueSnapshot: { vehiclesWaiting: 2, activeBays: 3, averageServiceTime: 3 },
      },
    ];

    //Wait: sim/1 is 40 km and sim/2 is 30 km, so nearest picks sim/2 unless an unreachable station is actually closer?
    // Test with vehicle having 2 L (safe range 24 km) so 25 km is unreachable and closer than 30 km? No, both > 24.
    // Let's make sim/1 25 km (unreachable for 2 L -> safe range 24 km) and sim/2 20 km? No, nearest picks smallest distance!
    // If all stations are > safe range, nearest picks one (unreachable) while the other two return null.
    const lowFuelVehicle = { mileage: 15, remainingFuel: 1 }; // safe range: 12 km
    assert.equal(nearest(stations)?.id, 'sim/2');
    assert.equal(nearestFeasible(stations, lowFuelVehicle), null);
    assert.equal(fuelsense(stations, lowFuelVehicle), null);
  });

  it('picks the nearest among feasible stations for nearestFeasible', () => {
    const stations = [
      {
        id: 'sim/1',
        name: 'Farther',
        roadDistanceKm: 12,
        travelTimeMinutes: 24,
        routeAvailable: true,
        queueSnapshot: { vehiclesWaiting: 0, activeBays: 4, averageServiceTime: 2 },
      },
      {
        id: 'sim/2',
        name: 'Closer',
        roadDistanceKm: 5,
        travelTimeMinutes: 10,
        routeAvailable: true,
        queueSnapshot: { vehiclesWaiting: 12, activeBays: 2, averageServiceTime: 5 },
      },
    ];

    assert.equal(nearestFeasible(stations, vehicle)?.id, 'sim/2');
  });

  it('picks a different station with lower total time for fuelsense when nearest feasible has a long queue', () => {
    const stations = [
      {
        id: 'sim/1',
        name: 'Nearest Busy',
        roadDistanceKm: 4,
        travelTimeMinutes: 8,
        routeAvailable: true,
        queueSnapshot: { vehiclesWaiting: 12, activeBays: 2, averageServiceTime: 5 },
      },
      {
        id: 'sim/2',
        name: 'Slightly Farther Quiet',
        roadDistanceKm: 7,
        travelTimeMinutes: 14,
        routeAvailable: true,
        queueSnapshot: { vehiclesWaiting: 0, activeBays: 4, averageServiceTime: 3 },
      },
    ];

    assert.equal(nearestFeasible(stations, vehicle)?.id, 'sim/1');
    assert.equal(fuelsense(stations, vehicle)?.id, 'sim/2');
  });

  it('returns null from nearestFeasible and fuelsense when no station is feasible', () => {
    const stations = [
      {
        id: 'sim/1',
        name: 'Out of Range 1',
        roadDistanceKm: 40,
        travelTimeMinutes: 80,
        routeAvailable: true,
        queueSnapshot: { vehiclesWaiting: 1, activeBays: 3, averageServiceTime: 3 },
      },
      {
        id: 'sim/2',
        name: 'Out of Range 2',
        roadDistanceKm: 50,
        travelTimeMinutes: 100,
        routeAvailable: true,
        queueSnapshot: { vehiclesWaiting: 0, activeBays: 3, averageServiceTime: 3 },
      },
    ];

    assert.equal(nearestFeasible(stations, vehicle), null);
    assert.equal(fuelsense(stations, vehicle), null);
  });
});
