# FuelSense

FuelSense is a fuel-aware, queue-aware fuel station recommender for petrol and diesel vehicles. Instead of simply picking the nearest petrol pump, it filters out stations your vehicle cannot safely reach and recommends the reachable station with the lowest total expected time (road travel time plus queue wait time), along with a plain-sentence explanation.

> **Important:** Queue data is **simulated**, not live. Every queue figure in the app is generated deterministically from station IDs and time-of-day demand factors and is explicitly labelled as simulated.

No Google Maps and no paid APIs are used: FuelSense relies solely on OpenStreetMap, Leaflet, the Overpass API, the OSRM public routing server, and the browser Geolocation API, built with plain HTML, CSS, and ES modules with zero npm dependencies.

## How it works

1. **Location (`src/location.js`)** — Requests your current coordinates from the browser Geolocation API (10-second timeout; never substitutes a guessed location).
2. **Station discovery (`src/stations.js`, `src/cache.js`)** — Queries Overpass for `amenity=fuel` nodes, ways, and relations within 5 km (retrying once at 10 km if none are found), cleans and deduplicates entries, and caches results for 10 minutes.
3. **Road routing (`src/routing.js`)** — Sends a single OSRM table request for up to the 25 closest stations to get real road distance (km) and travel duration (minutes), cached for 5 minutes. Fetches the full route geometry only for the recommended station.
4. **Fuel feasibility (`src/feasibility.js`)** — Computes `remaining range = mileage × remaining fuel` and `safe range = remaining range × safety factor` (default `0.8`). Stations beyond the safe range are never recommended.
5. **Simulated queue (`src/queue.js`)** — Deterministically generates active bays (2–6), average service time (2–5 min), time-of-day demand, and baseline wait time `(vehicles waiting / active bays) × average service time`, along with an observation timestamp and confidence label.
6. **Ranking & explanation (`src/ranking.js`)** — Drops stations without a route, without a wait time, or outside safe range; sorts by lowest total expected time (breaking ties by shorter road distance); and produces a one-sentence explanation comparing the winner against the nearest reachable station when different.

## How to run it

1. Run unit tests (Node's built-in test runner):

   ```bash
   npm test
   ```

2. Start the static web server on port 8080 (with caching disabled):

   ```bash
   npm start
   ```

3. Open `http://localhost:8080` in your browser and **allow location access** when prompted.
4. Enter your vehicle mileage (km/l), remaining fuel (litres), and an optional safety factor (defaults to `0.8`), then click **Find best station**.

See [docs/MANUAL_TESTS.md](docs/MANUAL_TESTS.md) for the manual browser test checklist.

## Project layout

```text
.
├── .devcontainer/
│   └── devcontainer.json   # Node 20 dev container forwarding port 8080
├── .github/
│   └── copilot-instructions.md
├── docs/
│   ├── MANUAL_TESTS.md     # Manual browser test checklist
│   └── SPEC.md             # Full project specification
├── src/
│   ├── cache.js            # Safe localStorage TTL cache
│   ├── feasibility.js      # Pure range and fuel feasibility logic
│   ├── location.js         # Browser Geolocation API wrapper
│   ├── main.js             # UI wiring, Leaflet map, and full flow
│   ├── queue.js            # Pure deterministic simulated queue model
│   ├── ranking.js          # Pure station ranking and explanation
│   ├── routing.js          # OSRM table and route geometry client
│   └── stations.js         # Overpass API client and station cleaner
├── tests/
│   ├── feasibility.test.js
│   ├── queue.test.js
│   ├── ranking.test.js
│   └── stations.test.js
├── index.html
├── styles.css
└── package.json
```

## Known limitations

- **Queue data is simulated**, not live; it does not reflect real-time station queues.
- **OpenStreetMap data** can be incomplete or outdated (missing stations, names, brands, or opening hours).
- **OSRM public server** provides no live traffic data.
- **Mileage and range** are approximations, and the default `0.8` safety factor is an assumption.
- **Public Overpass and OSRM servers** have usage and rate limits.

## Later phases

1. Replace the baseline wait-time formula with an M/M/c queue model (Erlang C).
2. Run an agent-based simulation comparing FuelSense against a "nearest feasible station" baseline and report average time saved.
3. Add optional crowdsourced queue reports with free sign-in, blended with simulated data using confidence that decays with age.
4. Deploy the static site.
