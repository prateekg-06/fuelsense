# Copilot instructions for FuelSense

Put this file at `.github/copilot-instructions.md`. Copilot reads it automatically.

FuelSense recommends the best fuel station for a driver: one the vehicle can actually reach, with the lowest total time (travel time plus queue wait). The full requirements are in `docs/SPEC.md`. The build prompts are in `docs/COPILOT_PROMPTS.md`.

## Hard rules (never break these)

1. No Google Maps, no Google billing, no paid APIs.
2. Location comes only from the browser Geolocation API. No manual location entry.
3. Map tiles: OpenStreetMap, shown with Leaflet. Stations: Overpass API. Routing: OSRM public server.
4. Queue data is SIMULATED. Every place that shows queue data must say "Simulated". Never present it as live.
5. Petrol and diesel only. Do not ask for fuel type or vehicle model.
6. Plain HTML, CSS and JavaScript with ES modules. No frameworks and no build tools.
7. No machine learning in version 1.
8. Never recommend a station the vehicle cannot reach, even if it is the fastest.
9. Never invent a distance or a wait time. If a route or queue value is unavailable, mark that station unavailable.
10. Escape all OpenStreetMap text (station names) before putting it into innerHTML.
11. Do not add npm dependencies. Use Node's built-in test runner.
12. The Supabase JavaScript client may be loaded from the jsDelivr CDN at an exact pinned version (never `latest`), and a database may be used only for crowdsourced queue reports.
13. Never store the user's location or coordinates; store only the station id, the queue counts, and a timestamp.
14. Never use or commit the Supabase `service_role` key.
15. If crowdsourced reports are unavailable, the app must fall back to simulated data and say so.

## Architecture

- Pure logic (no browser, no network, unit tested): `src/feasibility.js`, `src/queue.js`, `src/ranking.js`.
- Browser and network code: `src/location.js`, `src/stations.js`, `src/routing.js`, `src/cache.js`.
- Interface: `index.html`, `styles.css`, `src/main.js`.
- Tests live in `tests/` and run with `npm test`.

## Working style

- Keep logic functions pure and deterministic: the same inputs always give the same output.
- Every logic function needs unit tests, including boundary and failure cases. Run `npm test` before saying a task is done.
- Keep the wait-time formula inside one function so it can later be replaced by an M/M/c model or real data.
- Cache Overpass and OSRM responses to respect public usage limits.
- Show a clear, specific message for every failure case listed in `docs/SPEC.md`.
- Work on one prompt from `docs/COPILOT_PROMPTS.md` at a time. Do not build ahead.
