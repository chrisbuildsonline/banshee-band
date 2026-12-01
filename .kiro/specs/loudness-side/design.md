# Design: Loudness side

Requirement numbers refer to `requirements.md`.

## Overview

```
clip --> buildStereo(side)                 near channel: mono (unchanged)
          far channel: delay 3 samples, gain 0.5 (about -6 dB)
              |
     estimateBearing (src/bearing, unchanged)
       steady tone: GCC-PHAT confidence < 0.3 --> 'loudness', ILD about -6 dB
       bearing = 90 * ild / 12 = about 45 degrees, confidence = min(0.5, |ild| / 12) = about 0.5
              |
          sideOf(event, confidence)       'loudness' with confidence >= 0.4 and |bearing| > 15 --> left / right
```

## Changes

- `src/station/stereo.ts`: `export const FAR_CHANNEL_GAIN = 0.5`. In the `'left'` and `'right'` branch, the delayed array is filled with `mono[i] * FAR_CHANNEL_GAIN` at offset `SIDE_DELAY_SAMPLES` (written into a `Float32Array`, so the product is rounded to float32). The near array and the `'centre'` branch are unchanged. Update the doc comments of the file (delay, gain, centre).
- `src/haptics/constants.ts`: `export const LOUDNESS_SIDE_CONFIDENCE = 0.4`.
- `src/haptics/side.ts`: `sideOf` checks the source first.
  - `'gcc-phat'`: the old rule, with `UNCERTAIN_CONFIDENCE` as the minimum and `'centre'` inside the zone.
  - `'loudness'`: the same finite and [0, 1] checks, then `confidence < LOUDNESS_SIDE_CONFIDENCE` gives `'unknown'`; `d < -CENTRE_DEG` is `'left'`, `d > CENTRE_DEG` is `'right'`, anything else `'unknown'`.
  - any other source: `'unknown'`.
  Update the doc comment.

## Why these numbers

- 0.5 is -6.02 dB. The loudness bearing is `90 * 6.02 / 12`, about 45 degrees, and the confidence is `min(0.5, 6.02 / 12)`, about 0.50, above 0.4 with room for a few dB of measurement noise.
- 0.4 is a loudness confidence of 4.8 dB. It stays below the 0.5 cap of `src/bearing`, and far below `UNCERTAIN_CONFIDENCE` (0.8), which a loudness bearing can never reach: the level difference is a coarse hint, and the rule here asks less of it than of a delay.
- Mono and centre input give bearing 0 and confidence 0 (or a negligible ILD inside the dead zone), so they stay unknown.

## Risks

- A steady tone from the left may still get GCC-PHAT confidence between 0.3 and 0.8 and a wrong `'gcc-phat'` bearing, which `sideOf` calls unknown. The sine test of Requirement 1.6 checks the real estimator; if it fails, the failure is recorded here and the numbers are reviewed, not hidden.
- The far channel is quieter than real life for some mics. This is a simulation for Try a sound only; live microphones are unchanged.

## Out of scope

`src/bearing`, the haptic engine, the ghosts (they use `sideOf` through `layout`, so a loudness side now places a ghost), UI text, `docs/` and `README.md` (the owner updates the wording of "loudness is unknown" there).
