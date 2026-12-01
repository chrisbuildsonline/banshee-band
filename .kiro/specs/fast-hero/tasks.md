# Tasks: Fast hero

Write the test first, see it fail for the right reason (a missing export, a wrong value, a missing word), then implement. Run `bun run typecheck`, `bun run test` and `bun run hooks:spec-tests` at every gate, one at a time. The reviewer runs `bun run e2e` and `bun run build`: the builder cannot run Playwright, so the e2e tasks below are ticked when the spec file is written and its expectations are updated, and the reviewer's run is the last task. Requirement numbers refer to `requirements.md`. Before task 1 read `.kiro/specs/ghost-first/requirements.md` (Requirements 4, 5, 6, 8), `.kiro/specs/ghost-axis/requirements.md`, `src/station/station.ts`, `src/station/empty-field.ts`, `src/station/hint.ts`, `src/station/station.css`, `src/ghosts/constants.ts`, `src/ghosts/layout.ts`, `src/classify/classifier.ts`, `index.html`, `tests/station/`, `tests/ghosts/`, `e2e/demo.spec.ts`, `e2e/station.spec.ts` and `e2e/fixtures.ts`.

- [x] 1. The failing tests first
  - [x] 1.1 Write `tests/station/demo-view.test.ts`: `demoView` for loading (the words "Loading the listener…", spinner, `aria-busy`, `aria-disabled`, no play icon), ready ("Play the demo", the play icon, neither attribute), busy only (`aria-disabled` without `aria-busy`), a property over the four states, the one loading constant, and the Listen sentence "Listens on this device only. Nothing is recorded or sent."
    - _Requirements: 1.4-1.6, 1.9, 2.5, 6.1_
  - [x] 1.2 Write `tests/station/fast-hero-styles.test.ts`: the spinner rule (accent ring, round, tokens only), `--bb-motion-spin` 1000ms with `@keyframes` inside `no-preference` and `0s` under reduced motion, the `[hidden]` rules for the spinner and the play icon, no subtitle rule, the canvas floor (`--bb-space-8` times 8.75) and the card padding and `min-height` clamp from 720 px, the key row in grid row 5 over 8 columns and the pipeline in row 6, and the hint `display: none` at the base and `display: flex` from 720 px.
    - _Requirements: 2.1-2.5, 5.1-5.2, 5.4-5.5, 6.2_
  - [x] 1.3 Update `tests/ghosts/layout.test.ts`, `tests/ghosts/properties.test.ts` and `tests/ghosts/constants.test.ts` for `GHOST_BOX_MAX_PX` 120 and the padding limit (low 120, medium 144 and urgent 144 in a 600 x 400 field; `ghostBasePx` in [32, 120]; a box never wider than `2 * (90 - glow)`; a growth property that never goes down), and add the demo-size cases (a 760 x 590 field with three rows: medium at least 80, urgent at least 140). Add `boxText` to `tests/ghosts/text.test.ts`.
    - _Requirements: 4.1-4.5, 8.1_
  - [x] 1.4 Extend `tests/station/demo.test.ts`: `planDemo(0, t, t)` is `t` for any `t`, and `runDemo` awaits only the clip list before its first run and sleeps only when the plan says to wait. Add `demo-view.ts` to the pure files of `tests/station/boundaries.test.ts`.
    - _Requirements: 3.1-3.4, 1.9_
  - [x] 1.5 Write `e2e/fast-hero.spec.ts`: the loading state on a cold load and its change to Play the demo (the ring, the words, `aria-busy`, `aria-disabled`, a press that does nothing, the ring turning once per second, still under reduced motion), a chip pressed during the load, press to first ghost under 1000 ms on a warm load, the canvas at least 720 x 560 above the fold at 1440 x 900 and at least 460 px high at 390 x 844, the knock at least 80 px and the baby at least 140 px after the demo (read from `data-box`), the key row under the Recent row, the hint absent at 390 and Show intro again reachable, and the two screenshots `e2e/screenshots/hero-1440-night.png` and `e2e/screenshots/hero-390-night.png`.
    - _Requirements: 1.1-1.8, 2.1-2.6, 3.1, 4.3, 5.1-5.6, 6.1-6.3, 7.1-7.4_
  - **Gate:** the new and changed unit tests fail for the right reason before task 2 (a missing `demo-view.ts`, the old 72 limit, a missing `boxText`, the old sentence, the spinner and key row rules missing from the CSS).

- [x] 2. The loading state
  - [x] 2.1 Write `src/station/demo-view.ts` (`DEMO_LABEL`, `DEMO_LOADING`, `LOADING_LISTENER`, `demoView`) and make `src/station/empty-field.ts` render it: a `span.bb-shimmer__spinner` (`aria-hidden`), the play icon, the label, `aria-disabled`, `aria-busy` and `data-loading`.
    - `tests/station/demo-view.test.ts`, `tests/station/boundaries.test.ts`.
    - _Requirements: 1.4-1.6, 1.9_
  - [x] 2.2 Add the spinner and the `[hidden]` rules to `src/station/station.css`, the `--bb-motion-spin` token to `src/ui/tokens.css` (and its `0s` under reduced motion) and to `design/DESIGN.md`.
    - `tests/station/fast-hero-styles.test.ts`.
    - _Requirements: 2.1-2.5_
  - **Gate:** `tests/station/demo-view.test.ts`, `tests/station/fast-hero-styles.test.ts` and `tests/station/boundaries.test.ts` pass; `typecheck` passes.

