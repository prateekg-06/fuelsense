import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { cleanOverpassStations } from '../src/stations.js';

describe('stations cleaning', () => {
  it('uses own coordinates for nodes and center coordinates for ways and relations', () => {
    const elements = [
      {
        type: 'node',
        id: 101,
        lat: 28.6139,
        lon: 77.209,
        tags: {
          amenity: 'fuel',
          name: 'Central Pump',
          brand: 'IndianOil',
          opening_hours: '24/7',
        },
      },
      {
        type: 'way',
        id: 202,
        center: { lat: 28.62, lon: 77.215 },
        tags: {
          amenity: 'fuel',
          name: 'Highway Fuel',
        },
      },
      {
        type: 'relation',
        id: 303,
        center: { lat: 28.63, lon: 77.22 },
        tags: {
          amenity: 'fuel',
          name: 'Ring Road Station',
        },
      },
    ];

    const cleaned = cleanOverpassStations(elements);
    assert.equal(cleaned.length, 3);

    assert.deepEqual(cleaned[0], {
      id: 'node/101',
      name: 'Central Pump',
      latitude: 28.6139,
      longitude: 77.209,
      brand: 'IndianOil',
      openingHours: '24/7',
      tags: elements[0].tags,
    });

    assert.equal(cleaned[1].id, 'way/202');
    assert.equal(cleaned[1].latitude, 28.62);
    assert.equal(cleaned[1].longitude, 77.215);

    assert.equal(cleaned[2].id, 'relation/303');
    assert.equal(cleaned[2].latitude, 28.63);
    assert.equal(cleaned[2].longitude, 77.22);
  });

  it('falls back to brand and then "Unnamed fuel station" when name is missing', () => {
    const elements = [
      {
        type: 'node',
        id: 1,
        lat: 12.9716,
        lon: 77.5946,
        tags: { brand: 'Shell' },
      },
      {
        type: 'node',
        id: 2,
        lat: 12.972,
        lon: 77.595,
        tags: {},
      },
      {
        type: 'node',
        id: 3,
        lat: 12.973,
        lon: 77.596,
      },
    ];

    const cleaned = cleanOverpassStations(elements);
    assert.equal(cleaned.length, 3);
    assert.equal(cleaned[0].name, 'Shell');
    assert.equal(cleaned[0].brand, 'Shell');
    assert.equal(cleaned[1].name, 'Unnamed fuel station');
    assert.equal(cleaned[1].brand, null);
    assert.equal(cleaned[2].name, 'Unnamed fuel station');
  });

  it('removes duplicate stations and entries with missing or invalid coordinates', () => {
    const elements = [
      {
        type: 'node',
        id: 500,
        lat: 19.076,
        lon: 72.8777,
        tags: { name: 'First Copy' },
      },
      {
        type: 'node',
        id: 500,
        lat: 19.076,
        lon: 72.8777,
        tags: { name: 'Duplicate Copy' },
      },
      {
        type: 'way',
        id: 501,
        tags: { name: 'Missing Center' },
      },
      {
        type: 'node',
        id: 502,
        lat: 95,
        lon: 72.8777,
        tags: { name: 'Invalid Lat' },
      },
      {
        type: 'node',
        id: 503,
        lat: 19.076,
        lon: -181,
        tags: { name: 'Invalid Lon' },
      },
      {
        type: 'node',
        id: 504,
        lat: Number.NaN,
        lon: 72.8777,
        tags: { name: 'NaN Lat' },
      },
    ];

    const cleaned = cleanOverpassStations(elements);
    assert.equal(cleaned.length, 1);
    assert.equal(cleaned[0].id, 'node/500');
    assert.equal(cleaned[0].name, 'First Copy');
  });
});
