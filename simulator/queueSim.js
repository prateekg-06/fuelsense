import { createRng, exponential } from './rng.js';

/**
 * Runs a discrete-event simulation of an M/M/c first-come-first-served queue.
 * Discards the first 10% of customers as warm-up when computing averageWait.
 *
 * @param {{
 *   arrivalsPerMin: number,
 *   avgServiceMin: number,
 *   bays: number,
 *   customers: number,
 *   seed: number|string
 * }} params
 * @returns {{ waits: number[], averageWait: number }}
 */
export function simulateQueue({
  arrivalsPerMin,
  avgServiceMin,
  bays,
  customers,
  seed,
}) {
  if (arrivalsPerMin <= 0 || bays <= 0 || customers <= 0) {
    return {
      waits: new Array(Math.max(0, customers)).fill(0),
      averageWait: 0,
    };
  }

  const rng = createRng(seed);
  const bayFreeAt = new Array(bays).fill(0);
  const waits = new Array(customers);

  let arrivalTime = 0;
  const meanInterArrival = 1 / arrivalsPerMin;

  for (let i = 0; i < customers; i += 1) {
    arrivalTime += exponential(rng, meanInterArrival);

    let earliestBay = 0;
    let earliestFreeTime = bayFreeAt[0];
    for (let b = 1; b < bays; b += 1) {
      if (bayFreeAt[b] < earliestFreeTime) {
        earliestFreeTime = bayFreeAt[b];
        earliestBay = b;
      }
    }

    const serviceStart =
      arrivalTime > earliestFreeTime ? arrivalTime : earliestFreeTime;
    const wait = serviceStart - arrivalTime;
    const serviceTime = exponential(rng, avgServiceMin);
    bayFreeAt[earliestBay] = serviceStart + serviceTime;
    waits[i] = wait;
  }

  const warmupCount = Math.floor(customers * 0.1);
  let waitSum = 0;
  const measuredCount = customers - warmupCount;
  for (let i = warmupCount; i < customers; i += 1) {
    waitSum += waits[i];
  }

  return {
    waits,
    averageWait: measuredCount > 0 ? waitSum / measuredCount : 0,
  };
}
