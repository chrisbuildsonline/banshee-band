# Tasks: Listening live (F9b)

Each task is small steps that end in a test gate. Write the test first, see it fail for the right reason (a stub that throws `not implemented`, or a missing module), then implement. Run `bun run typecheck` and `bun run test` at every gate, and `bun run e2e` at every gate that touches the UI. Requirement numbers refer to `requirements.md`. Do not add dependencies. Tests use literal numbers and strings for the values that the requirements fix. Before task 1 read `.kiro/steering/*.md`, `design/DESIGN.md` (Components, Status pills, Contrast table), `src/main.ts`, `index.html`, `src/station/` (runner, station, status, pipeline-view, types), `src/audio/` (capture, mic, errors, types), `src/classify/classifier.ts`, `vite.config.ts`, `playwright.config.ts` and `public/`. Each top-level task is sized for one builder in one round. Do the tasks in order.

- [x] 1. Pure parts: gate, listen status, classify backend, routes, precache, manifest, icons
  - [x] 1.1 Write `tests/station/live-gate.test.ts` and `live-gate.property.test.ts` against a throwing stub of `createLiveGate`. Cases: knock at 0 true, at 2999 false, at 3000 true; doorbell at 100 true after knock at 0; `other` false and never starts a cooldown; `NaN` and -1 false; `cooldownMs` option. Property (fixed seed, 100 runs): the same class is never accepted twice within 3000 ms. Implement `src/station/live-gate.ts`.
    - _Requirements: 3.5, 9.1_
  - [x] 1.2 Write `tests/station/listen-status.test.ts` for `listenStateFor(captureState)` and `LISTEN_STATES` (word, glyph name, tint for the six states; `error` with `permission-denied` gives `blocked`, any other code `problem`; `idle` after a start gives `stopped`). Implement `src/station/listen-status.ts`.
    - _Requirements: 2.5-2.8_
  - [x] 1.3 Add `backend: string` to `Classifier` and return `tf.getBackend() || 'unknown'` after `tf.ready()` in `classifier.ts`. Add one test in `tests/classify` (the Node run reports `cpu`, or a mocked `tf` gives `webgl`). Add `classifyText(ms)` and `liveFailureText` to `src/station/format.ts` with literals ("Classify: 3 ms per window"; "The sound could not be classified. Listening stopped.") in `tests/station/format.test.ts`.
    - _Requirements: 1.3, 3.9, 4.1-4.3_
  - [x] 1.4 Write `tests/pwa/routes.test.ts` and `routes.property.test.ts` against a throwing stub of `routeFor`: every row of Requirement 6.4 to 6.6 (`/` and `/index.html` to `/index.html`; `/band.html`; unknown path to `/index.html`; `/a/b.png` asset with query dropped; `POST`, another origin, `/sw.js`, `'not a url'` give `ignore`). Property: never throws, never answers for another origin. Implement `src/pwa/routes.ts`.
    - _Requirements: 6.4-6.6, 6.8, 9.1_
  - [x] 1.5 Write `tests/pwa/precache.test.ts` and `precache.property.test.ts` for `buildPrecacheList` and `cacheNameFor`: a small literal input gives the exact sorted output; exclusions (`sw.js`, `LICENSE.txt`, `SHA256SUMS`, `.md`, `.map`); the four model shards, `model.json`, the class map, `clips/manifest.json` and each clip name are in; the name starts with `banshee-` plus 8 hex digits; property: changing any file name or size changes the name. Implement `src/pwa/precache.ts`.
    - _Requirements: 6.2, 7.5, 7.6, 9.1_
  - [x] 1.6 Write `tests/pwa/manifest.test.ts` and `tests/pwa/icons.test.ts`: the manifest literal fields of Requirement 5.1; `renderIcon(192, 'any')` has length `192*192*4`, is identical on a second call, has accent pixels at the centre ring, canvas pixels in the ghost body and an accent pixel at each eye centre; the maskable ghost has no canvas pixel outside the central 80% circle. Implement `src/pwa/manifest.ts` and `src/pwa/icons.ts`, then `scripts/make-icons.ts` (PNG writer with `node:zlib`, CRC-32) and the `icons` script in `package.json`. Run `bun run icons`; commit `public/icons/*.png` and `public/manifest.webmanifest`. Add a test that the manifest file equals `buildManifest` output and that the PNG files have the signature and the right sizes.
    - _Requirements: 5.1, 5.3-5.5_
  - [x] 1.7 Extend `tests/station/boundaries.test.ts` for the new pure files (Requirement 1.2) and the `src/pwa` import rule (no imports from other modules; only `main.ts` imports `src/station` and `src/pwa/register.ts`).
    - _Requirements: 1.1, 1.2_
  - **Gate:** the new tests pass; `typecheck` and `test` pass; `public/icons/` and `public/manifest.webmanifest` exist.

