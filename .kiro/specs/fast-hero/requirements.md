# Requirements: Fast hero

## Introduction

A juror opened the hosted station cold and pressed Play the demo. For about two seconds the button said "Loading the sound model" with a play icon, as if it were ready, and nothing landed, because the YAMNet model only started loading on the first press. The first screen was also mostly copy: the ghost field was one card among several, with small ghosts.

This feature does two things:

1. **Preload and an honest loading state.** The classifier starts loading when the station has mounted. The demo button shows a turning ring and "Loading the listener…" until the model is ready, and the first ghost of the demo lands within a second on a warm load.
2. **The ghost field is the hero.** A bigger canvas, bigger ghosts, the urgency key and the side-unknown note moved below the Recent row, the field's subtitle gone, one short privacy line on the Listen card, and no first-visit hint on a phone.

The station stays an aid and not a safety device. The demo plays recorded sample clips. No audio leaves the device, and no request goes to another origin.

Amended by this spec (each amended text is marked in the requirement that changes it): `ghost-first` Requirements 2.3 (the hint on a phone), 4.5 and 4.6 (the loading wording, and when the model loads), 5.2 and 5.6 (the size of the canvas and what sits in the card), 6.3 and 10.4; `listening-station` Requirements 4.5 and 4.6 (the loading wording, and loading on the first press); `listening-live` Requirement 3.3 (the Listen sentence); `ghost-renderer` Requirement 4 (the largest base box) and `ghost-axis` Requirement 2 (the box is kept inside the lane padding). The decisions are listed again in `design.md`.

Terms:

- **Listener**: the YAMNet classifier. The UI says "listener", the code says classifier.
- **Preload**: starting `createClassifier` at mount, once, and sharing its promise.
- **Demo button**: the "Play the demo" button in the empty ghost field.
- **Loading state**: the demo button while the classifier loads: a spinner, "Loading the listener…", `aria-disabled="true"`, `aria-busy="true"`, no play icon.
- **Warm load**: a second visit, with the model in the browser cache or the service worker cache.
- **Hero canvas**: the canvas of the ghost field card.
- **Key row**: the urgency key (Low, Medium, Urgent), its caption and the side-unknown note.
- **Recent row**: the Latest alert and Recent sounds card under the ghost field.
- **Box**: the square a ghost is drawn in (`boxPx` of the layout), in canvas px.
- **Reduced motion**: `prefers-reduced-motion: reduce`.

## Requirements

### Requirement 1: Preload and an honest loading state

**User story:** As a visitor who presses Play the demo on a cold load, I want the button to tell me the listener is still loading, so that I do not press a button that looks ready and does nothing.

#### Acceptance criteria

