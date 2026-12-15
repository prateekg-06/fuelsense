import { writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_SAFETY_FACTOR, isStationFeasible } from '../src/feasibility.js';
import { expectedWaitMmc } from '../src/mmc.js';
import { simulateQueue } from './queueSim.js';
import { createRng, randomInt } from './rng.js';
import {
  AVERAGE_CITY_SPEED_KMH,
  DETOUR_FACTOR,
  generateScenario,
} from './scenario.js';
import { fuelsense, nearest, nearestFeasible } from './strategies.js';

const CUSTOMERS_PER_STATION_SIM = 400;

function parseArgs(argv) {
  let scenarios = 10000;
  let seed = 1;

  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--scenarios' && argv[i + 1] !== undefined) {
      const parsed = Number(argv[i + 1]);
      if (Number.isInteger(parsed) && parsed > 0) {
        scenarios = parsed;
      }
      i += 1;
    } else if (argv[i] === '--seed' && argv[i + 1] !== undefined) {
      const parsed = Number(argv[i + 1]);
      seed = Number.isFinite(parsed) ? parsed : argv[i + 1];
      i += 1;
    }
  }

  return { scenarios, seed };
}

function mean(values) {
  if (values.length === 0) {
    return 0;
  }
  let sum = 0;
  for (const value of values) {
    sum += value;
  }
  return sum / values.length;
}

function percentile(values, p) {
  if (values.length === 0) {
    return 0;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.max(0, Math.min(sorted.length - 1, index))];
}

function standardError(values) {
  if (values.length <= 1) {
    return 0;
  }
  const avg = mean(values);
  let sumSq = 0;
  for (const value of values) {
    const diff = value - avg;
    sumSq += diff * diff;
  }
  const variance = sumSq / (values.length - 1);
  return Math.sqrt(variance / values.length);
}

function runMmcValidation() {
  const cases = [
    {
      label: 'M/M/1 (λ=0.5, S=1, c=1, 200k)',
      arrivalsPerMin: 0.5,
      avgServiceMin: 1,
      bays: 1,
      customers: 200000,
      seed: 'mm1-validation',
    },
    {
      label: 'M/M/2 (λ=1.0, S=1, c=2, 300k)',
      arrivalsPerMin: 1.0,
      avgServiceMin: 1,
      bays: 2,
      customers: 300000,
      seed: 'mm2-validation',
    },
    {
      label: 'M/M/3 (λ=2.1, S=1, c=3, 400k)',
      arrivalsPerMin: 2.1,
      avgServiceMin: 1,
      bays: 3,
      customers: 400000,
      seed: 'mm3-validation',
    },
  ];

  return cases.map((testCase) => {
    const analytical = expectedWaitMmc({
      arrivalsPerMin: testCase.arrivalsPerMin,
      avgServiceMin: testCase.avgServiceMin,
      bays: testCase.bays,
    });
    const { averageWait } = simulateQueue(testCase);
    const errorPct =
      analytical > 0 ? (Math.abs(averageWait - analytical) / analytical) * 100 : 0;
    return {
      ...testCase,
      analytical,
      simulated: averageWait,
      errorPct,
    };
  });
}

