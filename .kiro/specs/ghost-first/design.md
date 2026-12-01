# Design: Ghost-first first view (F23)

## Overview

The ghost field becomes the first thing on the page and the first thing a visitor can use. Seven changes, one per jury finding, each small and in the module that already owns the matter.

```
before                                     after
------                                     -----
modal intro opens by itself                hint line: "New here? ..." [How it works] [x Dismiss]
eyebrow + h1 + long lede                   eyebrow + h1 (<= 140 px)
empty field: blank canvas                  empty field: [Play the demo] + one muted line
field 7 cols, sticky, slides under cards   field 8 cols, not sticky, whole card in the 1440 x 900 viewport
phone: dock open at first                  phone: dock collapsed, field fills header..dock
YAMNet on WebGL (readPixels on data())     YAMNet on WASM (falls back to the default backend)
no atmosphere                              ripple, fog, particles, border beam, shimmer (static under reduced motion)
```

Data flow of the new parts:

```
Play the demo --> planDemo(DEMO_STEPS, gap) --> runSound(clip, side)  x3, 1200 ms start to start
                       |                              |
                  pure schedule                 same path as a Try a sound chip:
                                                classify (WASM) -> GCC-PHAT -> engine -> outputs -> ghostField.show
                                                                                                        |
ghostField.show(event) --> ghost set --> ringsFor(age, urgency, latest) ---+
                                     --> flashStrength(loudnessDb) ---------+--> canvas layers (clipped around text)
                                                                            |        fog, particles, rings, ghosts, labels
Listen state 'listening' --> data-listening on the Listen card --> border beam (CSS)
```

## Decisions already made by the owner

- The intro sheet is kept as it is, and opens only on request. The first-run flag key and value do not change.
- The hint text, the eyebrow text, the demo order (knock left, doorbell right, baby centre; the third step was the alarm before building, see below), the 1200 ms gap and the 140 px limit are fixed by the owner.
- The station runs YAMNet on WASM (`@tensorflow/tfjs-backend-wasm` 4.22.0, SIMD build, files bundled by Vite). `createClassifier` gets `backend: 'wasm'`; without it nothing changes.
- The ghost field is not sticky.
- Effects are ported from Magic UI (ripple, shimmer button, border beam, particles, a fog) to plain CSS and TypeScript. No React and no animation library.

Decisions made while building (they amend the lines above):

- The demo's third step is the baby crying from the centre (`baby-cry-01`), not the smoke alarm. A steady alarm tone sounds alike on both channels, so its honest side is "unknown", which is a confusing first ghost. `DEMO_STEPS` is `knock-01` left, `doorbell-01` right, `baby-cry-01` centre, and the caption says "a baby crying in the centre". Requirements 4.1, 4.3 and 4.4 carry the change.
- `setWasmPaths` refuses a file map without all three binaries, so the threaded SIMD file is mapped too. Without cross-origin isolation TF.js never fetches it. Requirement 8.3 carries the change.

## Dependency position

```
src/events   (leaf)
src/classify --> @tensorflow/tfjs (dynamic), @tensorflow/tfjs-backend-wasm (dynamic, backend.ts only)
src/ghosts   --> ripple.ts, atmosphere.ts (pure), draw.ts layers them
src/station  --> demo.ts (pure), hint.ts (DOM), station.ts wires the rest
```

Nothing new reaches into `audio`, `bearing`, `haptics` or `band`. The import rules of `structure.md` stay. `backend.ts` and `wasm-paths.ts` are the only files that know the WASM package.

## Files

New:

