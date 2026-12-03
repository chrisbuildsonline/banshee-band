# Requirements: Phone preview

## Introduction

A visitor with no phone at hand cannot see what the band does. The station has a small "mini phone" in the ghost field's head (round 5, `src/station/phone-mirror.ts`), but at about 60 x 58 px it shows a glyph and a word and nothing of the buzz. This feature replaces it with a large phone preview inside the ghost field card, to the right of the canvas, that shows what the phone page shows for each alert: the arrow, the class ghost, the words, the buzz pattern as ticks with a moving playhead, the edge flash and, for an urgent alert, the whole urgent screen.

The preview is decoration for sighted visitors: each alert is already announced by the Latest alert, so the preview is `aria-hidden`. It never replaces a real phone, and it says "simulated" unless a phone is paired. The station stays an aid and not a safety device. Nothing leaves the device.

Amended by this spec: `fast-hero` Requirement 5.1 (the hero canvas is at least 460 px wide at 1440 x 900, no longer 720 px; its 560 px height and the card above the fold stay). The round 5 mini phone mirror (`src/station/phone-mirror.ts`, `.bb-mirror` in `magic.css`, `e2e/magic-motion.spec.ts`) is replaced by this feature.

Terms:

- **Preview**: the phone preview element, `.bb-preview`, a child of the ghost field card (`[data-card="ghosts"]`).
- **Alert**: one `HapticCommand` played by the simulator output, the same command the phone band output posts.
- **Ticks**: one bar per pulse of `phoneVibration(side, rhythm)`, which is the side cue ticks followed by the class rhythm.
- **Paired**: a phone is connected to the station's room (the phone band output is available).
- **Urgent**: urgency `high` (alarm and baby).
- **Reduced motion**: `prefers-reduced-motion: reduce`.

## Requirements

### Requirement 1: Where it sits

**User story:** As a visitor on a desktop, I want to see the phone beside the ghost field, so that I see what a phone would do without leaving the first screen.

#### Acceptance criteria

1. FROM 720 px wide, THE preview SHALL sit inside the ghost field card, to the right of the canvas, and SHALL be 220 to 260 px wide (the design uses `--bb-space-8` times 3.75, 240 px). THE card SHALL give the preview its own grid column and the canvas the rest.
2. AT 1440 x 900 and at scroll 0, THE canvas SHALL be at least 460 px wide and at least 560 px high, and the whole card (its bottom edge too) SHALL be above the fold. This amends `fast-hero` Requirement 5.1, whose 720 px width becomes 460 px.
3. BELOW 720 px, THE preview SHALL be hidden (`display: none`: not in the layout and not in the accessibility tree). THE phone page itself is the preview there.
4. THE preview SHALL replace the small mirror: `src/station/phone-mirror.ts` and its styles in `magic.css` SHALL no longer be used by the station, and the head of the card SHALL hold the title and the wrist strip only.
5. THE preview SHALL not change the tab order: it holds no focusable element.

### Requirement 2: The view model

**User story:** As the maintainer, I want what the preview shows to come from one pure function, so that it can be tested without a browser.

#### Acceptance criteria

1. `src/station/phone-preview.ts` SHALL export a pure `previewView(command, paired)` and a pure `idleView(paired)`. They SHALL use no DOM, `window`, `navigator`, `fetch`, `console`, `Math.random` or `Date`.
2. `previewView` SHALL return: the title; the class; the class word (the phone page's `classWord`); the detail line "<side> · <urgency>" such as "Centre · Urgent" or "Left · Medium" (the phone page's `sideWord` and `urgencyWord`); the arrow (`left`, `right`, `centre` or `unknown`); the edge (`left`, `right`, `both` or `none`, as `phoneView`); `urgent` (true only for urgency `high`); and the ticks.
3. THE ticks SHALL be the pulses (the even places, above 0 ms) of `phoneVibration(command.side, command.vibrate)`. EACH tick SHALL carry its start and length in ms and its `leftPct` and `widthPct` of the whole pattern (the sum of all entries, gaps included), rounded to 2 decimals, so widths are in proportion to ms. THE ticks SHALL be in order and never overlap, and their count SHALL equal the number of pulses.
4. THE title SHALL be "Phone preview (simulated)" unless paired, and "Your phone band" when paired.
5. `idleView(paired)` SHALL give the same title, the word "Waiting for a sound", no class, no ticks, no edge, `urgent` false and the arrow `none`.

### Requirement 3: What it shows

**User story:** As a visitor, I want the preview to look like the phone page, so that I understand what a phone shows and feels.

#### Acceptance criteria

