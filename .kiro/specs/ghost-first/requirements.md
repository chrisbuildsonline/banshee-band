# Requirements: Ghost-first first view (F23)

## Introduction

A jury scored the station 7 of 10. Judges opened it to a blocking first-run modal over a text-heavy dashboard, so the ghost field was not the first thing they saw. On a desktop, scrolling slid the sticky ghost field under the pipeline card. Chrome logged "GPU stall due to ReadPixels" warnings on every classified frame.

This feature makes the ghost field the first thing a visitor sees and uses, and fixes the three faults:

1. **No blocking intro.** The first-run intro sheet no longer opens by itself. A dismissible line under the title offers it.
2. **A one-line hero.** An eyebrow tagline over the h1. The lede paragraph goes.
3. **A one-click demo** in the empty ghost field: three real sample clips through the real pipeline, so three ghosts land on their sides.
4. **The ghost field fills the first screen**, on a 1440 x 900 desktop and a 390 x 844 phone.
5. **No overlap on scroll**: the ghost field is no longer sticky.
6. **No ReadPixels stalls**: YAMNet runs on the TensorFlow.js WASM backend in the station.
7. **Atmosphere that serves the meaning**: ripple rings, fog, particles and a border beam, ported from Magic UI effects into plain CSS and TypeScript. All static under `prefers-reduced-motion`.
8. **Accessibility stays** as it is.

The station stays an aid and not a safety device. The demo plays recorded sample clips; it is not a claim about any real room. No audio leaves the device, and no request goes to another origin.

Amended, in the same change, by this spec (each amended text is marked in the requirement that changes it): `listening-station` Requirements 2.4, 2.10, 4.6 (the first press also loads the WASM backend), 16.1, 16.4 and 19.1, 19.2 and its first bullet; `onboarding` Requirements 6.1 and 6.3 (when the intro opens); `ghost-renderer` (sticky field, ghost entry, the canvas layers). The decisions already made by the owner are listed again in `design.md`.

Terms:

- **Hint**: the dismissible line under the title (Requirement 2).
- **Title block**: the element that holds the eyebrow and the h1.
- **Eyebrow**: the tagline line above the h1.
- **Demo**: the three-clip run started by the Play the demo button (Requirement 4).
- **Demo button**: the "Play the demo" button inside the empty ghost field.
- **Empty field**: the ghost field while it shows no ghost.
- **Dock**: the fixed bottom bar below 720 px (`listening-station` Requirement 19.2).
- **Ghost field card**: the card that holds the ghost canvas and the "Recent:" list.
- **WASM backend**: the TensorFlow.js backend `wasm` of `@tensorflow/tfjs-backend-wasm`, SIMD build.
- **Ripple**: the rings that spread from a ghost when it enters (Requirement 9).
- **Atmosphere**: the fog and the particles drawn in the ghost field canvas (Requirement 9).
- **Beam**: the moving border light on the Listen card while listening (Requirement 9).
- **Reduced motion**: `prefers-reduced-motion: reduce`.

## Requirements

### Requirement 1: Scope, boundaries and dependency

**User story:** As a developer, I want the change to stay inside its modules and add one pinned dependency, so that the rest of the pipeline keeps its tests and rules.

#### Acceptance criteria

1. THE feature SHALL add exactly one dependency to `package.json`: `@tensorflow/tfjs-backend-wasm` at exactly `4.22.0` (no range), the version of `@tensorflow/tfjs` already pinned. It SHALL add no other dependency, including no animation library and no React.
2. THE new station code SHALL live in `src/station/`, the new ghost code in `src/ghosts/` and the new classifier code in `src/classify/`. `src/station` MAY import from the modules it imports today. `src/ghosts` and `src/classify` SHALL keep their import rules. Nothing outside `src/station` and `mcp/replay.ts` SHALL import `src/station`.
3. `@tensorflow/tfjs-backend-wasm` and the `.wasm` `?url` imports SHALL appear only in `src/classify/backend.ts` and `src/classify/wasm-paths.ts`. Only `classifier.ts` imports `backend.ts`, and only `backend.ts` imports `wasm-paths.ts`, by dynamic `import()`. `mcp/` and the Node tests SHALL never load either file unless they pass `backend: 'wasm'`. `tests/classify/imports.test.ts` SHALL check this.
4. THE pure files `demo.ts` (station), `ripple.ts` and `atmosphere.ts` (ghosts) SHALL use no `document`, `window`, `navigator`, `localStorage`, `fetch`, `console`, `Math.random` or `Date`, and SHALL be added to the pure lists of `tests/station/boundaries.test.ts` and `tests/ghosts/boundaries.test.ts`. Randomness in the atmosphere SHALL come from a seeded generator passed in.
5. THE feature SHALL NOT change `src/audio`, `src/bearing`, `src/haptics`, `src/events`, `src/band` or `src/pwa`, the runner (`runner.ts`), `live.ts`, `settings.ts` or the first-run flag logic of `onboarding.ts`.
6. THE feature SHALL NOT add a network request to another origin, a store key, or a `console` call. The only stored first-run data stays the flag `banshee-band.onboarded.v1` with the value `done`.
7. EVERY exported function, constant and type added by this feature SHALL have a short doc comment.

