# FuelSense specification

Put this file at `docs/SPEC.md`. It describes what to build. It contains no code.

## Goal

A web app. The user opens it, location is detected, nearby fuel stations appear on a map, and the app recommends the best fuel-feasible station using simulated queue data, with an explanation. It is not just "nearest petrol pump": the nearest station may have a long queue, or may be unreachable with the fuel left.

## Inputs

| Input | Source |
| --- | --- |
| User location | Browser Geolocation API |
| Nearby fuel stations | OpenStreetMap through the Overpass API (tag amenity=fuel) |
| Road distance and travel time | OSRM public server |
| Vehicle mileage (km per litre) | User form |
| Remaining fuel (litres) | User form |
| Safety factor (optional, default 0.8) | User form |
| Vehicles waiting, active bays, average service time | Simulated by the app |

Scope: petrol and diesel vehicles only. No fuel-type selection. No vehicle-model input. No manual location entry.

## Modules

### Location (src/location.js)

Gets coordinates from the browser. Fails with a distinct, readable error for: permission denied, position unavailable, timeout, unsupported browser, invalid coordinates (latitude outside -90 to 90, or longitude outside -180 to 180). Timeout is 10 seconds. If permission is denied, show a clear message and a retry button. Never substitute a guessed location.

### Stations (src/stations.js)

Queries Overpass for nodes, ways and relations tagged amenity=fuel within a radius of the user (default 5 km), returning each element's center point for ways and relations. Cleans the result into a list of stations with: id (type plus OSM id), name, latitude, longitude, brand, opening hours, tags. Name falls back to brand, then to "Unnamed fuel station". Removes duplicates and entries with missing or invalid coordinates. If nothing is found, retries once with double the radius. Caches results for 10 minutes. Missing fuel-type tags must not be treated as confirmed availability. The cleaning step must be a separate exported function so it can be tested without the network.

### Routing (src/routing.js)

Uses the OSRM table endpoint with ONE request for all stations (user as the only source, all stations as destinations), asking for distance and duration. Considers only the 25 stations closest by straight-line distance. Converts metres to kilometres and seconds to minutes. If OSRM returns no value for a station, that station is marked as having no route; a distance is never invented. A separate function fetches the full route line for ONE station (used only for the recommended station) and returns coordinates in the order the map library expects. Caches table results for 5 minutes. Network and service errors produce a clear message.

### Fuel feasibility (src/feasibility.js, pure)

- Remaining range = mileage x remaining fuel.
- Safe range = remaining range x safety factor (default 0.8).
- Fuel required for a station = road distance / mileage.
- A station is feasible only if road distance is less than or equal to the safe range.
- Input validation returns a message or nothing: mileage must be a number above 0 and at most 100; remaining fuel must be a number from 0 to 200; the safety factor must be from 0.1 to 1.

Example: mileage 15, fuel 3 L: range 45 km, safe range 36 km. A 40 km station is rejected. A 30 km station is accepted.

### Simulated queue (src/queue.js, pure)

Generates queue data for a station deterministically: the same station at the same hour always gives the same result. Use a hash of the station id to seed a random number generator.

- Active bays: whole number from 2 to 6, depends only on the station.
- Average service time: whole number of minutes from 2 to 5, depends only on the station.
- Base load per station: 2 to 12.
- Vehicles waiting = base load x time-of-day factor x a small per-hour variation of 0.8 to 1.2, rounded, never below 0.
- Time-of-day factor by local hour: 7 to 10 is 1.6; 11 to 16 is 1.0; 17 to 20 is 1.8; 21 to 23 is 0.6; 0 to 6 is 0.2.
- Each record is labelled with source "simulated", an observation time, and a confidence. Observations older than 30 minutes get confidence "very low".

Wait time (baseline) = (vehicles waiting / active bays) x average service time. If active bays is 0 or missing, wait is unavailable (not zero). Keep this formula in one function with a comment saying it is a baseline to be replaced later.

Examples: 10 waiting, 2 bays, 3 min gives 15 min. 3 waiting, 3 bays, 4 min gives 4 min. 1 waiting, 2 bays, 3 min gives 1.5 min.

### Wait model: M/M/c (src/mmc.js, pure)

Models random arrivals ($\lambda$), random service times ($S$), and $c$ identical first-come-first-served bays using an M/M/c queue, while keeping the baseline formula in `src/queue.js` for comparison (`estimateWait(..., 'baseline')`).

