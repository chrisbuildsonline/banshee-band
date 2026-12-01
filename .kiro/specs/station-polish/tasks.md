# Tasks: Station polish

Write the test first, see it fail for the right reason (a missing export, a wrong text, a rule that is not there), then implement. Run `bun run typecheck`, `bun run test` and `bun run hooks:spec-tests` at every gate, one at a time. The reviewer runs `bun run e2e` and `bun run build`. Requirement numbers refer to `requirements.md`. Tests use literal strings and numbers for the values the requirements fix. Before task 1 read the steering files, `.kiro/specs/phone-band/requirements.md` (7, 18, 19), `.kiro/specs/listening-station/requirements.md`, `src/station/phone-card.ts` and `.css`, `src/station/station.css`, `pipeline-view.ts`, `format.ts`, `list.ts`, `src/band/simulator.ts` and `.css`, `index.html`, and the tests and e2e specs named below.

- [x] 1. The failing unit tests first
  - [x] 1.1 `tests/station/format.test.ts`: `stageTimeText` (null, 0, 3.46, 41.2, NaN), `latencyFigure` for the three kinds with literals, `LATENCY_NOTES` texts, `EMPTY_ALERT_HINT`, `EMPTY_LIST_TEXT` and `EMPTY_ALERT_TEXT`.
    - _Requirements: 3.3, 5.5_
  - [x] 1.2 `tests/band/motor-view.test.ts`: `peakPercent` for the knock command shape (levels 0.8 and 0.24: 80 and 24), an empty list, all-zero levels and NaN; `motorView` for idle, playing (including a rest at 0), ended with a peak and ended with a peak of 0; `PEAK_CAPTION`.
    - _Requirements: 4.1-4.5, 4.7_
  - [x] 1.3 `tests/band/segment-player-end.test.ts`: `onEnd` after the final 0/0, after a `stop()` of a playing command, after an empty command, never for a replaced command, never for a `stop()` with nothing playing, a throwing `onEnd` ignored.
    - _Requirements: 4.4, 4.7_
  - [x] 1.4 `tests/station/phone-card.test.ts`: the four preview constants.
    - _Requirements: 1.1-1.3, 1.7_
  - [x] 1.5 `tests/station/station-polish-styles.test.ts`: the offline line has no `display: none` and is `visibility: hidden` until `data-offline-ready`; the empty alerts card rules; the preview dialog, the empty latency number and the motor caption use tokens only; the old preview summary rule is gone.
    - _Requirements: 1.5, 1.6, 2.1, 2.3, 5.1, 5.2_
  - **Gate:** the new and changed unit tests fail for the right reason before task 2 (missing exports, the old texts).

- [x] 2. The e2e specs and the expectations the change breaks
  - [x] 2.1 `e2e/pair-overlay.spec.ts`: the preview dialog at 1440 x 900 and 390 x 844 (button, dialog name, iframe titled "Phone band preview" with the source, caption, Close, centred within 2 px, whole frame and Close inside the viewport, Escape and Close, iframe removed, focus back on the button, example alerts, axe in Night and Day).
    - _Requirements: 1.1-1.6, 6.2_
  - [x] 2.2 `e2e/station-polish.spec.ts`: the offline line (title section and ghost field top before and after `data-offline-ready`), the empty pipeline (no number, no "— ms"), the motor cards on `/band.html` with `page.clock` (Off, live level, Peak of the last pattern, next pattern, live region unchanged), the empty alerts card (hint, collapsed height, roles kept, first sound), and the screenshots `polish-1440-night.png` (full page) and `polish-390-night.png`.
    - _Requirements: 2.1-2.3, 3.1-3.4, 4.1-4.6, 5.1-5.4, 6.2_
  - [x] 2.3 Update `e2e/station.spec.ts`, `e2e/a11y.spec.ts`, `e2e/latency.spec.ts` and `e2e/band.spec.ts` where they read "summary:No phone? Preview the phone band", "— ms", "0", "0%" after the end, "No sounds yet. Choose a sound to try." as visible text, or the figure text before the first run.
    - _Requirements: 1.1, 3.1, 3.4, 4.1, 4.3, 5.1, 6.2_
  - **Gate:** the specs typecheck (`bun run typecheck`). The reviewer runs them.