1. WHEN the station has mounted, THE station SHALL start loading the classifier (`createClassifier({ backend: 'wasm' })`) at once, before any press. This amends `ghost-first` Requirement 4.6 and `listening-station` Requirement 4.6, which loaded the model on the first press.
2. THE station SHALL create the classifier once. EVERY path that needs it (the demo, a Try a sound chip, Start listening) SHALL await that same promise, whether the load is under way or done. A press during the load SHALL start no second load.
3. WHEN the load fails, THE station SHALL set the status pill to its problem state, and the next press that needs the classifier SHALL try the load again and, if it fails again, show the existing message "The sound model could not be loaded. Reload the page to try again." in the Try a sound card (or in the Listen card for Start listening). The load SHALL NOT be retried without a press.
4. WHILE the classifier loads, THE demo button SHALL show a spinner (Requirement 2) and the words "Loading the listener…", SHALL carry `aria-disabled="true"` and `aria-busy="true"`, and SHALL show no play icon. It SHALL NOT use the `disabled` attribute, so the keyboard focus is kept. A press on it (click, Enter or Space) SHALL do nothing.
5. WHEN the classifier is ready, THE demo button SHALL read "Play the demo", show the play icon and no spinner, and SHALL carry neither `aria-busy` nor `aria-disabled` (unless a run is in progress, when it carries `aria-disabled="true"` only).
6. THE words "Loading the listener…" SHALL replace "Loading the sound model" everywhere it appeared: the demo button, the Try a sound card's polite message and the Listen card's message while Start listening waits for the model. This amends `ghost-first` Requirements 4.5 and 10.4 and `listening-station` Requirement 4.5. The words SHALL come from one constant.
7. WHEN a Try a sound chip is pressed while the classifier loads, THE chip's run SHALL wait for the load and then run, with "Loading the listener…" in the Try a sound card's message, and the demo button SHALL stay in its loading state until the load is done.
8. THE preload SHALL ask for no microphone permission and make no request except the model files, the WASM files and the clip list, all of the page's own origin. THE rule of `listening-station` Requirement 16.1 (only same-origin GET requests of the allowed paths) SHALL hold from the page load on.
9. THE new pure logic (the demo button's view for a state) SHALL live in `src/station/demo-view.ts`, use no DOM, `window`, `navigator`, `fetch`, `console`, `Math.random` or `Date`, and SHALL be listed with the pure files of `tests/station/boundaries.test.ts`.

### Requirement 2: The loading ring

**User story:** As a user who sees the loading state, I want a ring that turns, and a still ring if I asked for less motion, so that the wait looks like a wait and not a fault.

#### Acceptance criteria

1. THE spinner SHALL be a CSS ring (a bordered round element, no image, no SVG animation) in the accent colour (`--bb-color-accent`) with one open quarter, the size of the play icon (`--bb-space-4`), drawn from design tokens only.
2. THE spinner SHALL turn once per second: its animation duration SHALL be the token `--bb-motion-spin` (1000ms), added to `tokens.css` and to `design/DESIGN.md`. Its `@keyframes` SHALL be inside `@media (prefers-reduced-motion: no-preference)`.
3. UNDER reduced motion, THE token SHALL be `0s` and no animation SHALL run on the spinner (`document.getAnimations()` holds no spinner animation). THE ring SHALL still show, still, together with the words.
4. THE spinner SHALL be `aria-hidden`. THE state SHALL be said by the words and by `aria-busy`, so colour and motion are never the only carrier.
5. THE spinner and the play icon SHALL never show together: the spinner while loading, the play icon otherwise, hidden through the `hidden` attribute with a CSS rule that makes `[hidden]` win over the element's own `display`.
6. THE demo button SHALL stay at least 44 px high and wide, with the standard focus ring, in the loading state too, and the label SHALL keep the contrast pair of the shimmer button.

### Requirement 3: A warm first ghost within a second

**User story:** As a returning visitor, I want the demo to start the moment I press it.

#### Acceptance criteria

1. ON a warm load, WHEN the demo button reads "Play the demo" and is pressed, THE first ghost of the demo (the first `.bb-ghost-field__items li[data-class]`) SHALL be in the page less than 1000 ms after the press, measured in the page from the press to the ghost's insertion.
2. THE demo's first step (`planDemo` index 0) SHALL start at once: `planDemo(0, start, start)` is `start`, and the station SHALL NOT wait on a timer, the clip list, a settings read or a model load before the first run (the clip list and the model are already loaded when the button is enabled). A test SHALL check the schedule and the station code for a wait before step 0.
3. THE later steps keep `DEMO_GAP_MS` (1200 ms) from the start of the one before, as in `ghost-first` Requirement 4.3. This requirement SHALL NOT change the gap.
4. THE feature SHALL NOT add a request to the demo's path: the three clips are fetched by `runSound` as today.

### Requirement 4: Bigger ghosts

**User story:** As a visitor, I want the ghosts to be large enough to read at a glance on the first screen.

#### Acceptance criteria

1. `GHOST_BOX_MAX_PX` SHALL be 120 (it was 72). `ghostBasePx` SHALL stay in [32, 120]. This amends `ghost-renderer` Requirement 4 (the largest base box).
2. A box SHALL never be wider than the lane padding holds: at most `2 * (FIELD_PADDING_X - glowBlur)` px, which is 144 px for an urgent ghost, so a ghost and its glow stay inside the field at the outer edge of its lane. THE urgent box therefore stops at 144 px, the medium box at 164 px and the low box at 172 px, and the box SHALL still be `max(basePx, min(basePx * scale, room, that limit))`. This amends `ghost-axis` Requirement 2, whose padding is unchanged (90 px).
3. WHEN the demo has landed its three ghosts on a hero canvas (760 x 590 px, three rows), THE knock (medium urgency) box SHALL be at least 80 px and the baby (urgent) box at least 140 px. At 1440 x 900 the e2e test SHALL read the boxes from the DOM (`data-box` of the list item, Requirement 8).
4. THE box SHALL keep growing with urgency, without going down: low is not larger than medium and medium is not larger than urgent, for every field size.
5. THE label, the glow gap and the margins of `ghost-renderer` and `ghost-axis` SHALL not change, and no ghost's block SHALL cross another's or the field's margins (the existing layout properties).

### Requirement 5: The ghost field is the hero on a desktop and a phone

**User story:** As a visitor, I want the ghost field to take most of the first screen.

#### Acceptance criteria

1. AT 1440 x 900 and at scroll 0, THE hero canvas SHALL be at least 560 px high and at least 720 px wide, and the whole ghost field card (its bottom edge too) SHALL be above the fold, inside the viewport. This amends `ghost-first` Requirement 5.2 (the canvas at least 360 px, the card at least 480 px).
2. THE card SHALL give the canvas the room: 16 px of padding (`--bb-space-4`) at 720 px and wider, a 12 px gap (`--bb-space-3`) between its parts and 8 px (`--bb-space-2`) between the canvas and the Recent: list. THE card SHALL have a `min-height` (the clamp of `--bb-field-min`, the room down to the fold and `--bb-field-max`) and no fixed height, and the canvas SHALL have a floor of 560 px (`--bb-space-8` times 8.75) so it can never be squeezed under it. `--bb-field-max` SHALL be 760px (it was 720px).
3. AT 390 x 844 and at scroll 0, THE hero canvas SHALL be at least 460 px high, and the card SHALL still end above the folded dock (`ghost-first` Requirement 6.2 stays).
4. THE urgency key (Low, Medium, Urgent) and the side-unknown note SHALL leave the ghost field card and sit under the Recent row, in a row of their own across the 8 columns of the field (grid row 5, the pipeline card moves to row 6). THE key and the note keep their words ("Urgency key" list name, the words Low, Medium and Urgent, `SIDE_UNKNOWN_NOTE`). They MAY fall below the fold at 1440 x 900. THEY stay hidden below 720 px as today: the labels and the Recent list already say the urgency and "Side unknown" in words. This amends `ghost-first` Requirement 5.6.
5. THE field's subtitle "Shape is the sound, place is the side, glow is how urgent." SHALL be removed from above the canvas. Its words SHALL be the caption of the urgency key (a muted `caption` paragraph over the key), so the legend is still on the page, in the DOM, for a screen reader.
6. THE ghost field card SHALL stay not sticky and without a `z-index`, the DOM and tab order SHALL stay as they are, and no other card SHALL overlap it (`ghost-first` Requirement 7).

### Requirement 6: Less copy above the fold

**User story:** As a first-time visitor, I want fewer words between me and the ghost field.

#### Acceptance criteria

1. THE Listen card's sentence (`LISTEN_NOTE`) SHALL be "Listens on this device only. Nothing is recorded or sent." It keeps the privacy meaning of the sentence it replaces: the audio stays on the device and nothing is recorded or sent. This amends `listening-live` Requirement 3.3 and `ghost-first` Requirement 3.3 (the privacy sentence unchanged). The phone's short caption ("Processed on this device. Never recorded or sent.") SHALL stay.
2. BELOW 720 px, THE first-visit hint ("New here? …") SHALL NOT be shown (not in the layout, not focusable, not announced), because the field's own Play the demo button says the same. FROM 720 px it SHALL show as today. This amends `ghost-first` Requirement 2.3. The hint is still mounted, so a resize to a desktop shows it, and Dismiss and the flag work as before.
3. HOW IT WORKS SHALL stay reachable on a phone: the Settings sheet's "Show intro again" pill (`data-settings="intro"`) opens the intro at step 1 whatever the flag says (`ghost-first` Requirement 2.7, unchanged). A test SHALL open the intro that way at 390 x 844.
4. THE copy rules of `accessibility` SHALL hold: no sentence promises protection, and the footer keeps the aid sentence.

### Requirement 7: Accessibility stays

**User story:** As a Deaf or hard-of-hearing user who uses a keyboard or a screen reader, I want the new loading state and the new layout to be as accessible as the old ones.

#### Acceptance criteria

1. THE axe audits of `e2e/a11y.spec.ts` SHALL stay clean in Day and Night at 1440 and 390 px, with the demo button in its loading state and in its ready state, and with the key row under the Recent row.
2. THE loading state SHALL be told in words ("Loading the listener…"), by `aria-busy` and by the ring, never by colour alone. THE Try a sound card's polite live region SHALL carry the same words while a chip waits for the model.
3. THE tab order SHALL not change (`ghost-first` Requirement 5.4): the key row holds no focusable element.
4. UNDER reduced motion no animation SHALL run on the spinner, the shimmer or the field, as `ghost-first` Requirement 10.6 requires.

### Requirement 8: Positions and sizes can be read by a test

**User story:** As the maintainer, I want the ghost sizes and the canvas size to be readable from the page, so that an e2e test can check them without pixel reading.

#### Acceptance criteria

1. EACH ghost list item (`.bb-ghost-field__items li[data-class]`) SHALL carry `data-box`, the box of the ghost in canvas px, rounded to one decimal, next to its existing `data-x` and `data-side`. IF the list item already carries it, this requirement is met by a test that says so. THE value SHALL come from the same layout the canvas draws.
2. THE canvas's drawn size is its CSS box (`getBoundingClientRect()`), so no attribute is needed for it.

### Requirement 9: Tests, docs and gates

**User story:** As the maintainer, I want every change proven by a test that failed first, and the docs to match what ships.

#### Acceptance criteria

1. THE tests SHALL be written before the code, and `tasks.md` names the test file of every task.
2. UNIT and property tests SHALL cover: the demo button's view for the four states of loading and busy (`tests/station/demo-view.test.ts`); the Listen sentence; the layout's box sizes (`tests/ghosts/layout.test.ts`, `tests/ghosts/properties.test.ts`, `tests/ghosts/constants.test.ts`); the station styles for the spinner, the hint on a phone, the canvas floor, the card padding and the key row's grid row (`tests/station/fast-hero-styles.test.ts`); and the schedule of the demo's first step (`tests/station/demo.test.ts`).
3. `e2e/fast-hero.spec.ts` SHALL check: the loading state on a cold load and its change to Play the demo; press to first ghost under 1000 ms on a warm load; the canvas sizes and ghost boxes at 1440 x 900 and 390 x 844; and save `e2e/screenshots/hero-1440-night.png` and `e2e/screenshots/hero-390-night.png` after the demo. THE existing e2e specs that quote the old wording, the Listen sentence, the field subtitle or the hint at 390 SHALL be updated in the same change.
4. `design/DESIGN.md` SHALL list `--bb-motion-spin` and the new `--bb-field-max`. `.kiro/steering/structure.md` SHALL list `demo-view.ts`; that file is outside the builder agent's write scope (src, tests, e2e, .kiro/specs, design, public), so the reviewer applies it.
5. THE README SHALL name this spec in its list of specs, and `docs/devpost.md` SHALL give the new spec count (21). Both files are outside the builder agent's write scope, so the reviewer applies them; until then `tests/readme.test.ts` and `tests/writeup.test.ts` fail on exactly these two points.
6. `bun run typecheck`, `bun run test` and `bun run hooks:spec-tests` SHALL pass. `bun run e2e` and `bun run build` are run by the reviewer.

## Out of scope

- A progress bar, or a percentage, for the model load.
- Moving the model into a Web Worker, or any change to the WASM backend.
- A change to the demo's clips, order or gap, or to the sound classes, the rules or the bearing code.
- A new colour pair: the spinner is decoration beside the words.
- Testing with Deaf or hard-of-hearing users, screen-reader user tests, or a real phone.