- `erlangC(c, a)`: probability an arriving vehicle waits (numerically stable recurrence; returns `0` when $a = 0$, `null` when $\rho = a / c \ge 1$ or inputs are invalid).
- `expectedWaitMmc({ arrivalsPerMin, avgServiceMin, bays })`: expected queue wait time before service starts, $\text{ErlangC} \times S / (c - a)$ (`null` when unstable or invalid).
- `expectedQueueLength({ arrivalsPerMin, avgServiceMin, bays })`: expected number of vehicles waiting, $\lambda \times \text{expectedWaitMmc}$ (Little's law).
- `inferArrivalRate({ vehiclesWaiting, avgServiceMin, bays })`: bisects utilisation $\rho \in [0, 0.9999]$ to find $\lambda$ matching `vehiclesWaiting` (returns `0` when `vehiclesWaiting` is `0`, `null` if invalid).
- `estimateWaitMmcFromQueue(vehiclesWaiting, activeBays, avgServiceMin)`: infers $\lambda$ and returns `expectedWaitMmc`, matching the baseline function's parameter order.

### Ranking (src/ranking.js, pure)

Total expected time = travel time + wait time (unavailable if either is unavailable). Each station evaluated by the app carries: route available, feasible, road distance in km, travel time in minutes, wait time in minutes. Ranking drops stations with no route, not feasible, or no wait time; computes totals; sorts by lowest total, with ties going to the shorter road distance. Returns the sorted list.

An explanation function returns one plain sentence: the recommended station's travel time, simulated wait and total, and, when a different reachable station is nearer, what that nearest station would have cost in total. If there is no recommendation it says no fuel-feasible station was found.

Example: Station A (travel 5, wait 15), Station B (travel 8, wait 4), Station C (travel 12, wait 1.5). Totals: A 20, B 12, C 13.5. B is recommended even though A is nearest.

## Interface

- A map (OpenStreetMap tiles, Leaflet) showing the user and all stations.
- A form: mileage, remaining fuel, optional safety factor, and a "Find best station" button disabled until stations are loaded.
- A recommendation card: station name, the explanation sentence, road distance, travel time, fuel needed against fuel available, simulated queue (vehicles and bays), and queue confidence.
- A comparison table of all stations: name, road km, travel min, vehicles waiting, bays, wait min, total min, feasible. The recommended row is highlighted. Infeasible stations are greyed out with the reason "Not reachable with remaining fuel"; stations with no route say "No route found".
- The recommended station is highlighted on the map and its route line is drawn.
- A visible "Simulated queue data" badge next to every queue figure.
- A footer: queue data is simulated; OpenStreetMap data may be incomplete; OSRM gives no live traffic; map data from OpenStreetMap contributors.
- Responsive layout that works on a phone.

## Failure cases that need explicit messages

Location permission denied; location unavailable or timed out; no stations nearby; station service error; routing service error; no route to a station; invalid form input; no station reachable with the remaining fuel; reachable stations exist but wait times are unavailable.

## Tests required

- Feasibility: the 15 km/l and 3 L example; zero fuel; distance exactly equal to the safe range (feasible) and just above it (not feasible); fuel required; valid and invalid inputs.
- Queue: the three wait examples; zero bays gives unavailable; same station and hour gives identical results; bays and service time stay in range; the time-of-day factors; evening rush queue larger than the middle of the night for many stations; old observations get "very low" confidence.
- Ranking: the A/B/C example; an infeasible station is never recommended even if fastest; stations without a route or a wait are skipped; tie broken by distance; empty input; the explanation names the winner and the nearest station.
- Stations cleaning: nodes use their own coordinates and ways use the center; unnamed fallback; duplicates and invalid coordinates removed.

## Known limitations (state them in the README)

Queue data is simulated. OpenStreetMap data can be incomplete or outdated. OSRM public server has no live traffic. Mileage and range are approximations and the 0.8 safety factor is an assumption. Public Overpass and OSRM servers have usage limits.

## Later phases (not now)

1. Replace the baseline wait formula with an M/M/c queue model (Erlang C).
2. Agent-based simulation comparing this engine with "nearest feasible station", reporting average time saved.
3. Optional crowdsourced queue reports with free sign-in, blended with simulated data using confidence that decays with age.
4. Deploy the static site.
