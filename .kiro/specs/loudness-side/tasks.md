# Tasks: Loudness side

Write the test first, see it fail for the right reason, then implement. Requirement numbers refer to `requirements.md`. Do not add dependencies. Tests use literal numbers for the values the requirements fix. Before task 1 read `.kiro/steering/*.md`, `.kiro/specs/gcc-phat-bearing/requirements.md` (Requirement 6), `.kiro/specs/haptic-priority-engine/requirements.md` (Requirement 5), `src/station/stereo.ts`, `src/haptics/side.ts`, `src/haptics/constants.ts`, `src/bearing/loudness.ts` and `src/bearing/constants.ts`. Change only `src/station/stereo.ts`, `src/haptics/side.ts`, `src/haptics/constants.ts`, the tests named below (plus the three listed in 3.1) and this folder. Do not run the e2e tests, do not start servers, do not commit.

- [x] 1. Tests first
  - [x] 1.1 In `tests/station/stereo.test.ts`: `FAR_CHANNEL_GAIN` is 0.5; `'left'` gives left `[1, 2, 3, 4, 0, 0, 0]` and right `[0, 0, 0, 0.5, 1, 1.5, 2]`; `'right'` is swapped; the near channel equals the plain delay-only near channel; `'centre'` has no gain (within the dither); a steady 3 kHz sine from `'left'` and from `'right'` through the real estimator and `sideOf` gives `'left'` and `'right'`. Change the two old delay tests to the new far-channel values.
    - _Requirements: 1.1-1.6_
  - [x] 1.2 In `tests/haptics/side.test.ts`: replace the "loudness is unknown" case with the new rule: confidence 0.39 and 0.4; bearings -15.01, -15, 15, 15.01; null, NaN and bad confidence values for a loudness bearing; `'none'` and `'gcc-phat'` unchanged.
    - _Requirements: 2.2-2.5, 3.1-3.3_
  - [x] 1.3 In `tests/haptics/properties.test.ts`: property 2 keeps `'none'` and a gcc-phat confidence below 0.8; add the property of Requirement 4.2.
    - _Requirements: 4.2_
  - [x] 1.4 In `tests/haptics/constants.test.ts`: `LOUDNESS_SIDE_CONFIDENCE` is 0.4.
    - _Requirements: 2.1_
  - [x] 1.5 Run the four test files and see them fail.
- [x] 2. Code
  - [x] 2.1 Add `FAR_CHANNEL_GAIN` and the gain in `src/station/stereo.ts`.
    - _Requirements: 1.1-1.5_
  - [x] 2.2 Add `LOUDNESS_SIDE_CONFIDENCE` to `src/haptics/constants.ts` and the new rule to `src/haptics/side.ts`.
    - _Requirements: 2.1-2.5, 3.1-3.3_
- [x] 3. Check
  - [x] 3.1 Run `bunx vitest run tests/station/stereo.test.ts tests/haptics tests/bearing tests/ghosts tests/station` and `bun run typecheck`. Three other tests still said a loudness bearing is unknown and were changed to a loudness bearing below confidence 0.4 (or inside the centre zone), because the gate command runs them: `tests/ghosts/layout.test.ts` ("puts an uncertain ghost at the centre"), `tests/ghosts/properties.test.ts` ("draws an uncertain ghost at the centre") and `tests/haptics/engine.test.ts` ("side 'unknown' is a side of its own").
    - _Requirements: 4.3, 5.1, 5.2_
  - **Gate:** the vitest command and `bun run typecheck` pass; only the files named above changed.
