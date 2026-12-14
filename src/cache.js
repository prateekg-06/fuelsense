/**
 * Safely returns localStorage when available, or null in non-browser/restricted environments.
 * @returns {Storage|null}
 */
function getStorage() {
  try {
    if (typeof globalThis.localStorage === 'undefined') {
      return null;
    }
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

/**
 * Reads a cached value by key if it exists and has not expired.
 * @param {string} key
 * @returns {*|null} Cached value, or null if missing, expired, or unavailable.
 */
export function getCache(key) {
  const storage = getStorage();
  if (!storage) {
    return null;
  }

  try {
    const raw = storage.getItem(key);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      typeof parsed.expiresAt !== 'number' ||
      Date.now() > parsed.expiresAt
    ) {
      storage.removeItem(key);
      return null;
    }
    return parsed.value;
  } catch {
    return null;
  }
}

/**
 * Stores a value in localStorage with a time-to-live in milliseconds.
 * @param {string} key
 * @param {*} value
 * @param {number} ttlMs
 * @returns {boolean} True if stored successfully, false otherwise.
 */
export function setCache(key, value, ttlMs) {
  const storage = getStorage();
  if (!storage || typeof ttlMs !== 'number' || !Number.isFinite(ttlMs) || ttlMs <= 0) {
    return false;
  }

  try {
    const payload = JSON.stringify({
      value,
      expiresAt: Date.now() + ttlMs,
    });
    storage.setItem(key, payload);
    return true;
  } catch {
    return false;
  }
}

/**
 * Removes a key from localStorage safely.
 * @param {string} key
 */
export function removeCache(key) {
  const storage = getStorage();
  if (!storage) {
    return;
  }
  try {
    storage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
}
