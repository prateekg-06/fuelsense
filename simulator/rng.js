import { hashString, createSeededRandom } from '../src/queue.js';

export { hashString, createSeededRandom as seededRandom };

/**
 * Creates a seeded PRNG from a numeric or string seed.
 * @param {number|string} seed
 * @returns {() => number}
 */
export function createRng(seed) {
  const numericSeed = typeof seed === 'number' ? seed : hashString(seed);
  return createSeededRandom(numericSeed);
}

/**
 * Returns a uniform random number in [min, max).
 * @param {() => number} rng
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
export function uniform(rng, min, max) {
  return min + rng() * (max - min);
}

/**
 * Returns a random integer in [min, max] (inclusive).
 * @param {() => number} rng
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
export function randomInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

/**
 * Returns an exponential random sample with the given mean.
 * @param {() => number} rng
 * @param {number} mean
 * @returns {number}
 */
export function exponential(rng, mean) {
  return -mean * Math.log(1 - rng());
}

/**
 * Picks one item uniformly from a non-empty list.
 * @template T
 * @param {() => number} rng
 * @param {Array<T>} list
 * @returns {T|undefined}
 */
export function pickOne(rng, list) {
  if (!Array.isArray(list) || list.length === 0) {
    return undefined;
  }
  return list[Math.floor(rng() * list.length)];
}
