# Tasks: Demo autoplay

Write the test first, see it fail for the right reason, then implement. Run `bun run test`, `bun run typecheck` and `bun run hooks:spec-tests` at every gate, one at a time. The reviewer runs `bun run e2e` and `bun run build`: the builder cannot run Playwright, so the e2e task is ticked when the spec file is written. Requirement numbers refer to `requirements.md`.

- [x] 1. Failing tests first
  - [x] 1.1 Write `tests/station/autoplay.test.ts`: `shouldAutoplay` for all sixteen inputs, the key, and the flag read and write with a map storage, a null storage and a throwing storage.
    - `tests/station/autoplay.test.ts`
    - _Requirements: 1.2-1.4, 1.6_
  - [x] 1.2 Extend `tests/station/demo-view.test.ts`: `loadingText` (percent rounded down, clamped, not finite), `DEMO_QUEUED`, the view with progress and with queued, and that queued is ignored when not loading.
    - `tests/station/demo-view.test.ts`
    - _Requirements: 3.2, 3.3, 3.6_
  - [x] 1.3 Write `tests/classify/progress.test.ts`: `createClassifier` with `onProgress` reports fractions in 0 to 1 ending at 1, and a throwing callback does not break the load.
    - `tests/classify/progress.test.ts`
    - _Requirements: 3.1_
  - [x] 1.4 Write `tests/station/demo-stop.test.ts`: the Stop demo pill source (secondary pill, "Stop demo", square glyph, `aria-hidden`, hidden at first), its CSS, and the station wiring (stop flag checked in `runDemo`, flag set before an autoplay, no `webdriver`, listeners removed, queue wins over autoplay).
    - `tests/station/demo-stop.test.ts`
    - _Requirements: 1.5-1.8, 2.1-2.5, 3.4-3.5_
  - [x] 1.5 Add `autoplay.ts` to the pure files of `tests/station/boundaries.test.ts`.
    - `tests/station/boundaries.test.ts`
    - _Requirements: 3.6_
  - [x] 1.6 Write `e2e/demo-autoplay.spec.ts`: first visit autoplays and Stop demo stops it; a second visit does not; reduced motion keeps the button; a click before the model is ready prevents it; a press while loading queues it.
    - `e2e/demo-autoplay.spec.ts`
    - _Requirements: 1.1, 1.3, 2.2, 3.3, 3.4, 4.3_
  - **Gate:** the new unit tests fail for the right reason (missing modules and exports).

- [x] 2. The pure parts
  - [x] 2.1 Write `src/station/autoplay.ts`.
    - `tests/station/autoplay.test.ts`, `tests/station/boundaries.test.ts`
    - _Requirements: 1.2-1.4, 3.6_
  - [x] 2.2 Extend `src/station/demo-view.ts` (`DEMO_QUEUED`, `loadingText`, `progress` and `queued` in `demoView`).
    - `tests/station/demo-view.test.ts`
    - _Requirements: 3.2, 3.3, 3.6_
  - [x] 2.3 `onProgress` in `src/classify/types.ts` and `src/classify/classifier.ts`.
    - `tests/classify/progress.test.ts`
    - _Requirements: 3.1_
  - **Gate:** the three test files pass; `typecheck` passes.

- [x] 3. The station
  - [x] 3.1 Write `src/station/demo-stop.ts` and its rules in `src/station/station.css`.
    - `tests/station/demo-stop.test.ts`
    - _Requirements: 2.1, 2.4, 2.5_
  - [x] 3.2 `src/station/empty-field.ts`: `setProgress`, `setQueued`, and a press while loading calls `onDemo`.
    - `tests/station/demo-stop.test.ts`
    - _Requirements: 3.2, 3.3_
  - [x] 3.3 `src/station/station.ts`: the Stop demo pill and `stopRequested` in `runDemo`, `startDemo` with the queue, the interaction listeners, the autoplay after the preload, progress to the button.
    - `tests/station/demo-stop.test.ts`, `tests/station/demo.test.ts`
    - _Requirements: 1.1, 1.3-1.8, 2.2-2.3, 3.2-3.5_
  - **Gate:** `bun run test`, `bun run typecheck` and `bun run hooks:spec-tests` pass, one at a time.

- [ ] 4. Reviewer
  - [ ] 4.1 Set up `e2e/fixtures.ts` (done: the autoplay flag before every page unless `autoplay: true`), list `autoplay.ts`, `demo-stop.ts` and `demo-autoplay` in `structure.md`, the README and `docs/devpost.md`, update the e2e specs that press a loading button (`e2e/demo.spec.ts` "ignores a press"), then run `bun run e2e` and `bun run build`.
    - `e2e/demo-autoplay.spec.ts`
    - _Requirements: 4.3-4.5_