### Requirement 2: No blocking intro, a hint instead

**User story:** As a first-time visitor, I want to see the station and not a modal, so that I can try it at once and read the intro only if I choose.

#### Acceptance criteria

1. WHEN the station mounts, THE intro sheet SHALL NOT open by itself, on a first visit, with a corrupt flag or on any later visit. This amends `onboarding` Requirement 6.1. The sheet SHALL open only from the hint's "How it works" button and from the Settings sheet's "Show intro again" button.
2. WHEN `shouldShowIntro(browserStorage())` is true at mount (first visit, or a flag set to anything but `done`), THE station SHALL show the hint. It SHALL NOT show the hint when it is false (a set flag, a blocked store or a throwing `getItem`). It SHALL read the flag once, after the Settings sheet is mounted. A page without a Settings pill has no hint.
3. THE hint SHALL sit under the title block, SHALL be one line of text at 1440 px and wrap on a narrow screen, and SHALL read exactly: "New here? Play the demo, or press Start listening to use your microphone." It SHALL hold two buttons after the text, in this order: a secondary pill "How it works" and a close button whose accessible name is exactly "Dismiss" (a visible cross glyph, `aria-hidden`, and the name from `aria-label`). Both targets SHALL be at least 44 px in both directions and take the standard focus ring.
4. THE hint SHALL NOT be a live region: no `aria-live`, no `role="status"`, `role="alert"` or `role="alertdialog"`. It SHALL NOT take focus when it appears.
5. WHEN "How it works" is pressed, THE station SHALL open the existing intro sheet at step 1 (`mountOnboarding().open()`), with no element to return the focus to, so that a close puts the focus on the Listen card's visible pill (`onboarding` Requirement 6.7).
6. WHEN "Dismiss" is pressed, THE station SHALL call `markOnboarded(browserStorage())`, remove the hint, and move the focus to the Listen card's visible pill. WHEN the intro closes by Done, Skip intro or Escape, the existing `onClose` SHALL mark the flag as today and the hint SHALL be removed in the same step. After either, a reload SHALL NOT show the hint. WHEN the flag cannot be written, the hint SHALL still go for this visit, show no error and write nothing to the console.
7. THE Settings sheet SHALL keep its "Show intro again" secondary pill (`data-settings="intro"`), its place at the end of the foot, and its behaviour: it opens the intro at step 1 whatever the flag says, and a close returns the focus to the Settings pill. This keeps the label that `onboarding` Requirement 5.2 fixed ("Show intro again").
8. THE station SHALL work the same, apart from the hint and the intro, with the hint never shown.

### Requirement 3: Hero in one line

**User story:** As a visitor, I want one short line that says what this is, so that the ghost field gets the space.

#### Acceptance criteria

1. THE title block SHALL hold, in this order, an eyebrow with the text "Sounds you cannot hear, felt and seen" and the `h1` "Listening station". It SHALL hold no other paragraph. This amends `listening-station` Requirement 2.10: the lede paragraph is removed.
2. THE eyebrow SHALL be a `<p>` in `caption` type with the tokens of `design/DESIGN.md` (muted text, wide tracking as the other eyebrows). It SHALL NOT be a heading.
3. THE Listen card SHALL keep its privacy sentence unchanged. No sentence of the removed lede SHALL move to another card.
4. AT 1440 x 900, THE title block SHALL be at most 140 px high (`getBoundingClientRect().height`).
5. BELOW 720 px, THE title block SHALL stay visually hidden as in `listening-station` Requirement 2.5 (clipped to a 1 px box, not `display: none`), with its DOM position unchanged.
6. THE page SHALL still have one `<main>`, one `<h1>` and headings in order.

