import { getCache, setCache } from './cache.js';

export const OVERPASS_ENDPOINT = 'https://overpass-api.de/api/interpreter';
export const DEFAULT_RADIUS_METERS = 5000;
export const STATIONS_CACHE_TTL_MS = 10 * 60 * 1000;

function isValidCoordinate(latitude, longitude) {
  return (
    typeof latitude === 'number' &&
    Number.isFinite(latitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    typeof longitude === 'number' &&
    Number.isFinite(longitude) &&
    longitude >= -180 &&
    longitude <= 180
  );
}

/**
 * Cleans raw Overpass API elements into normalized station records.
 * Independent of the network so it can be unit tested directly.
 * @param {Array<object>} elements - Overpass API elements array.
 * @returns {Array<{
 *   id: string,
 *   name: string,
 *   latitude: number,
 *   longitude: number,
 *   brand: string|null,
 *   openingHours: string|null,
 *   tags: object
 * }>}
 */
export function cleanOverpassStations(elements) {
  if (!Array.isArray(elements)) {
    return [];
  }

  const seenIds = new Set();
  const stations = [];

  for (const element of elements) {
    if (!element || typeof element !== 'object') {
      continue;
    }
    if (!element.type || element.id === undefined || element.id === null) {
      continue;
    }

    const id = `${element.type}/${element.id}`;
    if (seenIds.has(id)) {
      continue;
    }

    let latitude;
    let longitude;
    if (element.type === 'node') {
      latitude = element.lat;
      longitude = element.lon;
    } else if (element.type === 'way' || element.type === 'relation') {
      latitude = element.center?.lat;
      longitude = element.center?.lon;
    } else {
      continue;
    }

    if (!isValidCoordinate(latitude, longitude)) {
      continue;
    }

    seenIds.add(id);

    const tags =
      element.tags && typeof element.tags === 'object' ? element.tags : {};
    const brand =
      typeof tags.brand === 'string' && tags.brand.trim()
        ? tags.brand.trim()
        : null;
    const name =
      typeof tags.name === 'string' && tags.name.trim()
        ? tags.name.trim()
        : brand || 'Unnamed fuel station';
    const openingHours =
      typeof tags.opening_hours === 'string' && tags.opening_hours.trim()
        ? tags.opening_hours.trim()
        : null;

    stations.push({
      id,
      name,
      latitude,
      longitude,
      brand,
      openingHours,
      tags,
    });
  }

  return stations;
}

/**
 * Builds an Overpass QL query for amenity=fuel nodes, ways, and relations.
 * @param {number} latitude
 * @param {number} longitude
 * @param {number} radiusMeters
 * @returns {string}
 */
export function buildOverpassQuery(latitude, longitude, radiusMeters) {
  return `[out:json][timeout:25];
(
  node["amenity"="fuel"](around:${radiusMeters},${latitude},${longitude});
  way["amenity"="fuel"](around:${radiusMeters},${latitude},${longitude});
  relation["amenity"="fuel"](around:${radiusMeters},${latitude},${longitude});
);
out center;`;
}

async function queryOverpass(latitude, longitude, radiusMeters, fetchImpl) {
  if (typeof fetchImpl !== 'function') {
    throw new Error('Station service is unavailable in this environment.');
  }

  const query = buildOverpassQuery(latitude, longitude, radiusMeters);
  let response;
  try {
    response = await fetchImpl(OVERPASS_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      },
      body: `data=${encodeURIComponent(query)}`,
    });
  } catch {
    throw new Error(
      'Unable to reach the station service. Please check your connection and try again.',
    );
  }

  if (!response.ok) {
    throw new Error(
      `Station service returned an error (HTTP ${response.status}). Please try again shortly.`,
    );
  }

  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error('Station service returned an unreadable response.');
  }

  return cleanOverpassStations(data?.elements);
}

/**
 * Fetches nearby fuel stations from Overpass, retrying once with double radius if none found.
 * Caches results for 10 minutes.
 * @param {number} latitude
 * @param {number} longitude
 * @param {{ radiusMeters?: number, fetchImpl?: typeof fetch }} [options]
 * @returns {Promise<Array<object>>}
 */
export async function fetchNearbyStations(latitude, longitude, options = {}) {
  const radiusMeters = options.radiusMeters ?? DEFAULT_RADIUS_METERS;
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const cacheKey = `fuelsense:stations:${latitude.toFixed(3)},${longitude.toFixed(3)}:${radiusMeters}`;

  const cached = getCache(cacheKey);
  if (Array.isArray(cached)) {
    return cached;
  }

  let stations = await queryOverpass(latitude, longitude, radiusMeters, fetchImpl);
  if (stations.length === 0) {
    stations = await queryOverpass(
      latitude,
      longitude,
      radiusMeters * 2,
      fetchImpl,
    );
  }

  setCache(cacheKey, stations, STATIONS_CACHE_TTL_MS);
  return stations;
}
