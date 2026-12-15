# FuelSense Simulation Results

## Parameters

- **Scenarios:** 10000
- **Seed:** 1
- **Road detour factor:** 1.3x straight-line distance
- **Average city speed:** 30 km/h
- **Hidden arrival-rate noise range:** 0.7x to 1.3x inferred rate
- **Scenarios with no feasible station:** 57 (0.57%, excluded from time comparison)

## Strategy Comparison

| Strategy | Unreachable Picks (%) | Mean Realised Total Time (min) | 90th Percentile Realised Wait (min) |
| --- | ---: | ---: | ---: |
| Nearest (ignores fuel) | 0.57% | 18.29 | 27.52 |
| Nearest Feasible | 0.00% | 18.29 | 27.52 |
| FuelSense (M/M/c) | 0.00% | 15.78 | 16.68 |

## FuelSense vs Nearest Feasible (Paired Comparison)

- **Feasible scenarios compared:** 9943
- **Mean time saved:** 2.510 min (13.72%)
- **95% confidence interval:** [2.198, 2.822] min

## M/M/c Simulator Validation

| Case | Analytical Wait (min) | Simulated Wait (min) | Difference (%) |
| --- | ---: | ---: | ---: |
| M/M/1 (λ=0.5, S=1, c=1, 200k) | 1.0000 | 1.0015 | 0.15% |
| M/M/2 (λ=1.0, S=1, c=2, 300k) | 0.3333 | 0.3338 | 0.14% |
| M/M/3 (λ=2.1, S=1, c=3, 400k) | 0.5470 | 0.5509 | 0.70% |

## How to read this

This evaluation uses a synthetic 20 km by 20 km city, and station queues are generated from the same M/M/c model family with random arrival-rate noise (0.7x to 1.3x). Therefore, these gains demonstrate the internal consistency and decision logic of the FuelSense ranking engine rather than predicting real-world time savings. No real-world station, traffic, or queue data was used.