1. WHEN an alert plays, THE preview SHALL show, from the view: the arrow on the side of the sound (up for centre, a dashed ring with a question mark for unknown), the class ghost (large, half the preview's width, drawn by `createGlyph` at the alert's urgency), the class word and the detail line, and the title above them.
2. THE ticks SHALL be drawn as one bar per tick in a track (`.bb-preview__tick`), each `leftPct` and `widthPct` of the track. WHILE the pattern buzzes, a playhead (`.bb-preview__playhead`) SHALL move across the track in the pattern's total time and then stop at its end. A new alert SHALL start the playhead again.
3. WHEN an alert plays, THE preview SHALL flash the edge of its frame on the side of the sound for 800 ms (`PREVIEW_EDGE_MS`, the phone page's time): the left edge, the right edge, or both for centre, and none for an unknown side. THE flash SHALL be a state (`data-edge`) set when the alert plays and cleared 800 ms later.
4. WHEN the alert is urgent, THE preview SHALL show the urgent screen: its frame filled with `--bb-urgent-screen`, all its text, the arrow, the ticks and the ghost in `--bb-on-urgent` (7.64:1 in Day and 10.73:1 in Night, the phone page's pair). IT SHALL stay until the next alert, which replaces it.
5. BEFORE any alert, THE preview SHALL show the idle ghost (dimmed) and the words "Waiting for a sound", and no ticks, no arrow and no edge.
6. EVERY state SHALL be told by words and shapes: the class word, the side and urgency words, the arrow shape and the ticks. Colour SHALL never be the only carrier.
7. THE words "Buzzing" SHALL show while the pattern plays (`data-state="buzzing"`) and not after (`data-state="done"`), so the buzz is also a state in text.

### Requirement 4: Paired or simulated

**User story:** As a visitor who paired a phone, I want the preview to say it is my phone, and as one who did not, I want it to say it is a simulation.

#### Acceptance criteria

1. WHILE no phone is paired, THE title SHALL read "Phone preview (simulated)". WHILE a phone is paired, it SHALL read "Your phone band".
2. THE title SHALL follow the pairing at once, also before any alert: when a phone joins or leaves the room, the title changes without a new alert. THE phone card SHALL tell the station through an optional `onPaired(paired)` callback.
3. THE preview SHALL be fed by the simulator output's `play`, which every alert reaches whatever "Buzz on" says, and the phone band output posts the same command to the paired phone, so the preview mirrors the alerts sent to that phone. A muted or dropped sound plays no command and so shows nothing.

### Requirement 5: Motion and accessibility

**User story:** As a user who asked for less motion, or who uses a screen reader, I want the preview to stay still and quiet.

#### Acceptance criteria

1. THE preview SHALL be `aria-hidden="true"`: the alert is already announced by the Latest alert, so nothing is said twice.
2. UNDER reduced motion, THE playhead SHALL not move, no flash or shake animation SHALL run, and no transition SHALL run (`document.getAnimations()` holds no preview animation). The edge, the urgent screen, the ticks and the words SHALL still change as states.
3. WHERE motion is allowed, THE playhead SHALL be a CSS animation of the pattern's total time (set as a custom property from the view), the preview frame SHALL shake while an alert buzzes and the urgent screen SHALL flash, each with the existing tokens `--bb-motion-mirror-shake` (340 ms) and `--bb-motion-mirror-flash` (700 ms). NOTHING SHALL flash or shake more than 3 times a second: every looping animation of the preview SHALL use a token of at least 333 ms. All `@keyframes` SHALL sit inside `@media (prefers-reduced-motion: no-preference)`.
4. THE styles SHALL use design tokens only (no colour literal) and the one 720 px breakpoint.
5. THE axe audits (`wcag2a`, `wcag2aa`, `wcag21aa`) SHALL stay clean with the preview idle and after an urgent alert, in Night at 1440 x 900.

### Requirement 6: Tests, docs and gates

**User story:** As the maintainer, I want every change proven by a test that failed first, and the docs to match what ships.

#### Acceptance criteria

1. THE tests SHALL be written before the code, and `tasks.md` names the test file of every task.
2. `tests/station/phone-preview.test.ts` SHALL cover the view model (Requirement 2) with unit and property tests. `tests/station/phone-preview-styles.test.ts` SHALL cover the styles and the wiring (Requirements 1, 4, 5). The tests of the old mirror SHALL be replaced: `tests/station/phone-mirror.test.ts` SHALL check that the station no longer mounts the mirror, and `tests/ui/magic-styles.test.ts` SHALL no longer expect the mirror's keyframes.
3. `e2e/phone-preview.spec.ts` SHALL check at 1440 x 900, after Play the demo: the preview shows Baby, the urgent screen (`data-urgent`) and the up arrow (`data-arrow="centre"`); the number of `.bb-preview__tick` equals the pattern's pulse count (`data-ticks`); the title is "Phone preview (simulated)"; the preview is to the right of the canvas, inside the ghost field card and above the fold; the canvas is at least 460 px wide; and that under reduced motion nothing animates. At 390 x 844 it SHALL be hidden. Axe SHALL be clean in Night. It SHALL save `e2e/screenshots/phone-preview-1440-night.png`. `e2e/magic-motion.spec.ts` SHALL no longer test the mirror, and `e2e/fast-hero.spec.ts` SHALL expect a canvas at least 460 px wide (Requirement 1.2).
4. `.kiro/steering/structure.md` SHALL list the new files and drop `phone-mirror.ts`, and the old mirror's two files (`src/station/phone-mirror.ts`, `tests/station/phone-mirror.test.ts`) SHALL be deleted. Those paths are outside the builder agent's write scope or beyond its commands (no delete), so the reviewer applies them.
5. THE README SHALL name this spec in its list of specs, and `docs/devpost.md` SHALL give the new spec count (24). Both are outside the builder agent's write scope, so the reviewer applies them; until then `tests/readme.test.ts` and `tests/writeup.test.ts` fail on exactly these two points.
6. `bun run typecheck`, `bun run test` and `bun run hooks:spec-tests` SHALL pass. `bun run e2e` and `bun run build` are run by the reviewer.

## Out of scope

- Playing sound, or a second preview for the band simulator.
- Making the preview focusable or announced.
- A preview below 720 px, a different layout of the card's head, or any change to the phone page itself.
- A change to the vibration patterns, the side cue or the relay protocol.
- A real phone test, or tests with Deaf or hard-of-hearing users.