- [x] 3. Preview dialog and offline line
  - [x] 3.1 `src/station/phone-card.ts` and `phone-card.css`: the constants, the button, the dialog, the iframe made on open and removed on close, focus back. Make task 1.4 and the preview part of 1.5 pass.
    - `tests/station/phone-card.test.ts`, `tests/station/station-polish-styles.test.ts`.
    - _Requirements: 1.1-1.7_
  - [x] 3.2 `src/station/station.css`: the offline line keeps its space. Make the offline part of 1.5 pass.
    - `tests/station/station-polish-styles.test.ts`.
    - _Requirements: 2.1-2.3_
  - **Gate:** `tests/station/phone-card.test.ts`, `tests/station/station-polish-styles.test.ts`, `tests/station/boundaries.test.ts` pass; `typecheck` passes.

- [x] 4. Empty pipeline and empty alerts card
  - [x] 4.1 `src/station/format.ts` and `src/station/latency-notes.ts` (the note texts name the fetch and the microphone window, which the pure `format.ts` keeps out of its source): `LATENCY_NOTES`, `stageTimeText`, `latencyFigure`, `EMPTY_ALERT_HINT`, `EMPTY_LIST_TEXT`, `EMPTY_ALERT_TEXT`. Make task 1.1 pass.
    - `tests/station/format.test.ts`, `tests/station/boundaries.test.ts`.
    - _Requirements: 3.3, 5.5_
  - [x] 4.2 `src/station/pipeline-view.ts` and the `.bb-latency__number--empty` rule: no number and no "— ms" before the first run. `tests/station/latency-styles.test.ts` keeps passing unchanged.
    - `tests/station/format.test.ts`, `tests/station/latency-styles.test.ts`.
    - _Requirements: 3.1-3.4_
  - [x] 4.3 `src/station/list.ts` and `station.css`: the hint, `data-empty`, the collapsed card. Make the alerts part of 1.5 pass.
    - `tests/station/station-polish-styles.test.ts`, `tests/station/format.test.ts`.
    - _Requirements: 5.1-5.5_
  - **Gate:** `tests/station/*` pass; `typecheck` passes.

- [x] 5. Motor cards
  - [x] 5.1 `src/band/segment-player.ts`: the optional `onEnd`. Make task 1.3 pass.
    - `tests/band/segment-player-end.test.ts`, `tests/band/segment-player.test.ts`.
    - _Requirements: 4.4, 4.7_
  - [x] 5.2 `src/band/motor-view.ts`, `simulator.ts` and `simulator.css`: Off, live, peak and the caption; export from `src/band/index.ts`. Make task 1.2 pass.
    - `tests/band/motor-view.test.ts`, `tests/band/styles.test.ts`, `tests/band/boundaries.test.ts`.
    - _Requirements: 4.1-4.7_
  - **Gate:** `tests/band/*` pass; `typecheck` passes.

- [ ] 6. The whole suite
  - [ ] 6.1 Run `bun run typecheck`, `bun run test` and `bun run hooks:spec-tests`, one at a time. `typecheck` and `hooks:spec-tests` pass. `bun run test` passes except two doc checks that the builder agent may not fix (its write scope stops at `src`, `tests`, `e2e`, `.kiro/specs`, `design` and `public`): `tests/readme.test.ts` needs `station-polish` in the README spec list, and `tests/writeup.test.ts` needs "22 specs" (not "21 specs") in `docs/devpost.md`. Tick this task when the reviewer has made both edits and `bun run test` is green.
    - `tests/station/station-polish-styles.test.ts`, `tests/band/motor-view.test.ts`.
    - _Requirements: 6.1, 6.3, 6.4, 6.5_
  - **Gate:** all three commands exit 0 once the README and `docs/devpost.md` name the new spec. The reviewer runs `bun run e2e` and `bun run build`.
