# FuelSense

A fuel-aware, queue-aware fuel station recommender. It finds nearby petrol stations, removes the ones your vehicle cannot reach, and recommends the station with the lowest total time (travel time plus waiting time), with an explanation.

No Google Maps and no paid APIs: OpenStreetMap, Overpass and OSRM only. Queue data is simulated and always labelled as such.

## Status

Under construction. The build follows `docs/COPILOT_PROMPTS.md`, using the requirements in `docs/SPEC.md` and the rules in `.github/copilot-instructions.md`.

## Run it

Open the repo in GitHub Codespaces, then run `npm test` and `npm start`. Open the forwarded port 8080 and allow location access.
