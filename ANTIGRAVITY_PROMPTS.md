# FuelSense: Antigravity prompts (one commit per prompt)

Paste ONE prompt at a time into the Antigravity agent. Each prompt makes the agent build one piece, run the checks, then commit and push. After it finishes, open your repo on GitHub and confirm the new commit before pasting the next prompt.

## Before the prompts (you do this yourself, once)

1. On GitHub, create a new public repository named `fuelsense-osm`. Tick "Add a README".
2. In Antigravity, open a new window and clone the repo (use "Clone Git Repository" and paste the repo URL). Sign in to GitHub when asked. Open the cloned folder as the workspace.
3. Put the four files I gave you into the folder, in these places:
   - `copilot-instructions.md` goes to `.github/copilot-instructions.md`
   - `SPEC.md` goes to `docs/SPEC.md`
   - `COPILOT_PROMPTS.md` goes to `docs/COPILOT_PROMPTS.md` (optional, as a reference)
   - `README.md` goes in the root, replacing the one GitHub created
4. Open the terminal inside Antigravity and run `node --version`. You need version 20 or higher. If Node is missing and your system blocks installing it, tell me; you can run the tests in GitHub Codespaces instead.
5. Commit and push these files yourself, using the Source Control panel or the terminal: `git add .`, then `git commit -m "docs: add spec and agent instructions"`, then `git push`. Doing the first push yourself makes sure GitHub sign-in works, so the agent can push afterwards.

After step 5, GitHub should show your first commit. Now start with Prompt 1.

---

## Prompt 1: Project setup

Read .github/copilot-instructions.md and docs/SPEC.md first and follow them. Do only this task.

Create the project skeleton for FuelSense: a package.json that uses ES modules, a `test` script that runs Node's built-in test runner with no arguments, and a `start` script that serves the current folder as a static site on port 8080 with caching disabled (using npx http-server). Create a .gitignore (node_modules, logs, .env, .DS_Store) and a .devcontainer/devcontainer.json using a Node 20 image that forwards port 8080. Create empty folders src and tests with a .gitkeep file in each. Do not add any dependencies.

When done:
1. Run `npm test` and confirm it runs without crashing.
2. Run `git add .`
3. Run `git commit -m "chore: project setup"`
4. Run `git push`
5. Tell me the commit message and whether the push succeeded. Do not start the next task.

## Prompt 2: Fuel feasibility

Read .github/copilot-instructions.md and docs/SPEC.md first and follow them. Do only this task.

Create src/feasibility.js and tests/feasibility.test.js exactly as the "Fuel feasibility" section and the feasibility tests in docs/SPEC.md describe. Export a default safety factor constant. All functions must be pure. Every example in the spec must be a test.

When done:
1. Run `npm test` and make sure every test passes. If any fail, fix them and run again.
2. Run `git add .`
3. Run `git commit -m "feat: fuel feasibility logic with tests"`
4. Run `git push`
5. Tell me the commit message, the number of tests passing, and whether the push succeeded. Do not start the next task.

## Prompt 3: Simulated queue

Read .github/copilot-instructions.md and docs/SPEC.md first and follow them. Do only this task.

Create src/queue.js and tests/queue.test.js as the "Simulated queue" section of docs/SPEC.md describes. Write the hash function and the seeded random number generator yourself in the same file, with no libraries. Export the hash, the generator, the time-of-day factor, the simulated queue function, the confidence function and the baseline wait function. The baseline wait function must be the only place the wait formula lives, with a comment saying it is a baseline to be replaced later. Include the determinism test and the evening-rush-versus-night test.

When done:
1. Run `npm test` and make sure every test passes. If any fail, fix them and run again.
2. Run `git add .`
3. Run `git commit -m "feat: simulated queue model with tests"`
4. Run `git push`
5. Tell me the commit message, the number of tests passing, and whether the push succeeded. Do not start the next task.

## Prompt 4: Ranking and explanation

Read .github/copilot-instructions.md and docs/SPEC.md first and follow them. Do only this task.

Create src/ranking.js and tests/ranking.test.js as the "Ranking" section of docs/SPEC.md describes, including the explanation function. Use the Station A/B/C example from the spec as a test, and prove that an infeasible station is never recommended even if it is the fastest.

When done:
1. Run `npm test` and make sure every test passes. If any fail, fix them and run again.
2. Run `git add .`
3. Run `git commit -m "feat: station ranking and explanation with tests"`
4. Run `git push`
5. Tell me the commit message, the number of tests passing, and whether the push succeeded. Do not start the next task.

## Prompt 5: Station discovery

Read .github/copilot-instructions.md and docs/SPEC.md first and follow them. Do only this task.

Create src/cache.js: a small localStorage cache where each entry has an expiry time, safe when storage is unavailable. Create src/stations.js as the "Stations" section of docs/SPEC.md describes. The cleaning function must be exported and independent of the network. Create tests/stations.test.js for the cleaning function only: nodes use their own coordinates, ways use the center, unnamed fallback, duplicates and invalid coordinates removed. Importing stations.js in Node must not crash.

