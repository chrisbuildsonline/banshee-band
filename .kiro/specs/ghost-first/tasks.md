# Tasks: Ghost-first first view (F23)

Each task group ends in a gate. Write the test first, see it fail for the right reason (a stub that throws `not implemented`, a missing module or a missing element), then implement. Run `bun run typecheck` and `bun run test` at every gate, and `bun run e2e` at every gate that touches the UI. Requirement numbers refer to `requirements.md`. Add one dependency only (task 2.1). Tests use literal numbers and strings for the values the requirements fix. Before task 1 read `.kiro/steering/*.md`, `design/DESIGN.md` (Principles, Pills, Card, Listening station, Ghosts, Onboarding, Motion), `src/station/` (station, dock, listen, listen-status, onboarding, onboarding-sheet, settings-panel, runner, try-sound, station.css), `src/ghosts/` (field, draw, layout, life, constants, field.css), `src/classify/` (classifier, types, index), `src/ui/tokens.css`, `index.html`, `vite.config.ts`, `tests/station/boundaries.test.ts`, `tests/station/settings-styles.test.ts`, `tests/classify/classifier.integration.test.ts`, `tests/classify/imports.test.ts`, `e2e/station.spec.ts`, `e2e/onboarding.spec.ts`, `e2e/a11y.spec.ts`, `e2e/fixtures.ts`, `e2e/offline.spec.ts` and `playwright.config.ts`. Do the groups in order.