### Requirement 4: One-click demo in the empty ghost field

**User story:** As a visitor with no microphone, I want one button that shows what the station does, so that I understand it in five seconds.

#### Acceptance criteria

1. WHILE the ghost field shows no ghost, THE field SHALL hold, centred over the canvas inside the ghost field card, a button "Play the demo" and under it one muted `caption` line that says what it does: "Plays three sample sounds: a knock on the left, a doorbell on the right and a baby crying in the centre." (Amended while building: see design.md, decision on the demo's third step.) The pair SHALL go as soon as the field shows a ghost and SHALL come back when the field is empty again (the ghosts expired).
2. THE demo button SHALL be a real `<button type="button">`: focusable, in the accessibility tree with the role button and the name "Play the demo", at least 44 px high and wide, with the standard focus ring. It SHALL be drawn as a shimmer button (Requirement 9.6). It SHALL be the one primary-style action of the empty field.
3. WHEN the demo button is activated by click, Enter or Space, THE station SHALL run `DEMO_STEPS` (design.md) one after the other through `runSound`, the same function Try a sound uses: first `knock-01` from the left, then `doorbell-01` from the right, then `baby-cry-01` from the centre. A steady alarm tone sounds alike on both channels, so its honest side is "unknown", which is a confusing first ghost; the baby cry has a real centre. THE runs SHALL start 1200 ms apart (`DEMO_GAP_MS`), measured from the start of one run to the start of the next; a run that takes longer than the gap SHALL delay the next run and SHALL NEVER overlap it. Each run SHALL use the settings in force (class on or off, level, output), so the ghost, the row, the Latest alert text, the pipeline view and the band simulator or other output play exactly as for a chip.
4. THE three ghosts SHALL land on their sides: the knock with `data-side="left"`, the doorbell with `data-side="right"` and the baby cry with `data-side="centre"` (the ghost field list items), because the side comes from the real GCC-PHAT estimate on the simulated stereo pair, as in `listening-station` Requirement 8. THE band simulator SHALL play one pattern for each of the three, as long as the engine plays them; a demo clip dropped by the engine (a class switched off, or a stronger alert still playing) SHALL show its plain reason in the pipeline view as for a chip, and SHALL NOT stop the demo.
5. WHILE the model loads for the first time, THE demo button SHALL read "Loading the sound model" and be `aria-disabled="true"` (not `disabled`). WHILE a demo or any Try a sound run is in progress, THE demo button and the chips SHALL be `aria-disabled="true"` and a press SHALL do nothing. The Try a sound card's polite live region SHALL carry "Loading the sound model" and "Listening to the clip" as in `listening-station` Requirement 4.5.
6. THE sound model SHALL still load on the first press, never on page load (`listening-station` Requirement 4.6). The press SHALL ask for no microphone permission and make no request except the model files, the WASM files and the three clips, all of the page's own origin.
7. WHEN a clip of the demo fails (Requirement 4.7 of `listening-station`), THE demo SHALL stop, the message SHALL show in the Try a sound card as for a chip, no ghost or row SHALL be added for the failed clip, and the demo button SHALL come back.
8. WHEN the ghost the demo adds removes the demo button while it has the focus, THE focus SHALL move to the first Try a sound chip. THE focus SHALL NOT be lost to the page.
9. THE demo SHALL work at 1440 x 900 and at 390 x 844 with no scrolling: the button is inside the viewport and inside the ghost field card at scroll 0, with the dock collapsed on the phone, and all three ghosts and the "Recent:" list are inside the viewport after it.
10. WHILE the microphone is listening, THE demo SHALL still work. A demo and a live window SHALL NOT share state: each ghost and row comes from its own event.
11. UNDER reduced motion, THE demo SHALL run the same three clips and add the same three ghosts. Only the motion of Requirement 9 is off.

### Requirement 5: Ghost field fills the first screen on a desktop

**User story:** As a desktop visitor, I want the ghost field to be the biggest thing on the first screen, with the controls beside it.

#### Acceptance criteria

1. AT 720 px and wider, THE layout SHALL be the 12-column grid with 24 px gaps. THE ghost field card SHALL span 8 columns at the left, right under the title block and the hint. THE Listen card, the Try a sound card (its chips three in a row) and the Phone band card SHALL sit in the right column over the other 4 columns, in this order. THE Latest alert and Recent sounds card and the band simulator SHALL sit side by side under the ghost field, at one height. (Amended after the build: the right column also holds the Phone band card, whose "Pair a phone" pill is inside the 1440 x 900 first view, and the Latest alert and the band simulator are no longer stacked in the right column.) THE pipeline card SHALL span all 12 columns below. This amends `listening-station` Requirements 2.4 and 19.1 (7 columns over 5).
2. AT 1440 x 900 at scroll 0, THE whole ghost field card (its top and bottom edges) SHALL be inside the viewport, and its canvas SHALL be at least 360 px high. THE card SHALL be at least 480 px high. Its area SHALL be larger than the area of any other element of the page that is a card (`.bb-card` or the equivalent) or the pipeline view.
3. THE ghost field card SHALL be at least twice as wide as the right column: 8 columns and 4 columns, so its width is at least 2 times the width of the Listen card, within 2 px.
4. THE DOM order and the tab order SHALL stay as they are: brand link, Band simulator link, Settings, Day and Night, the Listen card, the Try a sound card, the hint's buttons, then the ghost field's demo button, and so on. THE hint's buttons come after the station controls in the DOM, and are placed under the title block by the grid. The ghost field, the Latest alert and the list rows SHALL hold no other focusable element than the demo button.
5. THE ghost field card SHALL top-align with the first card of the right column. It SHALL NOT stretch to the height of the right column: its height is set by Requirement 5.2, and the card SHALL NOT use `position: sticky` (Requirement 7).
6. THE first view SHALL show no text-heavy block above the ghost field: the title block (Requirement 3.4) and the hint are the only text between the header and the ghost field card. (Amended after the build: at 720 px and wider the hint sits in the title row, at its right, and the title is the title type size and not display.)

### Requirement 6: Ghost field fills the first screen on a phone

**User story:** As a phone visitor, I want to see the empty field and its demo button at once, with the controls one tap away.

#### Acceptance criteria

1. BELOW 720 px, THE dock SHALL start collapsed on every page load: one row with the Listen row (Start listening and its status) and the secondary pill "Try a sound", with `aria-expanded="false"` and `aria-controls` pointing at the Try a sound card. This amends `listening-station` Requirement 19.2, first bullet ("before any sound the dock is open").
2. AT 390 x 844 at scroll 0, THE ghost field card SHALL fill the space between the header (and the hint, while shown) and the top of the collapsed dock: its bottom edge SHALL be at or above the top of the dock and within 24 px of it, and its top edge SHALL be at or under the bottom of the header. THE whole canvas SHALL be above the dock. THE demo button SHALL be inside the viewport and above the dock.
3. THE ghost field card SHALL be at least 320 px high at 390 x 844, and SHALL keep this when the hint is shown.
4. WHEN the "Try a sound" pill is pressed, THE dock SHALL open as in `listening-station` Requirement 19.2 (amended after the build: it lays over the ghost field, which keeps its size, Requirement 12.4), and SHALL collapse again after a ghost shows (as today). All other dock rules of 19.2 and 19.3 SHALL stay: instant, with no animation or transition, focus moves to the pill on collapse, and the pill never shows from 720 px.
5. THE phone layout SHALL have no horizontal scroll at 390 px, and every target SHALL be at least 44 px in both directions.

### Requirement 7: No overlap on scroll

**User story:** As a user who scrolls, I want the ghost field to stay in the page, so that it never slides under other cards.

#### Acceptance criteria

1. THE ghost field card SHALL NOT be sticky: no `position: sticky` or `position: fixed` on it or on any ancestor between it and `<main>`, at any width. `getComputedStyle(card).position` SHALL be `static` or `relative`.
2. AT 1440 x 900, WHEN the page is scrolled until the pipeline card is in view, no part of the ghost field card SHALL overlap the pipeline card or any card below it: the bounding rectangles of the ghost field card and of each of those cards do not intersect (bottom of the ghost field card at or above the top of the pipeline card). THE test SHALL scroll in steps from 0 to the end of the page and check this at each step.
3. THE ghost field card SHALL scroll away with the page: after scrolling by the card's height plus 24 px its bottom edge SHALL be above the top of the viewport.
4. THE z-order SHALL be decided by the DOM order and no `z-index` on a station card. THE only `z-index` of the station SHALL be the dock's (below 720 px) and the dialogs'. A test SHALL check that no station card other than these has a computed `z-index` other than `auto`.

### Requirement 8: No ReadPixels stalls, YAMNet on WASM

**User story:** As a user and as a judge opening the console, I want the classifier to run without GPU stall warnings.

#### Acceptance criteria

1. THE station SHALL create its classifier with `createClassifier({ backend: 'wasm' })`, in the first-press path of Try a sound, the demo and Start listening (the one place the station creates it today). `mcp/replay.ts` and every Node test SHALL keep calling it without `backend`.
2. `ClassifierOptions` SHALL gain an optional `backend?: 'wasm'`. WITHOUT it, `createClassifier` SHALL behave exactly as today: it loads `@tensorflow/tfjs`, lets TF.js pick the default backend, and `tests/classify/classifier.integration.test.ts` on the Node `cpu` backend SHALL pass unchanged.
3. WITH `backend: 'wasm'`, THE classifier SHALL dynamically import `@tensorflow/tfjs-backend-wasm`, call `setWasmPaths` with the bundled file map of `wasm-paths.ts` (Vite `?url` imports of the three `.wasm` files of `@tensorflow/tfjs-backend-wasm` 4.22.0: the plain, the SIMD and the threaded SIMD file; `setWasmPaths` refuses a file map without all three, so the threaded SIMD file is mapped too, and without cross-origin isolation TF.js never fetches it), then `tf.setBackend('wasm')` and `await tf.ready()`, before the class map and the model load, and run its warm-up inference on that backend.
4. THE `.wasm` files SHALL be bundled by Vite into `dist/assets/` with hashed names and served from the page's own origin. The page SHALL NOT fetch them from a CDN or another origin. The built app SHALL still classify with the network off after one visit: the service worker precache list SHALL include the `.wasm` files, `bun run build` SHALL still pass the size limit of `vite.config.ts`, and `e2e/offline.spec.ts` SHALL pass.
5. IF the WASM backend cannot start (the import fails, `setBackend` returns false or throws, `ready` rejects, or the warm-up inference throws, for example on an operation the backend lacks), THEN `createClassifier` SHALL fall back to the default backend that `@tensorflow/tfjs` would have picked without the option, run its warm-up there, and succeed. It SHALL NOT retry WASM, throw a `ClassifyError`, or write a console message. A failure of both SHALL be `model-load-failed` as today.
6. THE `Classifier.backend` field SHALL report the backend actually in use (`'wasm'` after a start, the fallback's name after a fall back), so that the Label tile of the pipeline view shows the true name. The station and the tests SHALL NOT assume `'wasm'`.
7. WHEN a clip runs in the browser at 1440 x 900 (Chromium, WebGL available), THE console SHALL hold no message containing "ReadPixels" and no message of type `error` (and the page no uncaught error). A Playwright test SHALL run a sample clip through Try a sound and through the demo, record every console message and page error, and fail on any of these. IF TF.js writes another console warning the page cannot avoid, THE test MAY allow that exact message and SHALL say why in a comment; it SHALL NOT filter by severity or by the word "ReadPixels". This amends `listening-station` Requirement 16.4 and removes every earlier allowance for a `ReadPixels` note in the e2e specs.
8. THE classes returned by the browser SHALL be the same as before for the six clips: the existing `e2e/station.spec.ts` test that clicks every chip and compares the first row's `data-class` with the manifest SHALL pass on the WASM backend. (WASM float results can differ from WebGL in the third decimal; the clip classes have margin, `docs/yamnet.md`.)
9. THE requests of a page load plus a run SHALL stay within the allowed list of `listening-station` Requirement 16.1, with one addition: GET requests for the page's own `/assets/*.wasm` files. No other origin SHALL be contacted.
10. THE docs SHALL not claim a speed they did not measure: the README latency numbers, the `docs/devpost.md` numbers and the Latency section SHALL be re-measured on the WASM backend (Requirement 11.5), or marked as measured on WebGL and no longer current.

### Requirement 9: Atmosphere that serves the meaning

**User story:** As a user, I want the field to feel alive when a sound lands and calm otherwise, with every meaning still in the shapes and words.

#### Acceptance criteria

1. **Ripple rings.** WHEN a ghost enters the field, THE canvas SHALL draw rings that spread from the ghost's centre and fade: 1 ring for low and medium urgency and 3 rings for urgent (`RIPPLE_RINGS`), each ring starting 220 ms after the one before (`RIPPLE_STAGGER_MS`), each lasting 1600 ms (`RIPPLE_MS`) as radius grows from the ghost's base size to 2.4 times it and alpha falls from 0.5 to 0. WHILE an urgent ghost is the latest ghost (`data-latest`), a single ring SHALL repeat every 2400 ms (`RIPPLE_PULSE_MS`) as a slow pulse; it SHALL stop when a newer ghost arrives or the ghost expires. Ring positions and alphas SHALL come from the pure `ringsFor(ageMs, urgency, latest)` of `src/ghosts/ripple.ts`.
2. **Fog.** THE canvas SHALL draw a soft fog under the ghosts: at most 3 large radial gradients in the accent tint at alpha 0.12 or less, drifting slowly (one full drift loop takes at least 40 s). It SHALL come from the pure `fogAt(tSec, size)` of `src/ghosts/atmosphere.ts`.
3. **Particles.** THE canvas SHALL draw 12 small particles (`PARTICLE_COUNT`, at most 3 px radius) that drift upward and sideways at under 12 px per second, wrapping at the edges, at alpha 0.25 or less. They SHALL come from the pure `particlesAt(tSec, size, seed)`. WHEN a sound lands, THE particles SHALL brighten to alpha 0.6 at most for 1200 ms (`PARTICLE_FLASH_MS`) in proportion to the sound's loudness: the flash strength SHALL be `flashStrength(loudnessDb)`, 0 at -80 dBFS or lower, 1 at -10 dBFS or higher, linear between, 0 for a `NaN`.
4. **Border beam.** WHILE the Listen state is `listening`, THE Listen card SHALL show a light that travels around its border (a conic or offset-path gradient on a masked border ring, 2 px wide, one loop in 6 s), in the accent tint. It SHALL be gone when the state is anything else (`data-listening` removed). The beam SHALL be on the border ring only and SHALL NOT cross the card's content.
5. **Nothing animates behind text.** NO motion SHALL run behind any text:
   - THE canvas SHALL clip out the label block of every ghost (`ghostBlock` plus 8 px) and, while the empty-field overlay is shown, the overlay's rectangle (the demo button and its line, plus 8 px) when it draws the rings, fog and particles. (Amended after the build, `ghost-renderer` Requirement 9.11: the fog is no longer clipped out of the label rectangles; each label sits on a chip of the card surface at the label's own fade. The particles and the rings are still clipped.) A property test SHALL check that no ring, fog or particle sample falls in a clipped rectangle.
   - THE shimmer of the demo button (criterion 6) SHALL run on its border ring only, not behind its label. No sweep, glow or gradient SHALL move behind the button's text or behind any other text of the page.
6. **Shimmer button.** THE demo button SHALL have a light that travels around its border ring (a masked conic gradient, 2 px, one loop in 3.2 s) and a static fill. The fill and the text SHALL meet the contrast pair "text on accent tint" or the primary pill pair of `design/DESIGN.md`, so that no new colour pair is needed; a new pair, if one is needed, SHALL be added to the table and to `tests/ui` in the same change.
7. **Reduced motion.** UNDER `prefers-reduced-motion: reduce`: no ripple ring SHALL be drawn (a ghost enters at once, with its glow and size as today), the fog SHALL be one static gradient, the particles SHALL be static dots at their start positions with no flash, the beam SHALL be a static 2 px accent border with no travelling light, and the shimmer SHALL be a static accent border. No CSS animation or transition SHALL run (`document.getAnimations()` is empty), and no `requestAnimationFrame` loop SHALL run for the atmosphere. THE shape, side, size, glow and words of every ghost, row, alert and card SHALL be identical with and without reduced motion.
8. **Meaning stays.** NO atmosphere effect SHALL be the only carrier of any information. The ring count repeats the urgency, which the glow, the outline and the words already carry. THE effects SHALL be `aria-hidden` (the canvas is already named by its label; the beam and the shimmer are CSS). The ripple, the fog and the particles SHALL add no text and no focusable element.
9. **Cost.** THE atmosphere loop SHALL run at most 30 frames per second, SHALL stop while the document is hidden or the field is outside the viewport, and SHALL stop when reduced motion is on. THE loop SHALL cause no layout (it only draws on the canvas).
10. **No flash.** NOTHING SHALL flash more than 3 times per second. THE repeated pulse (criterion 1) and the particle flash (criterion 3) SHALL stay under this.
11. **Rules of the stylesheet.** ALL new CSS SHALL use design tokens only, with the literal rule of `tests/station/settings-styles.test.ts` (no hex, `rgb`, `hsl`, `oklch` or `color-mix` outside tokens, pixel literals 1 to 3 px only). EVERY `@keyframes` SHALL be inside `@media (prefers-reduced-motion: no-preference)`. THE motion durations SHALL be the tokens of `design.md` (Motion tokens).
12. THE canvas colours SHALL be read from the tokens (the existing way `draw.ts` reads them) so Day and Night both work. THE ring, fog and particle colours are decorative and SHALL NOT be counted in the contrast table; the ghost fill, outline, labels and focus ring keep their pairs.

### Requirement 10: Accessibility stays

**User story:** As a Deaf or hard-of-hearing user who uses a keyboard or a screen reader, I want the new first view to be as accessible as the old one.

#### Acceptance criteria

1. THE axe audits of `e2e/a11y.spec.ts` (wcag2a, wcag2aa and wcag21aa, no rule turned off) SHALL stay clean in Day and in Night at 1440 and at 390 px, for the station empty (with the hint and the demo button), the station with events, the Settings sheet, each of the three intro steps (opened from "How it works"), `band.html` and `styleguide.html`. In Night the second check with the glow flattened stays.
2. THE tab order SHALL still start with the station controls (Requirement 5.4): brand link, Band simulator link, Settings, the theme buttons, then the Listen card and the Try a sound card, and then the hint's buttons and the demo button. A test SHALL record the order.
3. THE hint SHALL NOT be a live region (Requirement 2.4). THE only announcement of a new sound stays the Latest alert (polite, atomic, once per sound). The demo SHALL announce each of its three sounds once, and nothing else.
4. THE demo button's disabled state SHALL show in words ("Loading the sound model") and not by colour alone.
5. EVERY new target (How it works, Dismiss, Play the demo) SHALL be at least 44 px in both directions, with the visible 3 px focus ring.
6. UNDER reduced motion, THE checks of `listening-station` Requirement 17.3 SHALL still hold: `document.getAnimations()` is empty after a run and after a demo, and the field, the Listen card, the hint and the demo button run no animation or transition.
7. THE canvas SHALL keep its text equivalent (the "Recent:" list and the canvas label). THE empty-field overlay SHALL be real DOM, not canvas text.
8. THE copy SHALL be plain and shall not promise protection: no sentence of the hint, the demo or the eyebrow says that the station keeps the user safe or replaces a smoke alarm. The footer keeps the aid sentence.

### Requirement 11: Tests, docs and gates

**User story:** As the maintainer, I want every change proven by a test that failed first, and the docs to match what ships.

#### Acceptance criteria

1. THE tests SHALL be written before the code and SHALL be seen to fail for the right reason. `tasks.md` names the test file of every task.
2. UNIT and property tests (Vitest, fast-check with a fixed seed, at least 100 runs each) SHALL cover: `DEMO_STEPS` and `planDemo` (literal clip ids, sides, gap, and that every clip id is in the manifest); the backend selection and its fall back (`tests/classify/backend.test.ts`, with fake `tf` objects, including a failing import, `setBackend` false and a throwing warm-up) and `createClassifier` without `backend` still using the default backend; `ringsFor` (literal rings for each urgency, no ring after the end, one pulse ring for an urgent latest ghost, none for a non-latest or non-urgent one, no flash faster than 3 per second); `fogAt`, `particlesAt` and `flashStrength` (literal values, determinism for a seed, bounds, wrapping, a flash of 0 for `NaN`); and the text clip (no sample inside an excluded rectangle).
3. `e2e/station.spec.ts` SHALL gain: the first-view test at 1440 x 900 (ghost field card inside the viewport at scroll 0, the title block at most 140 px, the card the largest, 8 against 4 columns, Listen and Try a sound at its right, no sticky), the scroll-overlap test (Requirement 7.2), the phone first-view test (Requirement 6) and the console test (Requirement 8.7). `e2e/onboarding.spec.ts` SHALL be changed for Requirement 2 (no auto-open, the hint, How it works, Dismiss, the flag, a reload, the blocked and corrupt stores), and every case that needs the intro SHALL open it from "How it works". `e2e/demo.spec.ts` SHALL be new (Requirement 4 at 1440 and 390, reduced motion, a failed clip). `e2e/a11y.spec.ts` SHALL be extended (Requirement 10).
4. THE existing e2e specs SHALL keep passing with every check intact except those this spec amends, which are changed in the same change and listed in the commit summary. No check SHALL be removed or weakened to pass.
5. `README.md` SHALL be updated: the screenshots retaken (Night first, with the demo's three ghosts and the empty field with the demo button), the Onboarding paragraph (the hint instead of an automatic intro), the backend (WASM in the station, the Node tests on CPU) and the latency numbers re-measured or marked as measured on WebGL. `design/DESIGN.md` SHALL be updated (Requirement 11.6). `docs/devpost.md` SHALL match the README. `tests/readme.test.ts` and `tests/writeup.test.ts` SHALL pass.
6. `design/DESIGN.md` SHALL describe the new first view (the 1440 sketch with the ghost field over 8 columns, the 390 sketch with the collapsed dock, the hint, the eyebrow, the empty-field demo button), add the motion tokens and the effects (ripple, fog, particles, beam, shimmer) with their reduced-motion forms, and say the ghost field is not sticky.
7. `.kiro/steering/structure.md` SHALL list the new files and say that the intro opens from the hint, and `.kiro/steering/tech.md` SHALL say that the station runs YAMNet on the WASM backend and the Node tests on CPU. No other steering file changes.
8. `bun run typecheck`, `bun run test`, `bun run e2e` and `bun run build` SHALL all pass, and `bun run hooks:spec-tests` SHALL pass for this spec.

### Requirement 12: Wrist strip, phone dock and phone vibration

**User story:** As a visitor, I want to see the buzz in the first screen and on the phone without hunting for the band simulator, and I want the station not to claim a motor that is not there.

#### Acceptance criteria

1. (Added after the build.) THE ghost field's head SHALL hold a wrist strip, mounted by `mountBuzzStrip` in `src/station/buzz-strip.ts`: a left motor and a right motor, and the name of the last pattern in words (or a plain line before any pattern). WHEN a pattern plays, THE strip SHALL light each motor with the pattern as it plays, taken from the same `HapticCommand` and the same timing as the band simulator, so the two never disagree.
2. THE strip SHALL be visible in the first screen, without scrolling, at 1440 x 900 and at 390 x 844. It SHALL hold no focusable element, SHALL NOT be a live region, and SHALL be the only carrier of nothing: the pattern name, the simulator and the Latest alert say the same in words. UNDER reduced motion it SHALL show the playing state as a static change (a lit motor with the pattern name), with no animation or transition.
3. THE station SHALL count phone vibration as an available output only on a touch device, so a desktop browser that exposes `navigator.vibrate` and has no motor does not claim it. THE output pill SHALL read "Phone vibration" with a phone glyph, and SHALL NOT use a warning triangle for it.
4. BELOW 720 px, WHEN the dock is opened it SHALL lay over the ghost field: the field is sized to the folded dock (Requirement 6.2) and SHALL NOT change size when the dock opens or folds. THE Try a sound chips on a phone SHALL be two rows of three. (This amends Requirement 6.4, which let the dock open as in `listening-station` Requirement 19.2.)
5. A test SHALL cover each point: `e2e/station.spec.ts` for the strip, the first view, the dock and the chips at 1440 x 900 and 390 x 844; `tests/station/` for the strip's command and timing and for the touch-only count; and the existing a11y checks stay clean.

## Out of scope

A later spec covers these. This one SHALL NOT start them, and its tests SHALL NOT depend on them.

- A WebGL path chosen by the user, a backend switch in Settings, or the threaded WASM build (it needs cross-origin isolation headers that static hosting may not give).
- Moving YAMNet into a Web Worker.
- Preloading the model on page load, or a progress bar for the model load.
- More or other demo clips, a demo that loops, or a stop button for the demo.
- Any change to the sound classes, the rules, the threshold, the bearing code, the haptic patterns or the band protocol.
- New ghost shapes, a new theme or a new colour pair beyond Requirement 9.6.
- Testing with Deaf or hard-of-hearing users, screen-reader user tests or tests on a phone or a real room.