```
src/classify/backend.ts        selectBackend(tf, wanted, enableWasm): picks wasm or the default, falls back (logic only, tf passed in)
src/classify/wasm-paths.ts     WASM_PATHS: the file map of Vite ?url imports for setWasmPaths (only loaded for backend 'wasm')
src/station/demo.ts            DEMO_STEPS, DEMO_GAP_MS, planDemo (pure): the sequence as data and its schedule
src/station/hint.ts            mountHint: the dismissible line, its two buttons, removal
src/station/empty-field.ts     mountEmptyField: the demo button and its muted line over the empty canvas, follows the ghost count
src/station/hint.css           hint, eyebrow tuning, empty-field overlay and shimmer button styles (tokens only)
src/ghosts/ripple.ts           RIPPLE_* constants, ringsFor(ageMs, urgency, latest) (pure)
src/ghosts/atmosphere.ts       PARTICLE_*, fogAt, particlesAt, flashStrength, excludedRects helpers (pure)
tests/classify/backend.test.ts
tests/station/demo.test.ts
tests/station/hint-styles.test.ts
tests/ghosts/ripple.test.ts
tests/ghosts/atmosphere.test.ts
tests/ghosts/atmosphere.property.test.ts
e2e/demo.spec.ts
```

Changed:

```
src/classify/types.ts, classifier.ts, index.ts   backend option; Classifier.backend reports the backend in use
src/ghosts/draw.ts, field.ts, constants.ts       layers, clip around text, rAF loop with a 30 fps cap, latest flag, no sticky
src/ghosts/field.css                             field is a plain block (no sticky)
src/station/station.ts                           title block, hint, empty field, classifier backend, collapsed dock, Listen card data-listening
src/station/dock.ts                              starts collapsed (initial state is a parameter, default 'collapsed')
src/station/listen.ts                            sets data-listening on the card (the one DOM change; state logic unchanged)
src/station/station.css                          grid 8 + 4, field height, flex column on the phone, beam
src/ui/tokens.css                                motion tokens
index.html                                       link hint.css
vite.config.ts                                   none expected; the precache must list the .wasm files (checked, task 2.5)
package.json, bun.lock                           @tensorflow/tfjs-backend-wasm 4.22.0
```

`listen.ts` appears under "changed" for one attribute on the card. `listen-status.ts`, the Listen state logic and `startListening` stay as they are (`onboarding` Requirement 1.3 listed `listen.ts` as unchanged for that feature only).

## Decisions

### 1. Hint instead of the modal (Requirement 2)

`mountHint({ onHowItWorks, onDismiss })` builds a `<div class="bb-hint">` with a `<p>`, a secondary pill and a close button, and returns `{ remove() }`. It is no live region and takes no focus when it appears. The station:

```
mount:  after mountSettings and mountOnboarding
        if (shouldShowIntro(browserStorage())) hint = mountHint(...)         // no auto open any more
How it works:  onboarding.open()                                              // no return element
Dismiss:       markOnboarded(browserStorage()); hint.remove(); focus the Listen card's visible pill
intro onClose: markOnboarded(browserStorage()); hint?.remove()                // existing onClose gains one line
```

The flag logic is the existing pure `onboarding.ts`, unchanged. The hint reuses `shouldShowIntro`, so a blocked store shows no hint: a hint that could not be remembered would come back on every visit. A corrupt flag shows it, and closing the hint or the intro writes `done` over it.

