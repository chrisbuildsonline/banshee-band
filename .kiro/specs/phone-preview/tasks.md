# Tasks: Phone preview

Write the test first, see it fail for the right reason (a missing module, a missing rule), then implement. Run `bun run test`, `bun run typecheck` and `bun run hooks:spec-tests` at every gate, one at a time. The reviewer runs `bun run e2e` and `bun run build`. Requirement numbers refer to `requirements.md`. Before task 1 read the steering files, `src/station/phone-mirror.ts`, `station.ts`, `src/relay/phone-view.ts`, `phone-pattern.ts`, `src/ui/phone-page.css` and `station.css`.

- [x] 1. The view model
  - [x] 1.1 `tests/station/phone-preview.test.ts`: ticks from the pattern (left, right, centre; widths in proportion), urgent only for high, edge, arrow, the two titles, the idle view; fast-check properties for ticks in order, never overlapping, count equal to the pulses.
    - `tests/station/phone-preview.test.ts`
    - _Requirements: 2.1-2.5, 4.1, 6.2_
  - **Gate:** the tests fail because `src/station/phone-preview.ts` does not exist.
  - [x] 1.2 `src/station/phone-preview.ts`. Make 1.1 pass.
    - `tests/station/phone-preview.test.ts`
    - _Requirements: 2.1-2.5_
  - **Gate:** `tests/station/phone-preview.test.ts` passes.

- [x] 2. Styles and wiring tests, then the view
  - [x] 2.1 `tests/station/phone-preview-styles.test.ts`: the two-column grid with the 240 px column from 720 px, hidden below 720 px, tokens only, keyframes inside no-preference, loops at least 333 ms, the urgent screen tokens, `station.ts` mounts the preview and not the mirror, the phone card has `onPaired`.
    - `tests/station/phone-preview-styles.test.ts`
    - _Requirements: 1.1, 1.3-1.5, 3.4, 4.2, 4.3, 5.2-5.4, 6.2_
  - [x] 2.2 `src/station/phone-preview-view.ts` and `phone-preview.css`. Make 2.1 pass.
    - `tests/station/phone-preview-styles.test.ts`
    - _Requirements: 1.1, 1.3, 3.1-3.7, 5.1-5.4_
  - [x] 2.3 `station.ts` and `phone-card.ts`: mount the preview in the card, feed it from the simulator output, follow the pairing.
    - `tests/station/phone-preview-styles.test.ts`
    - _Requirements: 1.4, 4.1-4.3_

- [x] 3. Remove the small mirror
  - [x] 3.1 `tests/station/phone-mirror.test.ts` becomes the check that the station no longer mounts the mirror and `magic.css` has no `.bb-mirror`; `tests/ui/magic-styles.test.ts` drops the mirror's keyframes.
    - `tests/station/phone-mirror.test.ts`
    - _Requirements: 1.4, 6.2_
  - [x] 3.2 Remove the mirror from `magic.css` and cut `phone-mirror.ts` to an empty module.
    - `tests/ui/magic-styles.test.ts`
    - _Requirements: 1.4_

- [x] 4. The e2e specs
  - [x] 4.1 `e2e/phone-preview.spec.ts`: 1440 x 900 after Play the demo (Baby, urgent screen, up arrow, tick count, title, right of the canvas inside the card above the fold, canvas at least 460 px, reduced motion); 390 x 844 hidden; axe in Night; screenshot `phone-preview-1440-night.png`.
    - `e2e/phone-preview.spec.ts`
    - _Requirements: 1.1-1.3, 3.1, 3.4, 4.1, 5.2, 5.5, 6.3_
  - [x] 4.2 `e2e/magic-motion.spec.ts` drops the mirror tests and keeps the ripple and reduced motion tests; `e2e/fast-hero.spec.ts` expects a canvas at least 460 px wide.
    - `e2e/magic-motion.spec.ts`
    - _Requirements: 1.2, 6.3_

- [ ] 5. Docs the builder agent cannot write
  - [ ] 5.1 The reviewer deletes `src/station/phone-mirror.ts` and `tests/station/phone-mirror.test.ts`, updates `structure.md`, the README spec list and `docs/devpost.md` (24 specs), and runs `bun run e2e` and `bun run build`.
    - `tests/readme.test.ts`
    - _Requirements: 6.4, 6.5_

- **Gate:** `bun run test`, `bun run typecheck` and `bun run hooks:spec-tests` pass, one at a time (until task 5, `tests/readme.test.ts` and `tests/writeup.test.ts` fail on the spec list and the spec count only). The reviewer runs `bun run e2e` (including `e2e/phone-preview.spec.ts`) and `bun run build`.