- [x] 3. Preload
  - [x] 3.1 In `src/station/station.ts`: `loadClassifier` starts the one `createClassifier` promise, owns the demo button's loading state (`setLoading(true)` at the start, `false` when it settles), `setRunning` no longer sets it, `runDemo` no longer resets it, and `void loadClassifier().catch(() => undefined)` runs at the end of `mountStation`. `LOADING_MODEL` is `LOADING_LISTENER`. Check that `runDemo` waits for nothing but the clip list.
    - `tests/station/demo.test.ts`.
    - _Requirements: 1.1-1.3, 1.6-1.8, 3.1-3.4_
  - **Gate:** `tests/station/demo.test.ts` and `tests/station/runner.test.ts` pass; `typecheck` passes.

- [x] 4. Bigger ghosts
  - [x] 4.1 `GHOST_BOX_MAX_PX` 120 in `src/ghosts/constants.ts`; the padding limit `2 * (FIELD_PADDING_X - glowBlur)` in `layoutGhost` (`src/ghosts/layout.ts`).
    - `tests/ghosts/layout.test.ts`, `tests/ghosts/properties.test.ts`, `tests/ghosts/constants.test.ts`.
    - _Requirements: 4.1-4.5_
  - [x] 4.2 `boxText` in `src/ghosts/text.ts`, exported from `src/ghosts/index.ts`; `data-box` on each list item in `src/ghosts/field.ts`.
    - `tests/ghosts/text.test.ts`.
    - _Requirements: 8.1-8.2_
  - **Gate:** `tests/ghosts/*` pass; `typecheck` passes.

- [x] 5. The ghost field is the hero, and less copy
  - [x] 5.1 In `src/station/station.css`: the card's padding (16 px) and gaps, the `min-height` clamp in place of the fixed `height`, the canvas floor of 560 px, `--bb-field-max` 760px in `src/ui/tokens.css` and `design/DESIGN.md`, the key row in grid row 5 and the pipeline in row 6, the key caption style, the hint hidden below 720 px, the subtitle rules removed.
    - `tests/station/fast-hero-styles.test.ts`.
    - _Requirements: 5.1-5.6, 6.2_
  - [x] 5.2 In `src/station/station.ts`: no field subtitle, the key row (caption, key, side-unknown note, `data-ghost-foot`) appended to the side column. In `src/station/listen.ts`: the new `LISTEN_NOTE`.
    - `tests/station/demo-view.test.ts`, `tests/station/fast-hero-styles.test.ts`.
    - _Requirements: 5.4-5.5, 6.1_
  - [x] 5.3 How it works on a phone: no code (Settings already has "Show intro again", `ghost-first` Requirement 2.7); `e2e/fast-hero.spec.ts` opens the intro that way at 390 x 844.
    - `e2e/fast-hero.spec.ts`.
    - _Requirements: 6.3-6.4_
  - **Gate:** `tests/station/*` and `tests/ui/*` pass; `typecheck` passes.

- [x] 6. The other e2e specs and the docs
  - [x] 6.1 Update the e2e expectations the change breaks: `e2e/station.spec.ts` (the model is requested at load, the Listen sentence, the key row's locator, the failed-clip test holds the model file, the tab order waits for the ready button), `e2e/demo.spec.ts` (the loading test holds the model before the page opens, the other tests wait for the ready button), `e2e/a11y.spec.ts` (the tab order waits for the ready button) and `e2e/live.spec.ts` (the Listen sentence).
    - `e2e/station.spec.ts`, `e2e/demo.spec.ts`, `e2e/a11y.spec.ts`, `e2e/live.spec.ts`.
    - _Requirements: 7.1-7.4, 9.3_
  - [x] 6.2 Docs inside the builder's write scope: `design/DESIGN.md` lists `--bb-motion-spin` and `--bb-field-max` 760px.
    - `tests/readme.test.ts`.
    - _Requirements: 9.4_
  - [ ] 6.3 Docs outside the builder's write scope, for the reviewer: add `fast-hero` to the README's list of specs (the list in "Built with Kiro"), change `docs/devpost.md` to "21 specs", and list `demo-view.ts` in `.kiro/steering/structure.md` (and `fast-hero` next to `ghost-axis` in its specs line).
    - `tests/readme.test.ts`, `tests/writeup.test.ts`.
    - _Requirements: 9.4-9.5_
  - **Gate:** `bun run typecheck`, `bun run test` and `bun run hooks:spec-tests` pass, one at a time, once task 6.3 is done (until then `tests/readme.test.ts` and `tests/writeup.test.ts` fail only on the missing `fast-hero` mention and the spec count).

- [ ] 7. Reviewer
  - [ ] 7.1 Run `bun run e2e` and `bun run build`: `e2e/fast-hero.spec.ts` first (the warm press-to-ghost time, the canvas 720 x 560 above the fold at 1440 x 900, the canvas 460 px at 390 x 844, the ghost boxes), then the whole suite. Check the two hero screenshots. If the canvas or the fold check misses by a few pixels, adjust the head (the wrist strip's caption) and not the floors.
    - `e2e/fast-hero.spec.ts`.
    - _Requirements: 9.6_