Alternatives: keep the modal but auto-open it later (still blocks the first screen, rejected); show the hint always until dismissed in memory (differs from the intro's own rule for blocked stores, more rules, rejected).

### 2. The hint's DOM position

The hint is visually under the title block and its buttons are in the DOM after the Listen and Try a sound cards. This keeps the owner's rule that the tab order starts with the station controls, and puts the demo button right after them. The cost: the visual order (title, hint, field) differs from the tab order (controls, hint, demo) for keyboard users. The grid places the hint in row 2 with `grid-row` and the DOM order does the rest. This is a trade-off: the same pattern the station already uses for the Listen and Try a sound cards (`listening-station` 19.1, "DOM order stays"). A keyboard user meets the hint's buttons after the cards, which is a short tab run.

### 3. The demo is data plus the existing runner

```ts
// src/station/demo.ts (pure)
export const DEMO_STEPS = [
  { clip: 'knock-01',       side: 'left'   },
  { clip: 'doorbell-01',    side: 'right'  },
  { clip: 'baby-cry-01',    side: 'centre' },   // amended: a steady alarm tone has no honest side
] as const;
export const DEMO_GAP_MS = 1200;

/** Start offsets: step i may start at i * gap, never before the previous run ended. */
export function planDemo(steps, gapMs, nowMs, previousEndMs): { startAtMs: number }
```

The station's demo driver is a few lines: for each step, wait until `max(startOfDemo + i * DEMO_GAP_MS, previousRunEnd)`, call the same `runPick(clip, side)` a chip uses, and stop at the first failed run. It does not duplicate `runSound`. Time passes in (the station supplies `performance.now()` and `setTimeout`), so `planDemo` is pure and tested with literals.

Why 1200 ms from start to start: a whole-clip run takes about 0.8 s on WebGL (`README` Latency), so the next ghost lands about 1.2 s after the previous one when the run fits in the gap, and the runs never overlap when it does not. The WASM time is measured in task 2.6; if a run takes more than the gap the next simply waits.

Risk to check in task 5.1: the engine drops an event that has a lower priority than a command still playing (`lower-priority`). The knock and doorbell patterns are medium, the alarm is high. If a pattern outlasts the 1200 ms gap, the next medium event could be dropped. The test reads `decision.play` for all three. If one drops, the builder stops and reports the pattern lengths. The fix is a decision for the owner (a longer `DEMO_GAP_MS`, which is data, or a shorter pattern), never a change to the engine.

The demo shares the busy state of the chips: while it runs, the chips and the demo button are `aria-disabled`. It uses the settings in force, so a user who switched alarms off sees the alarm ghost and the reason "This sound is switched off" in the pipeline card, exactly like a chip.

Focus: the demo button leaves the DOM when the first ghost arrives. If it has the focus it moves to the first Try a sound chip, which stays focusable (`aria-disabled`, not `disabled`).

### 4. Empty field overlay

`mountEmptyField(card, { onDemo })` sits in the ghost field card, positioned over the canvas (absolute, centred), and shows the button and one caption line. The ghost field exposes a count of visible ghosts (it already keeps a set); the overlay watches it through the field's existing change callback and shows itself at zero. The overlay is DOM, so a screen reader and the keyboard reach it, and it is outside the canvas so the canvas text-equivalent rules do not change. The overlay's rectangle is what the canvas clips out of its atmosphere (Requirement 9.5).

The button label states: idle "Play the demo"; model loading "Loading the sound model"; running (after load) "Playing the demo" is not asked for, so the label stays "Play the demo" with `aria-disabled` while a clip runs and the Try a sound card's live region says "Listening to the clip". Only the model load changes the label.

### 5. Layout and stacking

Desktop, 720 px and up:

```
grid: 12 columns, 24 px gaps
row 1  title block         columns 1-12
row 2  hint                columns 1-12      (absent after dismiss: the row collapses)
row 3  ghost field card    columns 1-8,  align-self: start, height: var(--bb-field-h), spans rows 3-6
       Listen card         columns 9-12, row 3
       Try a sound card    columns 9-12, row 4
       Latest + Recent     columns 9-12, row 5
       band simulator      columns 9-12, row 6
row 7  pipeline card       columns 1-12
```

The ghost field card spans the right column's rows but does not take their height (`align-self: start` and an own height), so the right column can be taller than the field without stretching it. The pipeline card starts after the last right-column row, so the field can never reach it.

Field height: `--bb-field-h: clamp(480px, calc(100dvh - var(--bb-chrome-h)), 720px)`, with `--bb-chrome-h` the sum of the header, the title block, the hint row (when present) and the paddings and gaps, written as a token-based calc (no literals above 3 px except the clamp's 480 and 720, which are layout limits written as tokens in `tokens.css`: `--bb-field-min` and `--bb-field-max`). At 1440 x 900 the header is about 72 px, the title block at most 140 px, the hint 56 px, so the field is about 480 to 560 px high and ends above 900. The builder reads the real heights in task 4.1 and sets the calc so the card's bottom edge is at most 884 px (16 px above the fold) with the hint shown, and the test checks the bottom edge against the viewport height.

`position: sticky` is removed from the field's rules in `field.css` and `station.css`. Cards have no `z-index`. The dock (below 720 px) and dialogs keep theirs.

Phone, below 720 px:

```
main: display flex, column, min-height: calc(100dvh - header height - dock height)
title block: visually hidden
hint: normal block, wraps to two or three lines
ghost field card: flex: 1 1 auto, min-height: 320 px
dock: fixed, starts collapsed (one row: Listen row + "Try a sound" pill), page bottom padding = collapsed dock height
```

A flex column lets the field take what is left between the header and the dock with CSS alone, whatever the hint's height. The dock's collapsed height is a token (`--bb-dock-collapsed-h`) set by the dock script from its own measured height with a `ResizeObserver` (the existing mechanism that gives the page its bottom padding). The dock opens over the field as today.

### 6. WASM backend

```ts
// src/classify/wasm-paths.ts  (loaded only for backend 'wasm')
import simdUrl  from '@tensorflow/tfjs-backend-wasm/dist/tfjs-backend-wasm-simd.wasm?url';
import plainUrl from '@tensorflow/tfjs-backend-wasm/dist/tfjs-backend-wasm.wasm?url';

export const WASM_PATHS: Readonly<Record<string, string>> = {
  'tfjs-backend-wasm-simd.wasm': simdUrl,
  'tfjs-backend-wasm.wasm': plainUrl,
  'tfjs-backend-wasm-threaded-simd.wasm': threadedUrl,   // amended while building
};
```

`setWasmPaths(WASM_PATHS)` takes a file map, so the files are found by name and no prefix is guessed. The map names the SIMD file the owner asked for and the plain file as the browser's own fallback for a CPU without SIMD. Amended while building: `setWasmPaths` refuses a file map without all three binaries, so the threaded SIMD file is mapped too (`threadedUrl`, a third `?url` import). It needs cross-origin isolation, which static hosting may not give; without it TF.js never fetches the file and uses the non-threaded build. A Playwright check asserts that no request goes to a `threaded` file.

If the package's `exports` map blocks the deep `dist/*.wasm` import, task 2.2 (the spike) finds out and records the working import path in `docs/yamnet.md`. Fall-back plan in that case: copy the two files with a small Vite plugin into `public/`-like assets with `emitFile`, never from a CDN.

```ts
// src/classify/backend.ts
export async function selectBackend(tf: TfLike, wanted: 'wasm' | undefined, enableWasm: () => Promise<void>): Promise<string>
```

Steps with `wanted === 'wasm'`: `await enableWasm()` (dynamic imports of the package and of `wasm-paths`, then `setWasmPaths`); `ok = await tf.setBackend('wasm')`; `await tf.ready()`; return `tf.getBackend()`. Any throw or `ok === false` returns the default: `tf.setBackend(defaultName)` where `defaultName` is the backend TF.js had picked before the call (`tf.getBackend()` read first, or the best registered one by priority). With no `wanted`, it does nothing and returns `tf.getBackend()` after `tf.ready()` as `createClassifier` does today.

The warm-up inference in `createClassifier` runs after `selectBackend`. A backend that starts but lacks an operation of YAMNet fails at the warm-up, not at `setBackend`. So `createClassifier` runs the warm-up inside a small loop of at most two tries: first on the chosen backend; if it throws and the chosen backend was `'wasm'`, call `selectBackend(tf, undefined, ...)` to go back to the default, rebuild the model there (a model's weights live on the backend that loaded it, so `loadGraphModel` runs again on the new one) and warm up again. A second failure is `model-load-failed` or `inference-failed` as today.

`Classifier.backend` is read from `tf.getBackend()` after this, so the pipeline view prints the truth. In Node, without the option, the path is the old one: `tests/classify/classifier.integration.test.ts` passes unchanged.

Offline: the `banshee-pwa` plugin of `vite.config.ts` builds the precache list from `dist`. If it lists every emitted asset, the `.wasm` files are in it. If it lists by extension, `wasm` is added. Task 2.5 checks `dist/sw.js` and `tests/pwa/build.test.ts` gets a check that the list holds two `.wasm` URLs.

Why WASM and not "WebGL without readPixels": `tf.data()` on a WebGL tensor reads pixels back, which is the stall Chrome logs. Alternatives are `dataSync` on the same path (same read), the CPU backend (slow, about 150 ms per frame in Node), WebGPU (not available in every browser, and its read-back is also async). WASM with SIMD gives a CPU-side tensor, so `data()` copies memory. The cost is a 0.5 to 1 MB wasm file in the precache and a measured change in latency, which the README re-measures.

### 7. Atmosphere

All drawing stays in `src/ghosts`; the canvas already has a field loop and a text layout. Layers, bottom to top:

```
1 fog          fogAt(tSec, size)                           static gradient under reduced motion
2 particles    particlesAt(tSec, size, seed) + flash       static dots under reduced motion, no flash
3 ripple rings ringsFor(ageMs, urgency, latest)            none under reduced motion
4 furniture, uncertain arc, ghosts, labels                 as today
```

Layers 1 to 3 are clipped with an even-odd path that excludes the rectangles of every label block and of the empty-field overlay, so nothing moves behind text (`excludedRects(blocks, overlay, pad)` is pure and tested). The rings pass the ghost glyph itself (rings spread from the ghost, they are not behind it as text), and they are outside the label rectangles by clipping.

Ripple, pure:

```ts
export const RIPPLE_MS = 1600, RIPPLE_STAGGER_MS = 220, RIPPLE_PULSE_MS = 2400;
export const RIPPLE_RINGS = { low: 1, medium: 1, high: 3 } as const;
export const RIPPLE_START_ALPHA = 0.5, RIPPLE_GROWTH = 2.4;
export interface Ring { scale: number; alpha: number }           // scale: 1 at the ghost's base size
export function ringsFor(ageMs: number, urgency: Urgency, latest: boolean): Ring[]
```

Ring `k` (0-based) starts at `k * RIPPLE_STAGGER_MS`; its progress `p = (age - start) / RIPPLE_MS`; it is drawn for `0 <= p < 1` with `scale = 1 + (RIPPLE_GROWTH - 1) * easeOut(p)` and `alpha = RIPPLE_START_ALPHA * (1 - p)`. For an urgent latest ghost, after the entry rings, one more ring starts every `RIPPLE_PULSE_MS` (age modulo the period, from the end of the entry rings). A non-latest or a non-urgent ghost has no pulse.

Atmosphere, pure:

```ts
export const PARTICLE_COUNT = 12, PARTICLE_FLASH_MS = 1200, PARTICLE_MAX_SPEED_PX_S = 12;
export function flashStrength(loudnessDb: number): number          // 0 at <= -80, 1 at >= -10, NaN -> 0
export function particlesAt(tSec: number, size: FieldSize, seed: number): Particle[]   // x, y, r, alpha at rest
export function fogAt(tSec: number, size: FieldSize): FogBlob[]    // at most 3 blobs, loop >= 40 s
export function excludedRects(blocks: readonly Block[], overlay: Rect | null, pad: number): Rect[]
```

The seed comes from the station (a counter), so there is no `Math.random`. Particle positions are closed-form in `tSec` (start position plus velocity times time, wrapped), so a frame needs no state and a test can sample any time. The flash is the maximum over recent sounds of `flashStrength(loudness) * (1 - age / PARTICLE_FLASH_MS)`, added to the particle alpha up to 0.6.

Loop in `field.ts`: one `requestAnimationFrame` loop that runs only when motion is allowed, the document is visible and the canvas is in the viewport (`IntersectionObserver`), draws at most every 33 ms, and does nothing else. Under reduced motion no loop runs: the field draws once on each change as it does today. The matchMedia query is read and observed as the field's own motion rules do.

CSS, in `hint.css` and `station.css`:

```
.bb-shimmer         border ring: padding 2px; background conic-gradient from var(--bb-shimmer-angle); mask-composite exclude
                    @property --bb-shimmer-angle; animation on the angle, in no-preference only
.bb-beam            same ring on the Listen card, only under [data-listening], slower loop
```

A masked border ring puts the moving light on the 2 px border and nowhere else, so nothing moves behind the button label or the Listen card text. Under reduced motion the ring is a static accent border (`border: 2px solid var(--bb-accent)`), with no `@keyframes` and no transition.

### 8. Motion tokens

To be added to `src/ui/tokens.css` and `design/DESIGN.md` (names to be checked against what exists; `--bb-motion-slow` is already there and is the one the sheets use). Under `prefers-reduced-motion: reduce` every token that is a duration is `0s`.

| Token | Value | Used by |
|---|---|---|
| `--bb-motion-slow` | existing | sheets (unchanged) |
| `--bb-motion-ripple` | 1600ms | mirrors `RIPPLE_MS` in CSS docs; the canvas reads the TS constant |
| `--bb-motion-pulse` | 2400ms | mirrors `RIPPLE_PULSE_MS` |
| `--bb-motion-shimmer` | 3200ms | demo button ring, one loop |
| `--bb-motion-beam` | 6000ms | Listen card beam, one loop |
| `--bb-motion-fog` | 60s | doc value for the fog loop (at least 40 s, `fogAt`) |
| `--bb-field-min`, `--bb-field-max` | 480px, 720px | field height clamp (layout limits, not motion) |

The canvas takes its durations from the TypeScript constants and the CSS from the tokens; a test checks that the numbers of the tokens and the constants agree (`tests/ghosts/atmosphere.test.ts`, reading `tokens.css`).

### 9. Reduced motion and the meaning

Every effect has a static form and the meaning is already elsewhere:

| Effect | Motion form | Reduced-motion form | Meaning carried elsewhere |
|---|---|---|---|
| Ripple rings | 1 ring (3 urgent), pulse for the urgent latest | none | shape, side, size, glow, outline, text |
| Fog | slow drift | one static gradient | none (decoration) |
| Particles | drift, flash with loudness | static dots, no flash | loudness in the Recent list's data and the pipeline |
| Border beam | travelling light while listening | static accent border while listening | the Listen pill word "Listening" |
| Shimmer button | travelling light on the border | static accent border | the button's label |

### 10. Dock and Listen card

The dock script gets an initial state parameter. The station passes `'collapsed'` below 720 px, and the page's first paint has the collapsed row. A sound still collapses it and the pill still opens it (`listening-station` 19.2, unchanged). The Listen card gets `data-listening` set by `listen.ts` when the state is `listening` and removed otherwise; the CSS reads the attribute.

## Amendments after the build

These changes were made while building and testing the first view. Where an earlier section of this file says otherwise (Decision 2, Decision 5 and its grid sketch, the Files list), this section wins. `requirements.md` carries the same changes, marked as amended.

- **Title.** At 720 px and wider the title is the `title` type size and not `display`, so the title block stays under 140 px. The hint sits in the title row, at its right, and not in a row of its own. Decision 5's separate hint row (row 2) is gone.
- **Right column.** It holds the Listen card, the Try a sound card (the chips three a row) and the Phone band card (`phone-band` spec). The "Pair a phone" pill is inside the 1440 x 900 first view at scroll 0.
- **Under the field.** The Latest alert and Recent sounds card and the band simulator sit side by side under the ghost field, at one height. They are no longer rows 5 and 6 of the right column.
- **Wrist strip.** New file `src/station/buzz-strip.ts`, mounted in the ghost field's head. It shows a left and a right motor and lights each with the pattern as it plays, from the same command and timing the band simulator plays (so the two never disagree), and it names the last pattern in words. The buzz therefore shows in the first screen at 1440 x 900 and at 390 x 844 without scrolling to the simulator. It is decoration of an output that already has text and the simulator, so it carries no meaning alone. Under reduced motion it shows the state as static changes, as the simulator does.
- **Phone, dock and chips.** The dock lays over the field when it is opened: the field is sized to the folded dock (Requirement 6.2) and does not move or shrink when the dock opens. The Try a sound chips are two rows of three.
- **Phone vibration is counted only on a touch device.** The station counts `navigator.vibrate` as an available output only when the device has a touch screen, so a desktop Chromium, which exposes `vibrate` but has no motor, does not claim "Phone vibration". The station's output pill says "Phone vibration" with a phone glyph, and has no warning triangle.

## Testing strategy

### Unit and property (Vitest)

| File | Cases |
|---|---|
| `tests/classify/backend.test.ts` | fake `tf` objects: wasm starts and `getBackend` says `'wasm'`; the import throws; `setBackend` returns false; `ready` rejects; each returns the default and never throws; no `wanted` leaves the default untouched. `createClassifier` in Node without `backend` reports `'cpu'` as before. `createClassifier({ backend: 'wasm' })` with an injected failing `enableWasm` classifies on `'cpu'` and `backend` says so. |
| `tests/classify/imports.test.ts` (extended) | only `backend.ts` and `wasm-paths.ts` mention the WASM package or `.wasm?url`; only `classifier.ts` imports `backend.ts` (dynamic for `wasm-paths`). |
| `tests/station/demo.test.ts` | `DEMO_STEPS` literals (`knock-01` left, `doorbell-01` right, `baby-cry-01` centre); `DEMO_GAP_MS` is 1200; every clip id is in `public/clips/manifest.json`; `planDemo` gives 0, 1200, 2400 for runs that end early and waits for a late run; never two starts before the previous end. Property: for any run durations the starts are non-decreasing and at least the gap apart or at the previous end. |
| `tests/station/hint-styles.test.ts` | the token-only rule of `settings-styles.test.ts` applied to `hint.css`; `@keyframes` only inside `prefers-reduced-motion: no-preference`; linked from `index.html`; the new tokens exist in `tokens.css` with a `0s` form under reduced motion. |
| `tests/ghosts/ripple.test.ts` | literal rings: urgent at age 0, 220, 440, 1600, 2000; medium and low give one ring; no rings at or after the end; a pulse ring for an urgent latest ghost at 2400 and 4800 and none when not latest; no ring starts more than 3 times in a second. |
| `tests/ghosts/atmosphere.test.ts` | `flashStrength` at -90, -80, -45, -10, 0 and `NaN`; `particlesAt` count 12, radius at most 3, alpha at most 0.25, same output for the same seed and time, speed under 12 px/s between two times; `fogAt` at most 3 blobs and a loop of at least 40 s; token and constant agree. |
| `tests/ghosts/atmosphere.property.test.ts` | for any time and size, particles stay inside the field; for any ghost blocks and overlay no sample of the three layers is inside an excluded rectangle after clipping; for any `NaN` or infinite input no throw. |
| `tests/station/boundaries.test.ts`, `tests/ghosts/boundaries.test.ts` | the pure files are on the pure lists. |
| `tests/pwa/build.test.ts` (extended) | after a build, `dist/sw.js` lists the `.wasm` assets. Skipped with a message when `dist/` is missing, as today. |

### End to end (Playwright)

| Spec | Cases |
|---|---|
| `e2e/station.spec.ts` | First view at 1440 x 900: ghost field card inside the viewport at scroll 0, title block at most 140 px, the card's area the largest, widths in 8 : 4, Listen and Try a sound to its right, no sticky; scroll overlap, in steps from 0 to the end, no intersection with the pipeline card or any card below; phone first view at 390 x 844: dock collapsed, the field's bottom within 24 px above the dock, at least 320 px high, the demo button above the dock; console check: a sample clip through Try a sound, no "ReadPixels", no console error, no page error; the request list gains `/assets/*.wasm`, with no `threaded` file; the every-chip class check passes on WASM. The README shots test takes the first-view pictures after the demo. |
| `e2e/onboarding.spec.ts` | No auto-open on a first visit, a corrupt flag or a blocked store; the hint shows on the first visit and a corrupt flag, not after the flag; its exact text; How it works opens step 1 and a close removes the hint and sets the flag; Dismiss sets the flag, removes the hint and focuses the Listen pill; reload shows none; the hint is no live region; Show intro again in Settings still works; every existing intro case opens the sheet from How it works first. The known WebGL ReadPixels allowance of its `watch` helper is deleted. |
| `e2e/demo.spec.ts` | At 1440 x 900 and 390 x 844: the button is a role=button named "Play the demo", focusable, inside the viewport and the field at scroll 0; a press gives three ghosts with `data-class` knock/left, doorbell/right and alarm/centre within 8 s, three simulator histories, the Latest alert text of each, one polite announcement per sound; the label "Loading the sound model" is seen while the model loads (route the model file to delay it); aria-disabled while running; focus moves to the first chip when the button goes; a failed clip (route abort) stops the demo, shows the message and returns the button; with reduced motion the same three ghosts and `document.getAnimations()` empty. The ghost spacing check is generous (between 0.8 s and 3 s) so the test is not flaky. |
| `e2e/a11y.spec.ts` | axe on the station empty with the hint and the demo button, in Day and Night at 1440 and 390; the intro steps opened from How it works; the tab order is recorded and starts with the station controls; the hint has no `aria-live` and no status role; the atmosphere: with `reducedMotion: 'reduce'` the canvas's pixels are the same at two times 600 ms apart after a ghost has landed, and with no preference they differ (particles move); `document.getAnimations()` is empty under reduce and holds the beam's animation while listening with no preference. |
| `e2e/live.spec.ts`, `e2e/settings.spec.ts`, `e2e/latency.spec.ts`, `e2e/offline.spec.ts` | Run as they are, with the fixture's flag set; checks that name `webgl` or the old 7-column layout or a dock open at first are changed in the same change and listed. The offline spec must show the station classifying with the network off, on the WASM files from the cache. |

### What the tests cannot prove

- That a real GPU or phone shows no stall. The Playwright check reads the console of headless Chromium, where WebGL is software-backed.
- That an effect "looks right". The builder looks at the screenshots in Day and Night, at 1440 and 390, and at the empty field, with and without reduced motion.
- Speed on a phone, in a real room or with real users.

## Measured values to record

Task 2.6 measures and writes the numbers into `docs/yamnet.md`, the README Latency section and `docs/devpost.md`: the WASM time per frame in headless Chromium, the onset to output median for the knock clip in Try a sound and for the fake microphone, the size of the two `.wasm` files, and the new precache total. Nothing is quoted before it is measured.

## Error handling

- WASM cannot start, or lacks an operation: fall back to the default backend, silently, and show its name in the Label tile (Requirement 8.5 and 8.6). No console output.
- A demo clip fails: the same plain message as a chip, no ghost, the demo stops, the button comes back.
- The store is blocked or corrupt: no hint (blocked) or the hint (corrupt) and a write that fails shows no error.
- The canvas loop sees a hidden tab or an off-screen field: it stops, and draws once when it returns.

## Risks

- **A YAMNet operation missing in the WASM backend.** The warm-up catches it and falls back, but then the page still has the ReadPixels stall. Task 2.2 checks the op list of the model against the backend before anything else is built on it. If an op is missing, stop and report; the owner decides (a custom op, or accept WebGL with `dataSync` away from the hot path).
- **The WASM package's `exports` map and the `?url` import** may need a different import path. Checked in task 2.2.
- **A wasm start in a service-worker-controlled page** needs the `.wasm` MIME type; `vite preview` and the static host serve `application/wasm`. The offline e2e test is the proof.
- **The field height and the hint height interact.** A dismissed hint frees about 56 px; the field must not jump under the user's pointer in a way that is a layout shift. The hint is in its own grid row and the field's height is its own clamp, so the field does not change when the hint goes; only the page below moves. The test records the field's rectangle before and after.
- **The pattern lengths and the 1200 ms gap** (Decision 3).
- **The effect cost on a phone.** 30 fps and a pause off screen are the guard; no phone measurement exists, so the README says so.
- **Many existing tests assume the old first view** (the dock open at first, 7 columns, the intro). They are found with a grep in task 7.1 and changed with a note, never weakened.

## Choices of this design that need a yes or no

1. The hint is not shown when the store is blocked (it reuses `shouldShowIntro`). Alternative: show it every visit in that case.
2. Non-urgent ghosts get one ring and urgent ones three. The spec fixed only the urgent case.
3. The hint's DOM position is after the Listen and Try a sound cards, so its tab stops come after the station controls.
4. The threaded SIMD build is not mapped (no cross-origin isolation on static hosting).
5. The Settings button keeps its existing label "Show intro again" (the brief said "Show the intro again").
