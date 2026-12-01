# Requirements: Loudness side (loudness-side)

## Introduction

In Try a sound, a steady tone such as the smoke alarm played from the left shows "Side unknown". Three facts cause it:

1. The simulated stereo pair (`buildStereo` in `src/station/stereo.ts`) only delays the far channel by 3 samples. A steady tone has no clear time difference, so GCC-PHAT confidence stays below `minConfidence` and `src/bearing` falls back to the loudness (level difference) bearing.
2. The pair has no level difference (ILD 0 dB), so that loudness bearing is 0 with confidence 0.
3. `sideOf` in `src/haptics/side.ts` turns every `'loudness'` bearing into `'unknown'`, whatever its value.

A real head shadow makes the far microphone quieter. The simulation should do the same, and a clear level difference should place the sound. A level difference never proves "centre", so inside the centre zone a loudness bearing stays unknown.

This feature changes `buildStereo`, `sideOf` and one new constant in each of `src/station/stereo.ts` and `src/haptics/constants.ts`. It does not change `src/bearing`, the haptic engine, the band, the ghosts or any UI text.

### Amended earlier criteria

This feature amends the rule "every loudness bearing is unknown". It replaces these earlier criteria:

- `.kiro/specs/haptic-priority-engine/requirements.md`, Requirement 5.2 (`'loudness'` or `'none'` gives `'unknown'`): now only `'none'` is always unknown; `'loudness'` follows Requirement 2 below.
- Requirement 5.5 of the same spec (never a known side for an input that 5.2 to 5.4 call unknown): it now refers to the amended 5.2.
- Requirement 11.3 (unit tests for `'loudness'` sources) and 11.5.2 (property: `'loudness'` or `'none'`, or a confidence below 0.8, never gives `sideKnown`): `'loudness'` moves out of those checks into the new tests of this feature.
- `.kiro/specs/listening-station` and `.kiro/specs/gcc-phat-bearing` statements that a loudness result gives an unknown side (for example the dither note for the centre clip in `src/station/stereo.ts`, and Requirement 11.5 text on mono, "which means unknown side"): the mono and centre cases are still unknown, because bearing 0 is inside the centre zone and confidence is 0.
- The "buildStereo" criteria of `.kiro/specs/listening-station` (the far channel is the delayed copy with no gain): the far channel now also has gain `FAR_CHANNEL_GAIN`.

Requirement 3 below keeps `'gcc-phat'` and `'none'` as before.

## Requirements

### Requirement 1: Simulated head shadow in `buildStereo`

**User story:** As a user of Try a sound, I want a clip from the left or the right to be quieter on the far side, as with a real head, so that a steady tone is placed.

#### Acceptance criteria

1. `src/station/stereo.ts` SHALL export the constant `FAR_CHANNEL_GAIN` with the value 0.5 (about -6 dB), with a doc comment.
2. WHEN `side` is `'left'` or `'right'`, `buildStereo` SHALL multiply every sample of the delayed (far) channel by `FAR_CHANNEL_GAIN`. The near channel SHALL be unchanged: the same samples as before, followed by the 3 zero samples for `'left'` and preceded by none.
3. The delay stays `SIDE_DELAY_SAMPLES` (3). Both channels keep the same length, `mono.length + 3`, or 0 for an empty clip.
4. WHEN `side` is `'centre'`, `buildStereo` SHALL be unchanged: no gain, no delay, the same seeded dither as before.
5. `buildStereo` SHALL stay pure and deterministic, SHALL return new arrays and SHALL NOT change `mono`.
6. For a steady 3 kHz sine, the real estimator of `src/bearing` on `toStereoFrames(buildStereo(sine, side), 16000)` SHALL give a bearing that `sideOf` maps to `'left'` for `'left'` and `'right'` for `'right'`.

### Requirement 2: A level difference places the sound

**User story:** As a user, I want the band and the text to name the side when the level difference is clear, even when the delay is not usable.

#### Acceptance criteria

1. `src/haptics/constants.ts` SHALL export `LOUDNESS_SIDE_CONFIDENCE` with the value 0.4, with a doc comment.
2. WHEN `bearingSource` is `'loudness'`, `bearingDeg` is a finite number and the bearing confidence is a finite number with `LOUDNESS_SIDE_CONFIDENCE <= confidence <= 1`, `sideOf` SHALL return `'left'` when `bearingDeg < -CENTRE_DEG` and `'right'` when `bearingDeg > CENTRE_DEG`.
3. WHEN `bearingSource` is `'loudness'` and `|bearingDeg| <= CENTRE_DEG` (edges included), `sideOf` SHALL return `'unknown'`. A level difference alone never gives `'centre'`.
4. WHEN `bearingSource` is `'loudness'` and the bearing confidence is below `LOUDNESS_SIDE_CONFIDENCE`, `sideOf` SHALL return `'unknown'`. Confidence 0.4 is enough. Confidence 0.39 is not.
5. WHEN the bearing confidence is `NaN`, not a number or outside [0, 1], or `bearingDeg` is null or not a finite number, `sideOf` SHALL return `'unknown'` for a `'loudness'` bearing. It SHALL NOT throw.
6. A loudness bearing from `src/bearing` has a confidence of at most 0.5 (`min(0.5, |ild| / 12)`), so a level difference of at least 4.8 dB (confidence 0.4) places the sound. The far-channel gain of Requirement 1 (about 6 dB) is above that.

### Requirement 3: Other sources keep their rule

**User story:** As a developer, I want the GCC-PHAT rule untouched.

#### Acceptance criteria

1. For `'gcc-phat'`, `sideOf` SHALL keep its rule: a side only at a confidence of at least `UNCERTAIN_CONFIDENCE` (0.8), centre zone included.
2. For `'none'`, and for any other value of `bearingSource`, `sideOf` SHALL return `'unknown'`.
3. `sideOf` SHALL NEVER throw, whatever the input.

### Requirement 4: Tests

**User story:** As a maintainer, I want tests that fail when a rule here is broken.

#### Acceptance criteria

1. Tests for values the requirements fix (0.5, 0.4, 15, 0.39) SHALL use literal numbers, not the constants (as in `haptic-priority-engine` Requirement 11.2).
2. A property test (fast-check, fixed seed, at least 100 runs) SHALL show: a loudness bearing with a confidence below 0.4 or with `|bearingDeg| <= 15` is never known; with a confidence in [0.4, 1] and `|bearingDeg| > 15`, the side follows the sign.
3. The existing tests that said "loudness is always unknown" SHALL be changed to the new rule, and the changes listed in tasks.md.

### Requirement 5: Gates

#### Acceptance criteria

1. `bunx vitest run tests/station/stereo.test.ts tests/haptics tests/bearing tests/ghosts tests/station` and `bun run typecheck` SHALL pass.
2. The feature SHALL add no dependency and SHALL change no file outside `.kiro/specs/loudness-side/`, `src/station/stereo.ts`, `src/haptics/side.ts`, `src/haptics/constants.ts` and the tests named in tasks.md.