function main() {
  const { scenarios, seed } = parseArgs(process.argv.slice(2));

  const strategyDefs = [
    { key: 'nearest', label: 'Nearest (ignores fuel)', fn: nearest },
    {
      key: 'nearestFeasible',
      label: 'Nearest Feasible',
      fn: nearestFeasible,
    },
    { key: 'fuelsense', label: 'FuelSense (M/M/c)', fn: fuelsense },
  ];

  const stats = {};
  for (const def of strategyDefs) {
    stats[def.key] = {
      label: def.label,
      picks: 0,
      unreachable: 0,
      totalTimes: [],
      waits: [],
    };
  }

  let noFeasibleScenarios = 0;
  const pairedDiffs = [];
  const nearestFeasibleTotalsInPaired = [];

  for (let i = 0; i < scenarios; i += 1) {
    const scenarioSeed = `${seed}:${i}`;
    const scenario = generateScenario(scenarioSeed);

    const realisedWaits = new Map();
    for (const station of scenario.stations) {
      const stationSimSeed = `${scenarioSeed}:${station.id}`;
      const { waits } = simulateQueue({
        arrivalsPerMin: station.hiddenTrueArrivalRate,
        avgServiceMin: station.queueSnapshot.averageServiceTime,
        bays: station.queueSnapshot.activeBays,
        customers: CUSTOMERS_PER_STATION_SIM,
        seed: stationSimSeed,
      });
      const warmup = Math.floor(CUSTOMERS_PER_STATION_SIM * 0.1);
      const pickRng = createRng(`${stationSimSeed}:pick`);
      const customerIndex = randomInt(
        pickRng,
        warmup,
        CUSTOMERS_PER_STATION_SIM - 1,
      );
      realisedWaits.set(station.id, waits[customerIndex]);
    }

    const hasFeasible = scenario.stations.some((station) =>
      isStationFeasible(
        station.roadDistanceKm,
        scenario.vehicle.mileage,
        scenario.vehicle.remainingFuel,
        DEFAULT_SAFETY_FACTOR,
      ),
    );
    if (!hasFeasible) {
      noFeasibleScenarios += 1;
    }

    const scenarioTotalByStrategy = {};

    for (const def of strategyDefs) {
      const chosen = def.fn(scenario.stations, scenario.vehicle);
      if (!chosen) {
        continue;
      }

      const entry = stats[def.key];
      entry.picks += 1;

      const reachable = isStationFeasible(
        chosen.roadDistanceKm,
        scenario.vehicle.mileage,
        scenario.vehicle.remainingFuel,
        DEFAULT_SAFETY_FACTOR,
      );

      if (!reachable) {
        entry.unreachable += 1;
        continue;
      }

      const realisedWait = realisedWaits.get(chosen.id) ?? 0;
      const totalTime = chosen.travelTimeMinutes + realisedWait;
      entry.waits.push(realisedWait);
      entry.totalTimes.push(totalTime);
      scenarioTotalByStrategy[def.key] = totalTime;
    }

    if (
      hasFeasible &&
      scenarioTotalByStrategy.nearestFeasible !== undefined &&
      scenarioTotalByStrategy.fuelsense !== undefined
    ) {
      const nfTotal = scenarioTotalByStrategy.nearestFeasible;
      const fsTotal = scenarioTotalByStrategy.fuelsense;
      pairedDiffs.push(nfTotal - fsTotal);
      nearestFeasibleTotalsInPaired.push(nfTotal);
    }
  }

  const noFeasiblePct = (noFeasibleScenarios / scenarios) * 100;
  const meanSaved = mean(pairedDiffs);
  const nfMeanPaired = mean(nearestFeasibleTotalsInPaired);
  const percentSaved = nfMeanPaired > 0 ? (meanSaved / nfMeanPaired) * 100 : 0;
  const seSaved = standardError(pairedDiffs);
  const ciLow = meanSaved - 1.96 * seSaved;
  const ciHigh = meanSaved + 1.96 * seSaved;

  const validations = runMmcValidation();

  const lines = [
    '# FuelSense Simulation Results',
    '',
    '## Parameters',
    '',
    `- **Scenarios:** ${scenarios}`,
    `- **Seed:** ${seed}`,
    `- **Road detour factor:** ${DETOUR_FACTOR}x straight-line distance`,
    `- **Average city speed:** ${AVERAGE_CITY_SPEED_KMH} km/h`,
    '- **Hidden arrival-rate noise range:** 0.7x to 1.3x inferred rate',
    `- **Scenarios with no feasible station:** ${noFeasibleScenarios} (${noFeasiblePct.toFixed(2)}%, excluded from time comparison)`,
    '',
    '## Strategy Comparison',
    '',
    '| Strategy | Unreachable Picks (%) | Mean Realised Total Time (min) | 90th Percentile Realised Wait (min) |',
    '| --- | ---: | ---: | ---: |',
  ];

  for (const def of strategyDefs) {
    const entry = stats[def.key];
    const unreachablePct =
      entry.picks > 0 ? (entry.unreachable / entry.picks) * 100 : 0;
    const meanTotal = mean(entry.totalTimes);
    const p90Wait = percentile(entry.waits, 90);
    lines.push(
      `| ${entry.label} | ${unreachablePct.toFixed(2)}% | ${meanTotal.toFixed(2)} | ${p90Wait.toFixed(2)} |`,
    );
  }

  lines.push(
    '',
    '## FuelSense vs Nearest Feasible (Paired Comparison)',
    '',
    `- **Feasible scenarios compared:** ${pairedDiffs.length}`,
    `- **Mean time saved:** ${meanSaved.toFixed(3)} min (${percentSaved.toFixed(2)}%)`,
    `- **95% confidence interval:** [${ciLow.toFixed(3)}, ${ciHigh.toFixed(3)}] min`,
    '',
    '## M/M/c Simulator Validation',
    '',
    '| Case | Analytical Wait (min) | Simulated Wait (min) | Difference (%) |',
    '| --- | ---: | ---: | ---: |',
  );

  for (const v of validations) {
    lines.push(
      `| ${v.label} | ${v.analytical.toFixed(4)} | ${v.simulated.toFixed(4)} | ${v.errorPct.toFixed(2)}% |`,
    );
  }

  lines.push(
    '',
    '## How to read this',
    '',
    'This evaluation uses a synthetic 20 km by 20 km city, and station queues are generated from the same M/M/c model family with random arrival-rate noise (0.7x to 1.3x). Therefore, these gains demonstrate the internal consistency and decision logic of the FuelSense ranking engine rather than predicting real-world time savings. No real-world station, traffic, or queue data was used.',
    '',
  );

  const __dirname = dirname(fileURLToPath(import.meta.url));
  const outPath = resolve(__dirname, '..', 'docs', 'RESULTS.md');
  writeFileSync(outPath, lines.join('\n'), 'utf8');

  console.log(`Wrote ${outPath}`);
  console.log(
    `Nearest unreachable: ${((stats.nearest.unreachable / stats.nearest.picks) * 100).toFixed(2)}%`,
  );
  console.log(
    `FuelSense vs Nearest Feasible: ${meanSaved.toFixed(3)} min saved (${percentSaved.toFixed(2)}%), 95% CI [${ciLow.toFixed(3)}, ${ciHigh.toFixed(3)}]`,
  );
}

main();