- [x] 2. Live loop and classify timing in the pipeline view
  - [x] 2.1 Add `chosen: TrySide | 'live'` and `backend: string` to the ok `RunResult` in `types.ts` and have `runSound` fill `backend` from `deps.classifier.backend` (add `backend` to `RunnerDeps.classifier`). Update `tests/station/runner.test.ts` literals. The clock rule of the runner does not change.
    - _Requirements: 4.2, 4.5_
  - [x] 2.2 Write `tests/station/live.test.ts` against a throwing stub of `createLive`, with a fake capture (the test pushes mono frames, stereo frames and state changes), a stub classifier with a script of results and a scripted clock. Cases: windows are classified in order; while one classification is pending, three windows arrive and only the newest runs, `dropped` is 2; an `other` window sends no event; a Knock window sends one event with id `live-1`, `chosen: 'live'`, `frames: 1`, the bearing taken from the real `createBearingWindow` after stereo frames were pushed, loudness from `rmsDb`, and the real engine's `play` on every output; a second Knock inside 3000 ms sends none; a dropped decision plays nothing and carries the reason; five failures in a row send `failure` and call `capture.stop`; a classification that finishes after `stop()` is ignored; `stop()` unsubscribes and releases; capture `error` states map to `blocked` or `problem` with the capture's message. Implement `src/station/live.ts`.
    - _Requirements: 3.1-3.10, 9.1_
  - [x] 2.3 Extend the pipeline view tests (a DOM-free check on the string builders if the view has none; otherwise a jsdom-free e2e later): `mountPipelineView` adds the two lines to the Label tile (`data-backend`, `data-classify-ms`), keeps "No label yet" before a run, and uses `times.label / frames` for a clip run. Implement in `pipeline-view.ts` and `station.css`. Add `showLive(update)` or reuse `show(result)` for live results.
    - _Requirements: 4.2-4.6_
  - **Gate:** `live.test.ts`, `runner.test.ts`, `format.test.ts`, `boundaries.test.ts` pass; `typecheck` and `test` pass; `bun run e2e` (existing station specs) still passes.

