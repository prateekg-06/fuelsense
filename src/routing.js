import { getCache, setCache } from './cache.js';

export const OSRM_BASE_URL = 'https://router.project-osrm.org';
export const MAX_STATIONS_FOR_ROUTING = 25;
export const ROUTING_CACHE_TTL_MS = 5 * 60 * 1000;

function toRadians(degrees) {
  return (degrees * Math.PI) / 180;
}

/**
 * Computes straight-line (Haversine) distance in kilometres between two points.
 * Used only to select the 25 closest stations before calling OSRM.
 * @param {number} lat1
 * @param {number} lon1
 * @param {number} lat2
 * @param {number} lon2
 * @returns {number}
 */
export function calculateStraightLineDistanceKm(lat1, lon1, lat2, lon2) {
  const earthRadiusKm = 6371;
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return earthRadiusKm * c;
}

/**
 * Fetches road distance (km) and travel duration (minutes) for up to the 25 closest
 * stations in a single OSRM table request. Caches results for 5 minutes.
 * @param {{ latitude: number, longitude: number }} userLocation
 * @param {Array<object>} stations
 * @param {{ fetchImpl?: typeof fetch }} [options]
 * @returns {Promise<Array<object>>}
 */
export async function fetchStationRoutes(userLocation, stations, options = {}) {
  if (!Array.isArray(stations) || stations.length === 0) {
    return [];
  }

  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  if (typeof fetchImpl !== 'function') {
    throw new Error('Routing service is unavailable in this environment.');
  }

  const closestStations = [...stations]
    .sort((a, b) => {
      const distA = calculateStraightLineDistanceKm(
        userLocation.latitude,
        userLocation.longitude,
        a.latitude,
        a.longitude,
      );
      const distB = calculateStraightLineDistanceKm(
        userLocation.latitude,
        userLocation.longitude,
        b.latitude,
        b.longitude,
      );
      return distA - distB;
    })
    .slice(0, MAX_STATIONS_FOR_ROUTING);

  const stationKey = closestStations.map((s) => s.id).join(',');
  const cacheKey = `fuelsense:osrm-table:${userLocation.latitude.toFixed(4)},${userLocation.longitude.toFixed(4)}:${stationKey}`;
  const cached = getCache(cacheKey);
  if (Array.isArray(cached)) {
    return cached;
  }

  const coordinates = [
    `${userLocation.longitude},${userLocation.latitude}`,
    ...closestStations.map((s) => `${s.longitude},${s.latitude}`),
  ].join(';');

  const destinations = closestStations.map((_, index) => index + 1).join(';');
  const url = `${OSRM_BASE_URL}/table/v1/driving/${coordinates}?sources=0&destinations=${destinations}&annotations=distance,duration`;

  let response;
  try {
    response = await fetchImpl(url);
  } catch {
    throw new Error(
      'Unable to reach the routing service. Please check your connection and try again.',
    );
  }

  if (!response.ok) {
    throw new Error(
      `Routing service returned an error (HTTP ${response.status}). Please try again shortly.`,
    );
  }

  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error('Routing service returned an unreadable response.');
  }

  if (data?.code !== 'Ok') {
    throw new Error(
      'Routing service could not compute routes for this location.',
    );
  }

  const distances = data.distances?.[0] ?? [];
  const durations = data.durations?.[0] ?? [];

  const routedStations = closestStations.map((station, index) => {
    const distanceMeters = distances[index];
    const durationSeconds = durations[index];
    const routeAvailable =
      typeof distanceMeters === 'number' &&
      Number.isFinite(distanceMeters) &&
      distanceMeters >= 0 &&
      typeof durationSeconds === 'number' &&
      Number.isFinite(durationSeconds) &&
      durationSeconds >= 0;

    return {
      ...station,
      routeAvailable,
      roadDistanceKm: routeAvailable ? distanceMeters / 1000 : null,
      travelTimeMinutes: routeAvailable ? durationSeconds / 60 : null,
    };
  });

  setCache(cacheKey, routedStations, ROUTING_CACHE_TTL_MS);
  return routedStations;
}

/**
 * Fetches the full road route geometry for a single station (recommended station).
 * Returns coordinates in [latitude, longitude] order expected by Leaflet.
 * @param {{ latitude: number, longitude: number }} userLocation
 * @param {{ latitude: number, longitude: number }} station
 * @param {{ fetchImpl?: typeof fetch }} [options]
 * @returns {Promise<Array<[number, number]>>}
 */
export async function fetchRouteGeometry(userLocation, station, options = {}) {
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  if (typeof fetchImpl !== 'function') {
    throw new Error('Routing service is unavailable in this environment.');
  }

  const url = `${OSRM_BASE_URL}/route/v1/driving/${userLocation.longitude},${userLocation.latitude};${station.longitude},${station.latitude}?overview=full&geometries=geojson`;

  let response;
  try {
    response = await fetchImpl(url);
  } catch {
    throw new Error(
      'Unable to reach the routing service for the route line. Please try again.',
    );
  }

  if (!response.ok) {
    throw new Error(
      `Routing service returned an error (HTTP ${response.status}) while fetching the route line.`,
    );
  }

  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error('Routing service returned an unreadable route line.');
  }

  const coordinates = data?.routes?.[0]?.geometry?.coordinates;
  if (data?.code !== 'Ok' || !Array.isArray(coordinates)) {
    throw new Error('No route line was returned for the recommended station.');
  }

  return coordinates.map(([lon, lat]) => [lat, lon]);
}