When done:
1. Run `npm test` and make sure every test passes. If any fail, fix them and run again.
2. Run `git add .`
3. Run `git commit -m "feat: station discovery via Overpass"`
4. Run `git push`
5. Tell me the commit message, the number of tests passing, and whether the push succeeded. Do not start the next task.

## Prompt 6: Browser location

Read .github/copilot-instructions.md and docs/SPEC.md first and follow them. Do only this task.

Create src/location.js as the "Location" section of docs/SPEC.md describes: a promise-based function and an error type carrying a code for each failure case. No manual location entry.

When done:
1. Run `node --check src/location.js` and `npm test`, and confirm both pass.
2. Run `git add .`
3. Run `git commit -m "feat: browser geolocation"`
4. Run `git push`
5. Tell me the commit message and whether the push succeeded. Do not start the next task.

## Prompt 7: Road routing

Read .github/copilot-instructions.md and docs/SPEC.md first and follow them. Do only this task.

Create src/routing.js as the "Routing" section of docs/SPEC.md describes: the single table request for all stations, the 25 closest limit, the no-route marking, caching, and the separate route-line function for one station. Each station returned must carry a route-available flag, distance in km and duration in minutes.

When done:
1. Run `node --check src/routing.js` and `npm test`, and confirm both pass.
2. Run `git add .`
3. Run `git commit -m "feat: OSRM road distance and route line"`
4. Run `git push`
5. Tell me the commit message and whether the push succeeded. Do not start the next task.

## Prompt 8: Page and styles

Read .github/copilot-instructions.md and docs/SPEC.md first and follow them. Do only this task.

Create index.html and styles.css as the "Interface" section of docs/SPEC.md describes. Load Leaflet's CSS and script from cdnjs. Include the status area, a retry button, the vehicle form (mileage, remaining fuel, optional safety factor, a "Find best station" button disabled by default), the recommendation area, the results table area, a "Simulated queue data" badge, and the footer. Make it responsive for phones. Make the hidden attribute impossible to override with CSS. Keep the design clean and simple. Do not write main.js yet.

When done:
1. Run `npm test` and confirm it passes.
2. Run `git add .`
3. Run `git commit -m "feat: page layout and styles"`
4. Run `git push`
5. Tell me the commit message and whether the push succeeded. Do not start the next task.

## Prompt 9: Connect everything

Read .github/copilot-instructions.md and docs/SPEC.md first and follow them. Do only this task.

Create src/main.js that runs the full flow from the "Interface" and "Failure cases" sections of docs/SPEC.md: detect location, load and draw stations, validate the form, get road distances in one request, evaluate each station (feasibility, simulated queue, wait, confidence), rank, render the recommendation card and the table, highlight the best station on the map, and draw its route. Escape all station names before inserting them into HTML. Show the specific message for each failure case in the spec.

When done:
1. Run `node --check src/main.js` and `npm test`, and confirm both pass.
2. Run `git add .`
3. Run `git commit -m "feat: wire full recommendation flow"`
4. Run `git push`
5. Tell me the commit message and whether the push succeeded. Do not start the next task.

## Prompt 10: Run it and write manual checks

Read .github/copilot-instructions.md and docs/SPEC.md first and follow them. Do only this task.

Do not change any source code. Start the app with `npm start` and tell me the URL to open. Then create docs/MANUAL_TESTS.md containing a checklist of manual browser tests based on the failure cases in docs/SPEC.md, each with the expected result: mileage 15 with 3 litres; 0 litres; invalid mileage; denied location permission; a very low safety factor; and no stations nearby. Leave a result column empty for me to fill in.

When done:
1. Run `git add .`
2. Run `git commit -m "docs: manual test checklist"`
3. Run `git push`
4. Tell me the commit message and whether the push succeeded. Do not start the next task.

(Now open the app in your browser, allow location, and run through docs/MANUAL_TESTS.md. If anything fails, paste the problem to me or to the agent before moving on.)

## Prompt 11: README

Read .github/copilot-instructions.md and docs/SPEC.md first and follow them. Do only this task.

Rewrite README.md to describe the project, how it works, how to run it (`npm test`, `npm start`, allow location), the project layout, the known limitations from docs/SPEC.md, and the later phases. State clearly that queue data is simulated, not live.

When done:
1. Run `git add .`
2. Run `git commit -m "docs: project README"`
3. Run `git push`
4. Tell me the commit message and whether the push succeeded. Do not start the next task.

## Prompt 12: Review (report only)

Read .github/copilot-instructions.md and docs/SPEC.md first. Review the whole repo against them. List every place where a rule or a spec item is not followed, with the file name and what to change. Do NOT change or commit anything. Wait for me to tell you which items to fix.

(After you choose the items, send: "Fix items 1, 3 and 4 only. Run `npm test`, then commit with `git commit -m "fix: review items"` and push.")

---

## Rules for yourself

- One prompt, then check GitHub for the new commit, then the next prompt.
- If the agent does extra work, reply: "Stop. Only do what the prompt says." and ask it to undo the extra files before it commits.
- If a push fails, do not let the agent use force push. Paste the error to me.
- If tests fail and the agent says it fixed them, check the terminal output yourself for "fail 0".