- [x] 3. End-to-end tests for the live path first, then the Listen card
  - [x] 3.1 Write `e2e/live.spec.ts` against the current page and confirm the failures are the right ones (no Start listening button). Use the launch args of design.md (`--use-fake-device-for-media-stream`, `--use-fake-ui-for-media-stream`, `--use-file-for-fake-audio-capture` with `public/clips/knock-01.wav`). Cases of Requirement 9.2 and 9.4: Start gives "Listening" and focus on Stop; a Knock row within 60 s and the Label tile's `data-backend` (`webgl` or `cpu`) and a positive `data-classify-ms`; Stop gives "Stopped" and all tracks `ended`; no `getUserMedia` call before the click; a denied permission via an init script gives "Mic blocked" and the plain message; the keyboard flow; reduced motion; no `pageerror`, no console error.
    - _Requirements: 2.4-2.9, 3.6, 4.2, 9.2, 9.4_
  - [x] 3.2 Build the Listen card: `src/station/listen.ts` (`mountListenCard`: card DOM of design.md, Start and Stop, status pill, message region, focus moves, `aria-disabled` while starting). Move the pill glyph drawing of `status.ts` into a shared helper that both pills use, without changing the output pill's text or tests.
    - _Requirements: 2.1-2.11_
  - [x] 3.3 Wire it in `station.ts`: the wrapper `bb-station-controls` holding the Listen card and Try a sound card, `createLive` with its own `createHapticEngine()`, `createBearingWindow()`, the shared classifier (loaded on the first Start with "Loading the sound model"; a load failure gives Problem and stops the microphone), and `onUpdate` that calls `field.show`, `list.add` and `pipeline.show` as the clip path does. The `ResizeObserver` observes the wrapper. Update `index.html` title text (the lede says no microphone is used on this screen yet: change it to say that sample clips and the microphone both work, still no band connected). Add the layout and phone-bar styles to `station.css` (tokens only, no `@keyframes` outside `prefers-reduced-motion: no-preference`).
    - _Requirements: 2.2, 2.13, 3.1-3.8_
  - [x] 3.4 Update the station e2e cases that Requirement 9.5 names (DOM order, "no primary pill", the phone bar) and `design/DESIGN.md` (the primary pill on this screen, the Stopped and Mic blocked rows, the Listening station screen text). Add the new colour pairs to the contrast table and to `tests/ui`.
    - _Requirements: 2.12, 9.5, 9.6_
  - [x] 3.5 Look at the page: `bun run dev`, Day and Night at 1440 and 390 px. Primary pill is the heaviest element, one accent, nothing behind the bottom bar, chips and side control in the lower 45% at 390 x 844. Fix mismatches, then run `bun run e2e`.
    - _Requirements: 2.1, 2.13_
  - **Gate:** `e2e/live.spec.ts` and the updated station specs pass; `tests/ui`, `typecheck` and `test` pass; `bun run build` passes.

- [x] 4. Service worker, registration and build plugin
  - [x] 4.1 Add `<link rel="manifest" href="/manifest.webmanifest">` and `<meta name="theme-color">` (the Day accent value from `tokens.css`) to `index.html`, `band.html` and `styleguide.html`, and the muted `[data-offline-note]` line to the title block of `index.html` (hidden until `data-offline-ready`; CSS in `station.css`).
    - _Requirements: 5.2, 7.3_
  - [x] 4.2 Write `src/pwa/sw.ts` by design.md: sequential precache with `cache: 'reload'` and an `ok` check, all-or-nothing, `skipWaiting`, delete old `banshee-` caches, `clients.claim`, `routeFor` in the fetch handler, every `match` with `{ ignoreVary: true }`, navigations answered with cached `index.html` first, `postMessage` of `precache-complete` to clients and on a `status` request. Check the worker types compile in `bun run typecheck` (use `src/pwa/tsconfig.sw.json` and extend the `typecheck` script if the root config cannot hold the WebWorker lib).
    - _Requirements: 6.1-6.10_
  - [x] 4.3 Write `src/pwa/register.ts` and `index.ts`: production only, `'serviceWorker' in navigator`, register on `load`, handle the message, set `window.__bbOffline` and `data-offline-ready`, swallow a rejected registration without `console`. Call it from `src/main.ts`.
    - _Requirements: 6.1, 6.9, 7.3, 7.7_
  - [x] 4.4 Add the `banshee-pwa` plugin to `vite.config.ts` (list from the bundle, `public/` and `clips/manifest.json`; emit `/sw.js` with the list and cache name injected; fail the build on a missing URL or a list over 40 MB) and `preview: { port: 5288, strictPort: true }`. Write `tests/pwa/build.test.ts` (reads `dist/sw.js`: every URL exists in `dist/`, total size from 17 to 40 MB, contains no `LICENSE.txt`; skipped with a message when `dist/` is missing). Run `bun run build` and then `bun run test`.
    - _Requirements: 7.5, 7.6_
  - **Gate:** `bun run build` writes `dist/sw.js`, `dist/manifest.webmanifest`, `dist/icons/`; `tests/pwa` (including `build.test.ts` after the build), `typecheck` and `test` pass; the dev server still does not register a worker.

