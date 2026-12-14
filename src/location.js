export const LOCATION_TIMEOUT_MS = 10000;

export const LOCATION_ERROR_CODES = {
  PERMISSION_DENIED: 'PERMISSION_DENIED',
  POSITION_UNAVAILABLE: 'POSITION_UNAVAILABLE',
  TIMEOUT: 'TIMEOUT',
  UNSUPPORTED: 'UNSUPPORTED',
  INVALID_COORDINATES: 'INVALID_COORDINATES',
};

/**
 * Error thrown when browser geolocation fails or returns invalid coordinates.
 */
export class LocationError extends Error {
  /**
   * @param {string} code - One of LOCATION_ERROR_CODES.
   * @param {string} message - Human-readable error message.
   */
  constructor(code, message) {
    super(message);
    this.name = 'LocationError';
    this.code = code;
  }
}

function isValidCoordinates(latitude, longitude) {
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
 * Requests the user's current coordinates from the browser Geolocation API.
 * Never substitutes a guessed location.
 * @param {{ geolocation?: Geolocation, timeout?: number, enableHighAccuracy?: boolean }} [options]
 * @returns {Promise<{ latitude: number, longitude: number, accuracy: number|null }>}
 */
export function getCurrentLocation(options = {}) {
  const geolocation =
    options.geolocation ?? globalThis.navigator?.geolocation;

  if (
    !geolocation ||
    typeof geolocation.getCurrentPosition !== 'function'
  ) {
    return Promise.reject(
      new LocationError(
        LOCATION_ERROR_CODES.UNSUPPORTED,
        'Geolocation is not supported by your browser.',
      ),
    );
  }

  const timeout = options.timeout ?? LOCATION_TIMEOUT_MS;
  const enableHighAccuracy = options.enableHighAccuracy ?? true;

  return new Promise((resolve, reject) => {
    geolocation.getCurrentPosition(
      (position) => {
        const latitude = position?.coords?.latitude;
        const longitude = position?.coords?.longitude;

        if (!isValidCoordinates(latitude, longitude)) {
          reject(
            new LocationError(
              LOCATION_ERROR_CODES.INVALID_COORDINATES,
              'Received invalid location coordinates from your device.',
            ),
          );
          return;
        }

        resolve({
          latitude,
          longitude,
          accuracy:
            typeof position?.coords?.accuracy === 'number' &&
            Number.isFinite(position.coords.accuracy)
              ? position.coords.accuracy
              : null,
        });
      },
      (error) => {
        const code = error?.code;
        if (code === 1) {
          reject(
            new LocationError(
              LOCATION_ERROR_CODES.PERMISSION_DENIED,
              'Location permission was denied. Please allow location access and retry.',
            ),
          );
          return;
        }
        if (code === 3) {
          reject(
            new LocationError(
              LOCATION_ERROR_CODES.TIMEOUT,
              'Location request timed out after 10 seconds. Please try again.',
            ),
          );
          return;
        }
        reject(
          new LocationError(
            LOCATION_ERROR_CODES.POSITION_UNAVAILABLE,
            'Your current location is unavailable. Please check device location settings and try again.',
          ),
        );
      },
      {
        enableHighAccuracy,
        timeout,
        maximumAge: 0,
      },
    );
  });
}