- [ ] 1. The failing tests first
  - [ ] 1.1 Write `tests/classify/backend.test.ts` against a throwing stub of `selectBackend` in a new `src/classify/backend.ts`: fake `tf` objects for wasm starting (`getBackend` says `'wasm'`), the dynamic import throwing, `setBackend` returning false, `ready` rejecting; each falls back to the default backend without throwing; no `wanted` leaves the default untouched; and `createClassifier` in Node without `backend` reports the backend it reports today (`'cpu'`). Add the `backend?: 'wasm'` option to `ClassifierOptions` as a type only. Extend `tests/classify/imports.test.ts` (only `backend.ts` and `wasm-paths.ts` mention the WASM package or `.wasm?url`; only `classifier.ts` imports `backend.ts`).
    - _Requirements: 8.2, 8.3, 8.5, 8.6, 1.3, 11.2_
  - [ ] 1.2 Write `tests/station/demo.test.ts` against a stub `src/station/demo.ts`: `DEMO_STEPS` literals (`knock-01` left, `doorbell-01` right, `alarm-smoke-01` centre), `DEMO_GAP_MS` 1200, every clip id in `public/clips/manifest.json`, `planDemo` start times for early and late runs, and a fast-check property (fixed seed, at least 100 runs) that starts never go backwards and never overlap a previous run. Add `demo.ts` to the PURE list of `tests/station/boundaries.test.ts`.
    - _Requirements: 4.3, 1.4, 11.2_
  - [ ] 1.3 Write `tests/ghosts/ripple.test.ts`, `tests/ghosts/atmosphere.test.ts` and `tests/ghosts/atmosphere.property.test.ts` against stubs of `src/ghosts/ripple.ts` and `src/ghosts/atmosphere.ts`: the literal cases of `design.md` (Testing strategy), including `flashStrength` at -90, -80, -45, -10, 0 and `NaN`, the counts, bounds and speeds, determinism for a seed, no sample inside an excluded rectangle, no throw for any input, and that the numbers of the motion tokens in `src/ui/tokens.css` agree with the constants. Add the two files to the PURE list of `tests/ghosts/boundaries.test.ts`.
    - _Requirements: 9.1-9.5, 9.9, 9.10, 1.4, 11.2_
  - [ ] 1.4 Write `tests/station/hint-styles.test.ts` against a missing `src/station/hint.css` (tokens only, pixel literals 1 to 3 px, `@keyframes` only inside `prefers-reduced-motion: no-preference`, no remote resource, linked from `index.html`, the motion tokens present with a `0s` form under reduced motion).
    - _Requirements: 9.11_
  - [ ] 1.5 Extend `e2e/station.spec.ts` (it fails): the first-view test at 1440 x 900 (the ghost field card inside the viewport at scroll 0, the title block at most 140 px high, the card's area the largest, widths 8 : 4, Listen and Try a sound to its right, not sticky), the scroll-overlap test in steps from 0 to the end (Requirement 7.2 and 7.3, and no station card with a `z-index` but the dock and the dialogs), the phone first-view test at 390 x 844 (the dock collapsed, the field's bottom above the dock and within 24 px of it, at least 320 px high, no sideways scroll) and the console test: one sample clip through Try a sound with no message containing "ReadPixels", no console error and no page error. Add `/assets/*.wasm` to the allowed requests and a check that no request goes to a `threaded` file.
    - _Requirements: 3.4, 5.1-5.6, 6.1-6.3, 6.5, 7.1-7.4, 8.7, 8.9_
  - [ ] 1.6 Change `e2e/onboarding.spec.ts` first (it fails): no auto-open on a first visit, with a corrupt flag or with a blocked store; the hint shows on a first visit and with a corrupt flag, not with the flag set or a blocked store; its exact text; "How it works" opens step 1, and any close removes the hint and sets the flag; "Dismiss" sets the flag, removes the hint and focuses the Listen pill; a reload shows no hint; the hint has no `aria-live` and no status role; its targets are at least 44 px; "Show intro again" in Settings still works. Every existing intro case opens the sheet from "How it works" first. Delete the ReadPixels allowance of its `watch` helper.
    - _Requirements: 2.1-2.8, 8.7_
  - [ ] 1.7 Write `e2e/demo.spec.ts` (it fails on the missing button): the button is a role=button named "Play the demo", focusable and inside the viewport and the field at scroll 0, at 1440 x 900 and at 390 x 844; a press gives three ghosts (knock `left`, doorbell `right`, alarm `centre`) within 8 s, three simulator motor histories, each Latest alert text once, spacing between 0.8 s and 3 s; "Loading the sound model" while the model loads (the model route delayed); `aria-disabled` while running; the focus moves to the first chip when the button goes; a failed clip (route abort) stops the demo, shows the message and brings the button back; the console check of Requirement 8.7 through the demo; under `reducedMotion: 'reduce'` the same three ghosts and `document.getAnimations()` empty. Extend `e2e/a11y.spec.ts`: axe on the station with the hint and the demo button, in Day and Night at 1440 and 390; the tab order starts with the station controls; the atmosphere check (canvas pixels equal 600 ms apart under reduce and different without it; the beam's animation present while listening and none under reduce).
    - _Requirements: 4.1-4.11, 9.7, 10.1-10.6, 8.7_
  - **Gate:** each new test file runs and fails for the right reason (a stub that throws, a missing module, no `.bb-hint`, no "Play the demo" button, a sticky card, a wide title block); the existing suite still passes apart from the tests this group changed; `typecheck` passes (stubs compile).

- [ ] 2. The WASM backend
  - [ ] 2.1 Add `@tensorflow/tfjs-backend-wasm` at exactly `4.22.0` with `bun add --exact`. Check `package.json` and `bun.lock` show no other change and that `@tensorflow/tfjs` and the backend share one `@tensorflow/tfjs-core`.
    - _Requirements: 1.1_
  - [ ] 2.2 Spike, not committed: in a scratch script and in the browser (Chromium through Playwright), load YAMNet on `wasm` and run one frame of `knock-01`. Record: whether every operation of the model is supported (`model.executor` op list against the backend's kernels), whether the deep `?url` imports of the two `.wasm` files resolve under the package's `exports`, the size of the two files, and the time per frame. If an operation is missing or the import cannot be made to work, stop and report with the values; do not change a constant or weaken a test. Write the result into `docs/yamnet.md` (a short "WASM backend" section) in task 8.
    - _Requirements: 8.3, 8.4_
  - [ ] 2.3 Implement `src/classify/wasm-paths.ts` (the `?url` file map), `src/classify/backend.ts` (`selectBackend`, the fall back) and the `createClassifier` changes: the option, the dynamic imports, the warm-up loop of at most two tries with the model rebuilt on the fall back backend, `Classifier.backend` read from `tf.getBackend()`, and the export in `index.ts`. Make `tests/classify/backend.test.ts` and `tests/classify/imports.test.ts` pass, and `tests/classify/classifier.integration.test.ts` pass unchanged.
    - _Requirements: 8.2, 8.3, 8.5, 8.6, 1.3_
  - [ ] 2.4 In `station.ts` pass `backend: 'wasm'` to `createClassifier` (the one place it is created). `mcp/replay.ts` stays as it is. Run `e2e/station.spec.ts`: the every-chip class test passes on WASM and the console test of task 1.5 passes.
    - _Requirements: 8.1, 8.7, 8.8, 8.9_
  - [ ] 2.5 Check that `dist/sw.js` lists the two `.wasm` assets (extend the precache list by extension in `vite.config.ts` only if it does not), add the check to `tests/pwa/build.test.ts`, and run `bun run build` (the 40 MB limit holds) and `e2e/offline.spec.ts` (classifies with the network off).
    - _Requirements: 8.4_
  - [ ] 2.6 Measure on the WASM backend, as `e2e/latency.spec.ts` does today (`--repeat-each=5 --workers=1`): onset to output for Try a sound on `knock-01` and for the fake microphone, plus the sizes of the `.wasm` files and the new precache total. Keep the numbers for task 8. Update `e2e/latency.spec.ts` only where it names `webgl`.
    - _Requirements: 8.10_
  - **Gate:** `tests/classify/*`, `tests/pwa/build.test.ts` after a build, `e2e/station.spec.ts` (every chip, the console test and the request list), `e2e/offline.spec.ts` and `e2e/latency.spec.ts` pass; `typecheck`, `test` and `bun run build` pass.

- [ ] 3. Hero and hint
  - [ ] 3.1 In `station.ts` build the title block as the eyebrow `<p>` "Sounds you cannot hear, felt and seen" over the `h1` "Listening station", and remove the lede paragraph. Keep the Listen card's privacy sentence. Change the checks of `e2e/station.spec.ts` that read the old lede (note each in the commit summary).
    - _Requirements: 3.1-3.3, 3.5, 3.6_
  - [ ] 3.2 Write `src/station/hint.ts` (`mountHint`) and `src/station/hint.css` (tokens only), and link the CSS from `index.html` after `onboarding.css`. The hint is a `<div>` with the text, a secondary "How it works" pill and a "Dismiss" close button (`aria-label`, cross glyph `aria-hidden`), no live region, no focus on appear, targets at least 44 px.
    - _Requirements: 2.3, 2.4, 10.5_
  - [ ] 3.3 In `station.ts` replace the automatic `open()` at mount by the hint rule of `design.md` (Decision 1): show the hint when `shouldShowIntro(browserStorage())`; How it works opens the intro with no return element; Dismiss marks the flag, removes the hint and focuses the Listen pill; the intro's `onClose` also removes the hint. Keep "Show intro again" in Settings as it is. Add the motion and layout tokens used so far to `tokens.css` only when a task needs them.
    - _Requirements: 2.1, 2.2, 2.5-2.8_
  - **Gate:** `e2e/onboarding.spec.ts` (task 1.6 changes), `tests/station/hint-styles.test.ts` and `tests/station/onboarding*.test.ts` pass; `e2e/a11y.spec.ts` axe checks pass for the hint; `typecheck`, `test` and `bun run build` pass.

- [ ] 4. Layout: ghost field first, no overlap
  - [ ] 4.1 Desktop grid in `station.css`: 12 columns, the ghost field card over columns 1 to 8 and the Listen, Try a sound, Latest and Recent and band simulator cards over columns 9 to 12, the pipeline card across 12 columns below, the card's own height `--bb-field-h` (clamp of `--bb-field-min` and `--bb-field-max` and the viewport minus the chrome), `align-self: start`. Keep the DOM and tab order. Read the real heights at 1440 x 900 and set the calc so the card's bottom edge is at most 884 px with the hint shown. Remove `position: sticky` from `field.css` and `station.css`. Look at it in Day and Night.
    - _Requirements: 5.1-5.6, 7.1-7.4, 3.4_
  - [ ] 4.2 Phone layout: `main` as a flex column filling the viewport between the header and the dock, the field with `flex: 1 1 auto` and a 320 px minimum, the title block visually hidden, the dock starting collapsed (`dock.ts` gets an initial state parameter, the station passes `'collapsed'` below 720 px), `--bb-dock-collapsed-h` set from the dock's measured height. Run the dock checks of `e2e/station.spec.ts` and change those that assumed an open dock at first (note each).
    - _Requirements: 6.1-6.5_
  - [ ] 4.3 Run `e2e/station.spec.ts` first-view, scroll-overlap and phone tests of task 1.5 and fix what they find. Record the field's rectangle before and after the hint is dismissed: it must not move.
    - _Requirements: 5.2, 6.2, 7.2, 7.3_
  - **Gate:** the layout tests of `e2e/station.spec.ts` pass at 1440 x 900 and 390 x 844; the existing layout tests that this group changed are listed; `typecheck`, `test` and `bun run build` pass.

- [ ] 5. The demo
  - [ ] 5.1 Implement `src/station/demo.ts` (`DEMO_STEPS`, `DEMO_GAP_MS`, `planDemo`) until `tests/station/demo.test.ts` passes. Before the UI: run the three clips through the real runner and the real engine in a scratch check (or `replay_clip`) and read each `decision`. If one drops as `lower-priority`, stop and report the three pattern lengths and the decisions; the gap is data and the owner decides (Risks in `design.md`).
    - _Requirements: 4.3, 4.4_
  - [ ] 5.2 Write `src/station/empty-field.ts` (`mountEmptyField`): the demo button and its muted line over the canvas inside the ghost field card, shown while the field has no ghost, with the labels "Play the demo" and "Loading the sound model", `aria-disabled` while loading or running, and the focus move to the first chip when it goes. Add its styles to `hint.css` (the shimmer border ring of task 6.4 comes later; first a plain secondary-pill look).
    - _Requirements: 4.1, 4.2, 4.5, 4.8, 10.4, 10.5_
  - [ ] 5.3 In `station.ts` drive the demo: for each step wait until the planned start, call the same pick function a chip calls, stop at the first failed run, share the busy state with the chips, use the settings in force. Run `e2e/demo.spec.ts` and fix what it finds.
    - _Requirements: 4.3-4.11_
  - **Gate:** `tests/station/demo.test.ts`, `tests/station/boundaries.test.ts` and `e2e/demo.spec.ts` pass at 1440 x 900 and 390 x 844 (reduced motion included); `typecheck`, `test` and `bun run build` pass.

- [ ] 6. Atmosphere
  - [ ] 6.1 Implement `src/ghosts/ripple.ts` until `tests/ghosts/ripple.test.ts` passes.
    - _Requirements: 9.1, 9.10_
  - [ ] 6.2 Implement `src/ghosts/atmosphere.ts` until `tests/ghosts/atmosphere.test.ts` and `atmosphere.property.test.ts` pass.
    - _Requirements: 9.2, 9.3, 9.5, 9.9, 9.10_
  - [ ] 6.3 Layer the effects in `draw.ts` and `field.ts`: fog, particles, rings, then the existing furniture, ghosts and labels; the even-odd clip that excludes the label blocks and the empty-field overlay; a `data-latest` flag for the newest ghost; the 30 fps `requestAnimationFrame` loop that stops when the document is hidden, the field is off screen or reduced motion is on (draw once on a change instead); the seed passed in by the station. Colours from the tokens, as `draw.ts` reads them today. Update the `ghost-renderer` notes in the same change if a sentence there now says the field is sticky or has no motion layer.
    - _Requirements: 9.1-9.5, 9.7-9.9, 9.12_
  - [ ] 6.4 CSS: add the motion tokens to `tokens.css` and `design/DESIGN.md` with the `0s` form under reduced motion; the shimmer ring on the demo button and the beam on the Listen card (masked 2 px border ring, `@property` angle, `@keyframes` only inside `prefers-reduced-motion: no-preference`, a static accent border otherwise); `listen.ts` sets and removes `data-listening` on the card. Look at both in Day and Night.
    - _Requirements: 9.4, 9.6, 9.7, 9.11, 4.2_
  - [ ] 6.5 Run the atmosphere checks of `e2e/a11y.spec.ts` (task 1.7) and `e2e/ghosts.spec.ts`, and fix what they find. Look at the field with the demo's three ghosts, with and without reduced motion: no ring, particle or fog moves behind a label or the overlay.
    - _Requirements: 9.5, 9.7, 9.8, 10.6_
  - **Gate:** `tests/ghosts/*`, `tests/station/hint-styles.test.ts`, `e2e/a11y.spec.ts`, `e2e/ghosts.spec.ts` and `e2e/demo.spec.ts` pass; `tests/ui` passes (no new colour pair, or the pair added to the table and the test); `typecheck`, `test` and `bun run build` pass.

- [ ] 7. The rest of the e2e suite
  - [ ] 7.1 Grep `e2e/` and `tests/` for what the old first view assumed: the lede text, `webgl`, "ReadPixels", the intro opening by itself, a dock open at first, 7 columns, a sticky field, the old request list. Change each with a note in the commit summary, and never remove or weaken a check. Run `bun run e2e`.
    - _Requirements: 11.3, 11.4, 8.7_
  - [ ] 7.2 Extend `e2e/a11y.spec.ts` where task 1.7 left gaps: the intro steps opened from "How it works", the Settings sheet, `band.html` and `styleguide.html` in Day and Night at 1440 and 390, the second Night pass with the glow flattened.
    - _Requirements: 10.1-10.3, 10.6_
  - **Gate:** `bun run e2e` passes in full with no console error or warning in any station case; every changed check is listed.

- [ ] 8. Docs and screenshots
  - [ ] 8.1 `design/DESIGN.md`: the new first view (1440 sketch with the field over 8 columns, 390 sketch with the collapsed dock, the hint, the eyebrow, the empty-field demo button), the effects and the motion tokens with their reduced-motion forms, "the ghost field is not sticky", and the onboarding section's "opens from the hint". `docs/yamnet.md`: the WASM backend section (op check, import path, sizes, time per frame from tasks 2.2 and 2.6).
    - _Requirements: 11.6_
  - [ ] 8.2 `README.md` and `docs/devpost.md`: retake the screenshots (Night first, from the production build): the empty field with the demo button, and the three ghosts after the demo, at 1440 and 390, in Day and Night; update the Onboarding paragraph, the "How it works" diagram and Stack line (WASM in the station, CPU in the Node tests), the Latency section and the numbers from task 2.6 (or mark the WebGL numbers as measured on WebGL), the test counts and the cached size. Keep the honest-limits paragraph and add: effects and the demo are not tested on phones or with users. Change `e2e/station.spec.ts` "README shots" to take the first-view shots after the demo. Look at each picture against `design/DESIGN.md` and fix mismatches.
    - _Requirements: 11.5, 8.10_
  - [ ] 8.3 `.kiro/steering/structure.md`: list the new files and say the intro opens from the hint; `.kiro/steering/tech.md`: the station runs YAMNet on WASM and the Node tests on CPU. Change no other steering file.
    - _Requirements: 11.7_
  - **Gate:** `tests/readme.test.ts`, `tests/writeup.test.ts`, `tests/ui` and `tests/docker.test.ts` pass; `typecheck` passes.

- [ ] 9. Review and final gate
  - [ ] 9.1 Check the diff: `src/audio`, `src/bearing`, `src/haptics`, `src/events`, `src/band` and `src/pwa` unchanged; `runner.ts`, `live.ts`, `settings.ts` and the flag logic of `onboarding.ts` unchanged; `listen.ts` changed only by `data-listening`; `package.json` has one new dependency, pinned; no `console`, `Math.random` or `Date` in the new pure files; every `@keyframes` inside `prefers-reduced-motion: no-preference`; no external URL; the only stored keys are `banshee-band.settings.v1` and `banshee-band.onboarded.v1`; the footer's aid sentence unchanged; no `position: sticky` on the field; the amended texts of `listening-station`, `onboarding` and `ghost-renderer` are edited in place or noted.
    - _Requirements: 1.1-1.7, 7.1_
  - [ ] 9.2 Run `bun run typecheck`, `bun run test`, `bun run e2e` and `bun run build`. All four must be green. Run `bun run hooks:spec-tests`; if a requirement can only be checked by review (the diff check, the screenshots), add it to `scripts/hooks/spec-gaps.json` with its reason. Write the commit summary: what is built, the e2e checks that changed and why, the measured WASM numbers, and the five choices under "Choices of this design that need a yes or no" in `design.md`.
    - _Requirements: 11.8, 11.4_
  - **Gate:** all four commands exit 0; `bun run hooks:spec-tests` passes; the diff matches 9.1.

- [x] 10. Wrist strip, phone dock and phone vibration (added after the build)
  - [x] 10.1 Mount the wrist strip in the ghost field's head with `mountBuzzStrip` in `src/station/buzz-strip.ts`: a left and a right motor lit with the pattern as it plays, from the same `HapticCommand` and timing as the band simulator, and the name of the last pattern in words. It holds no focusable element and is not a live region. Under reduced motion it shows the playing state as a static change.
    - `e2e/station.spec.ts`: the 1440 x 900 layout with the Phone band card and its Pair a phone pill in the first view, and the 390 x 844 dock that lays over the field without squeezing it, with the Try a sound chips in two rows.
    - _Requirements: 12_
  - [x] 10.2 Count phone vibration as an output only on a touch device, so a desktop browser that exposes `navigator.vibrate` and has no motor does not claim it. The output pill reads "Phone vibration" with a phone glyph and no warning triangle.
    - `e2e/station.spec.ts`: "a desktop without touch" does not claim phone vibration.
    - `tests/station/status.test.ts`: the "Phone vibration" pill with a phone glyph.
    - _Requirements: 12_
  - [x] 10.3 Merge a repeated sound into one ghost marked x2, and run the three-clip demo through the strip and the dock.
    - `tests/ghosts/repeat.test.ts`: repeats merged as x2.
    - `e2e/demo.spec.ts`: the demo at 1440 x 900 and 390 x 844.
    - _Requirements: 12_
  - **Gate:** `tests/station/status.test.ts` and `tests/ghosts/repeat.test.ts` pass; `e2e/station.spec.ts` and `e2e/demo.spec.ts` pass at 1440 x 900 and 390 x 844; `typecheck`, `test` and `bun run build` pass.