- [x] 5. Offline and no-unexpected-request e2e
  - [x] 5.1 Update `playwright.config.ts`: `webServer` becomes an array with the dev server (5287) and `bun run build && bun run vite preview --port 5288` (`reuseExistingServer: false`, a generous timeout); a project `chromium` (`testIgnore: /offline\.spec\.ts/`) and a project `offline` (`testMatch: /offline\.spec\.ts/`, `baseURL` on 5288).
    - _Requirements: 9.3_
  - [x] 5.2 Write `e2e/offline.spec.ts` and watch it fail for the right reason before 4.x output is in use if it is not: wait for `data-offline-ready="true"` (120 s); the worker is active and controls the page after one reload; manifest and the three icons answer 200; `context.setOffline(true)`; reload shows "Listening station"; the Knock chip gives a Knock row (120 s) and the Label tile shows the backend; `/band.html` reloads offline; the muted offline line is visible. Collect every request with `context.on('request')` (worker included) and assert the page origin only, and that every path is in the list parsed from `dist/sw.js` or is `/sw.js`, `/` or an HTML page. Fail on `pageerror` and console errors.
    - _Requirements: 6.1, 7.1, 7.2, 8.1, 8.2, 9.3_
  - [x] 5.3 Fix what the test finds in the worker, plugin or page (a cache miss through `Vary`, a missing file in the list, a request that leaves the origin, a console error). Do not change a test to fit the code unless the test is wrong; if a requirement is wrong, change it in this spec in the same change. Add the live no-request check to `e2e/live.spec.ts` (all requests during a live run are same-origin).
    - _Requirements: 6.3, 7.4, 8.1-8.3_
  - **Gate:** `bun run e2e` passes in both projects; `typecheck`, `test` and `build` pass.

- [x] 6. Review and final gate
  - [x] 6.1 Check the copy and the page: the Listen sentence is verbatim (Requirement 2.3); the page never says it protects the user and says nothing reassuring while the status is not Listening; no "simulated" for a live event; the offline line only after readiness; the aid sentence in the footer is unchanged.
    - _Requirements: 2.3, 2.10, 3.10, 7.3_
  - [x] 6.2 Check the diff: `src/audio`, `src/bearing`, `src/haptics`, `src/band`, `src/events` and `src/ghosts` unchanged; `src/classify` changed only by `backend`; `package.json` changed only by the `icons` script; no `console`, storage call, `Math.random` or `Date` (outside `format.ts`) in the new `src/station` and `src/pwa` code; no `@keyframes` outside `prefers-reduced-motion: no-preference`; no external URL anywhere in `src/`, the HTML files and the worker.
    - _Requirements: 1.1-1.5_
  - [x] 6.3 Update `.kiro/steering/structure.md` (`src/pwa/`, the new `src/station` files, `scripts/`, `e2e/live.spec.ts`, `e2e/offline.spec.ts`, the rule that `src/pwa` imports nothing from the project) and `README.md` (the `icons` script, the install and offline note, that the offline test runs against a production build).
    - _Requirements: 1.1, 9.7_
  - [x] 6.4 Run `bun run typecheck`, `bun run test`, `bun run e2e` and `bun run build`. All four must be green. Then write the commit summary: what is built, the changed station specs and why, the measured precache size, the backend the e2e run reported, and the decisions of design.md ("Decisions for the owner") that need a yes or no, plus the Out of scope list.
    - _Requirements: 9.7_
  - **Gate:** `typecheck`, `test`, `e2e` and `build` exit 0; the diff matches 6.2.

- [x] 7. Fix round 2: a microphone that sends one channel twice
  - [x] 7.1 Write `tests/station/mono.test.ts` and the mono cases of `tests/station/live.test.ts` first, then `src/station/mono.ts` (`createChannelCheck`, `MONO_TEXT`) and the `{ kind: 'mono' }` update in `src/station/live.ts`. Proved by `tests/station/mono.test.ts` and `tests/station/live.test.ts`.
    - _Requirements: 10.1, 10.2, 10.4, 10.5_
  - [x] 7.2 Show `MONO_TEXT` once in the Listen card message line from `src/station/station.ts`. Proved end to end by `e2e/live.spec.ts` (the fake microphone plays a mono file).
    - _Requirements: 10.3, 10.5_
  - **Gate:** `tests/station/mono.test.ts` and `tests/station/live.test.ts` pass; `typecheck` passes; `e2e/live.spec.ts` is run by the reviewer.
