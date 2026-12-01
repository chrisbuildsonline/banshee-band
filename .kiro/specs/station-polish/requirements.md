# Requirements: Station polish (first-visit fixes)

## Introduction

A juror used the hosted station at 1440 x 900 and 390 x 844 and found five rough edges on the first visit:

1. "No phone? Preview the phone band" opens its preview below the fold, inside a `<details>` panel at the bottom of the right column. The juror had to scroll to find it.
2. The line "Works offline after the first visit." appears only when the service worker is ready, and pushes everything under it down by about 20 px.
3. Before any run, the pipeline card shows a huge em dash as the onset-to-output number (it reads as a white bar) and "— ms" on every step.
4. The band simulator's motor cards say "0 %" with an empty bar after a pattern ends, right beside the Pattern card's full bars. That reads as a contradiction.
5. The empty "Latest alert" card ("No sound yet", "Recent sounds", "No sounds yet. Choose a sound to try.") is a big empty box under the first screen.

This feature fixes the five. Nothing else on these screens changes: the classes, the pipeline, the relay, the vibration and the announcements are as before. The station stays an aid and not a safety device.

Read before this spec: the steering files, `.kiro/specs/phone-band/requirements.md` (7, 18 and 19), `.kiro/specs/listening-station/requirements.md` (11, 12 and 13), `.kiro/specs/latency/requirements.md` (5 and 6), `.kiro/specs/listening-live/requirements.md` (7) and `.kiro/specs/haptic-outputs/requirements.md` (4).

Each requirement says which earlier criteria it amends. An earlier criterion that is not named stays as written.

Terms:

- **Pair dialog**: the modal dialog named "Scan with your phone" (`phone-band` Requirement 19.1).
- **Preview dialog**: the new modal dialog named "Phone band preview" (Requirement 1).
- **Title section**: `.bb-station-title`, the block under the header with the h1 and the offline line.
- **Empty pipeline**: the pipeline card before the first run, and after `clear()`.
- **Live level**: the level of a motor at this moment of a playing pattern, `data-level` of its card.
- **Peak**: the highest level a motor reaches in a pattern, as a whole percent (`percentOf`), over all its segments.
- **Empty alerts card**: the Latest alert and Recent sounds card before the first sound (and after `clear()`).

## Requirements

### Requirement 1: The phone preview opens in a centred dialog

**User story:** As a juror without a phone at hand, I want to press one button and see the phone band in the middle of the screen, without scrolling.

This requirement amends `phone-band` Requirement 19.4 (the details panel becomes a button and a dialog) and the list of controls in 7.8 (the Phone band card gets one more button). The tab order of the station gains a button where it had a summary.

#### Acceptance criteria

1. THE Phone band card SHALL show a button "No phone? Preview the phone band" (a real `<button type="button">`, secondary pill, at least 44 px high, `aria-haspopup="dialog"`) in place of the `<details>` panel. It SHALL sit after the pair and New room pills, and SHALL be shown whatever the relay answered.
2. WHEN the button is pressed, THE card SHALL open a modal dialog (a native `<dialog>` opened with `showModal()`) named "Phone band preview". The dialog SHALL hold, in this order: the phone page in a phone-sized frame, a one-line caption "These alerts are examples, not sounds heard here.", and a secondary pill "Close".
3. THE frame SHALL be an `<iframe>` titled "Phone band preview" with the source `phone.html?preview=1`. THE iframe SHALL exist only while the dialog is open: it SHALL be made when the dialog opens and removed when it closes, so no example alert runs and nothing loads while it is closed.
4. WHEN the person presses Escape or Close, THE dialog SHALL close, THE iframe SHALL be removed and THE focus SHALL return to the button that opened it. THE focus SHALL stay inside the dialog while it is open (the native modal behaviour).
5. AT 1440 x 900 and at 390 x 844, THE whole iframe SHALL lie inside the viewport and its horizontal centre SHALL be within 2 px of the centre of the viewport. THE dialog SHALL be centred like the pair dialog. THE iframe height SHALL come from the viewport height (`dvh`) so the Close pill is also inside the viewport at 844 px.
6. THE preview dialog SHALL pass an axe audit (`wcag2a`, `wcag2aa`, `wcag21aa`) in Day and in Night while open. THE styles SHALL use design tokens only. THE dialog SHALL add no timer, no request of its own and no sound; the preview page keeps `phone-band` Requirement 19.5 to 19.7.
7. THE words of the preview (the button text, the dialog name, the iframe title, the source and the caption) SHALL be exported constants of `src/station/phone-card.ts`, so a unit test reads them.

### Requirement 2: The offline line reserves its space

**User story:** As a user, I do not want the page to jump when the service worker finishes caching.

This requirement amends `listening-live` Requirement 7.3 ("once `data-offline-ready` is set, and not before"): the line stays hidden until then, but it no longer leaves the layout.

#### Acceptance criteria

1. THE line "Works offline after the first visit." SHALL take its space from the first paint. WHILE `<html>` has no `data-offline-ready`, THE line SHALL be invisible (`visibility: hidden`, so it is also out of the accessibility tree) and SHALL NOT use `display: none`. WHEN `data-offline-ready` is set, it SHALL become visible with no change of size or position.
2. SETTING `data-offline-ready` SHALL NOT move any element: the top of the title section, its height, and the top of the ghost field card SHALL be the same before and after, at 1440 x 900 and at 390 x 844.
3. THE line SHALL stay plain text with no colour-only meaning, and under reduced motion SHALL have no transition.

### Requirement 3: The empty pipeline shows no number

**User story:** As a user, I do not want a placeholder that looks like a white bar before anything has run.

This requirement amends `listening-station` Requirement 13.2 (the stage time before the first run is no longer "— ms") and `latency` Requirements 3.3, 5.5 and 8.8 (the figure before the first run). The figure of a run that the Settings muted keeps `latency` Requirement 6.6 ("Onset to output: — ms" with the "Nothing buzzed" note).

#### Acceptance criteria

1. BEFORE the first run (and after `clear()`), THE latency figure SHALL show no number and no unit. THE only text in the number's place SHALL be "Run a sound to measure it." in muted caption type. THE figure's text SHALL read "Onset to output: Run a sound to measure it." and the wrapper SHALL carry `data-empty`. THE separate note SHALL be empty then, so the sentence is not said twice. THE figure SHALL carry no `data-latency-ms` and the wrapper no `data-latency-source`, as before.
2. AFTER a run with a number, THE figure SHALL be as in `latency` Requirement 3 (number in display type, unit "ms", the clip or live note). AFTER a run without a number (nothing buzzed), it SHALL be as in `latency` Requirement 6: "Onset to output: — ms" and the "Nothing buzzed" note. `data-empty` SHALL be absent after any run.
3. `format.ts` SHALL export `stageTimeText(ms: number | null): string` ("" for `null`, else `formatMs(ms)`) and `latencyFigure(ms, source)` returning the number text, whether the unit shows, the note and the kind (`empty`, `measured` or `unmeasured`), and `LATENCY_NOTES`. `pipeline-view.ts` SHALL use them, so the rules are tested without a browser.
4. BEFORE the first run, EACH of the five stages SHALL show only its "No ... yet" line ("No clip yet", "No label yet", "No side yet", "No pattern yet", "Nothing played yet") and an empty time: no "— ms" text and no `data-ms`. AFTER a run, every stage time SHALL be `formatMs` of its number with `data-ms`, as before.

### Requirement 4: Motor cards say Off, the live level, then the peak

**User story:** As a user of the band simulator, I want the motor cards and the Pattern card to agree after a pattern ends.

This requirement amends `haptic-outputs` Requirement 4.2 (the number and unit of a motor card) and 4.4 (the number and `data-level` always agree). `data-level` keeps meaning the live level (0 when no pattern is playing), so the station's and the band page's recordings of it are unchanged. A new `data-state` and `data-peak` say what the card shows.

#### Acceptance criteria

1. BEFORE any pattern has played, EACH motor card SHALL show the word "Off" in place of the number, no "%" unit, no caption, and an empty bar. THE card SHALL carry `data-state="off"`.
2. WHILE a pattern plays, EACH motor card SHALL show the live level as now (the whole percent as the number, the "%" unit, the bar at that width), with `data-state="live"` and `data-level` equal to the number. THE card SHALL show no caption. A rest in the middle of a pattern is a live level of 0, so the card shows "0" and "%" then, as now.
3. WHEN the pattern ends (the final 0/0 at its total time, or a stop), EACH motor card SHALL show the peak of that pattern for that motor as the number with its "%" unit, the bar at the peak width (still, no further change), and the caption "Peak of the last pattern", with `data-state="peak"`, `data-peak` equal to the peak percent and `data-level` 0. THE card SHALL stay so until the next pattern starts. A pattern whose peak is 0 for a motor (strength set to 0) SHALL leave that card as in criterion 1.
4. WHEN the next pattern starts, THE cards SHALL return to criterion 2. A pattern that replaces a playing one SHALL NOT show the peak in between (no stale peak).
5. THE caption line SHALL reserve its height from the first paint, so showing it moves nothing. THE peak and the pulse bars of the Pattern card then agree: the last pattern stays on screen in both.
6. THE live region rules of the band page SHALL not change: the live line of the simulator is set once per choice, and nothing in a motor card is `aria-live`. `e2e/band.spec.ts` keeps its live-region test unchanged.
7. THE pure rules SHALL live in `src/band/motor-view.ts` (`peakPercent`, `motorView`, `PEAK_CAPTION`), tested with literals. `createSegmentPlayer` SHALL take an optional third argument `onEnd`, called once after the final 0/0 of a command that ran to its end and after a `stop()` that cancelled a playing command, and never for a command that another `play` replaced, nor for a `stop()` when nothing plays. It SHALL be called after an empty command's 0/0 as well. A throwing `onEnd` SHALL be ignored.

### Requirement 5: A helpful empty Latest alert card

**User story:** As a first-time visitor, I want the card under the first screen to tell me what will appear in it, and not be a tall empty box.

This requirement amends `listening-station` Requirement 11.6 (the empty list line is no longer visible text) and 12.2 (the "No sound yet" text of the Latest alert is no longer visible before the first run). Their texts stay in the page for screen readers.

#### Acceptance criteria

1. BEFORE the first sound (and after `clear()`), THE alerts card SHALL show one visible line: "Sounds you play or hear land here, newest first." and nothing else. THE card SHALL be as tall as that line plus its padding: no tall empty box, and no stretching in a grid or flex parent (`align-self: start`).
2. THE Latest alert region (`#latest-alert`, `aria-live="polite"`, `aria-atomic="true"`) SHALL stay in the page with its text "No sound yet", the "Latest alert" heading SHALL stay, the "Recent sounds" heading and its list (`aria-labelledby` the heading) SHALL stay, and the line "No sounds yet. Choose a sound to try." SHALL stay. All of them SHALL be visually hidden in the empty state (the clip technique, not `display: none`, so the live region stays in the accessibility tree and keeps its role and name). The card SHALL keep `aria-labelledby="alert-title"`.
3. WHEN the first sound arrives, THE hint line SHALL go and the heading, the Latest alert and the list SHALL show as before. `clear()` SHALL bring the empty state back. THE card SHALL carry `data-empty` exactly while it is empty.
4. THE hint SHALL be plain muted text, not focusable, not a live region. THE empty card SHALL hold nothing focusable, as before.
5. THE words SHALL be exported constants of `src/station/format.ts` (`EMPTY_ALERT_HINT`, and the two existing empty texts), so a unit test reads them.

### Requirement 6: Tests, docs and gates

**User story:** As a maintainer, I want tests that fail when one of the five fixes breaks, and a green repository.

#### Acceptance criteria

1. UNIT tests SHALL be written before the code and fail for the right reason first: `tests/station/format.test.ts` (Requirement 3 and 5 words and rules), `tests/band/motor-view.test.ts` and `tests/band/segment-player-end.test.ts` (Requirement 4), `tests/station/phone-card.test.ts` (Requirement 1 words) and `tests/station/station-polish-styles.test.ts` (the style rules of Requirements 1, 2 and 5).
2. PLAYWRIGHT: `e2e/pair-overlay.spec.ts` SHALL cover Requirement 1 at 1440 x 900 and 390 x 844 (open, centred, inside the viewport, Escape, Close, iframe removed, focus back, axe). `e2e/station-polish.spec.ts` SHALL cover Requirements 2 to 5 and save `e2e/screenshots/polish-1440-night.png` (full page) and `polish-390-night.png`. The e2e expectations that the change breaks SHALL be updated: `e2e/station.spec.ts`, `e2e/a11y.spec.ts`, `e2e/latency.spec.ts` and `e2e/band.spec.ts`.
3. THE feature SHALL add no dependency, change nothing in `src/haptics/`, `src/audio/`, `src/classify/`, `src/bearing/` and `src/events/`, and make no network request of its own.
4. `bun run typecheck`, `bun run test` and `bun run hooks:spec-tests` SHALL pass. The reviewer runs `bun run e2e` and `bun run build`.
5. `README.md` SHALL name the spec `station-polish` in its list of specs (`tests/readme.test.ts` checks that every folder under `.kiro/specs` appears there), and `docs/devpost.md` SHALL count it (`tests/writeup.test.ts` checks "<n> specs" against the folders). Both files are outside what the builder agent may write: the reviewer makes both edits.

### Requirement 7: The side-unknown note shows only when it applies

**User story:** As a user, I do not want an explanation of "Side unknown" on screen when no ghost says it.

This requirement amends `fast-hero` Requirement 5.4 and `listening-station` Requirement 19.5 (the note is no longer always visible). Its words (`SIDE_UNKNOWN_NOTE`) stay as they are. This is juror finding 6.

#### Acceptance criteria

1. THE note "Side unknown means both microphones heard the sound alike: ..." (`.bb-station-ghosts__unknown`) SHALL be hidden (the `hidden` attribute, `display: none`; not an empty paragraph) while no ghost on the field has the side `unknown`, and while no one-channel microphone note was given.
2. THE note SHALL show while at least one ghost on the field has the side `unknown`, and after the Listen card gave the one-channel microphone note (`MONO_TEXT`) in the current listening session. THE one-channel flag SHALL end when listening stops or fails.
3. THE note SHALL follow the field: a new ghost with an unknown side shows it, and it hides again when that ghost expires or the field is cleared, with no further action. THE field SHALL tell the station about each change of its ghosts through an `onChange` option of `mountGhostField`, called with copies of the layouts.
4. THE rule SHALL be the pure function `showUnknownNote(sides, monoNoted)` of `src/station/side-note.ts`. THE note SHALL stay plain text, not focusable and not a live region.

### Requirement 8: Play the demo gives the side picker back

**User story:** As a user who chose a side in Try a sound, I want that choice to be there after the demo.

This is juror finding 7.

#### Acceptance criteria

1. THE Try a sound card SHALL offer `side()` (the side chosen now) and `setSide(side)` (checks that radio, plays nothing).
2. WHEN the demo runs, EACH step SHALL show its own side in the picker, and WHEN the demo ends the picker SHALL be set back to the side chosen before the demo started. THIS SHALL also hold when a step fails or a clip is missing (the restore is in the `finally` of the demo).
3. THE chips SHALL still run with the side the demo step names, not with the picker's value read later.

### Requirement 9: Ghost captions stay inside their lane on a phone

**User story:** As a user on a 390 px phone, I want each ghost's caption to sit inside its lane, so that "Knock · Left · Medium" does not run across the dividers.

This requirement amends `ghost-axis` Requirements 2.4 (the lane padding of a narrow field) and 4.3 (the caption wrap) for fields narrower than 600 px. From 600 px up nothing changes. This is juror finding 8.

Terms: **Narrow field**: a field narrower than `NARROW_FIELD_PX` (600). **Caption lane**: the x range a caption may use: for a left ghost from 8 px to the left divider, for a right ghost from the right divider to 8 px short of the field's right edge, for a centre or unknown ghost between the dividers.

#### Acceptance criteria

1. IN a narrow field, THE padding SHALL be `fieldPaddingX(width)`: `FIELD_PADDING_X` (90) x `width / 600`, but not under `FIELD_PADDING_MIN_X` (48). From 600 px it SHALL be 90 as before. THE lanes SHALL stay equal thirds of the inner width (`width - 2 x padding`), and `laneEdges`, `laneX` and the dividers SHALL use this padding.
2. IN a narrow field, THE caption SHALL be two centred lines when a measure is given: the class name, then "<side> · <urgency>" with " · x<n>" for a count of 2 or more. THE separator and the words SHALL be those of `labelText`, which SHALL NOT change.
3. THE caption font SHALL be 13 px. WHERE a line is wider than the caption lane, THE font SHALL shrink to fit, but never under 12 px (`CAPTION_FONT_MIN_PX`). WHERE a line still does not fit at the chosen size, it SHALL wrap at the separators, then between words, then inside a word (`wrapCaption`), and never end in an ellipsis.
4. EVERY caption line SHALL lie inside the caption lane: the layout SHALL expose `captionFontPx`, `captionLeft` and `captionRight`, and `captionCentreX(layout, lineWidth)` SHALL place each line centred under the ghost and clamped to that range. THE drawing SHALL use the same function and the same font size.
5. A ghost box in a narrow field SHALL stay inside the field: no box wider than `2 x (padding - glow)`, and the base box SHALL NOT exceed `max(32, padding - 18)`, so a box still grows with urgency.
6. THE ghost list items SHALL expose the caption for tests: `data-caption-font` (px), `data-caption-range` ("left,right" of the caption lane in field px) and `data-caption-boxes` (a JSON array with one `[left, right]` pair in field px for each caption line, as drawn).
7. PROPERTY: FOR every field width from 280 to 600 and every event, every caption line of the layout, measured at the chosen font size, SHALL be no wider than the caption lane, and its centred box SHALL lie inside the lane.
8. E2E at 390 x 844 after the demo: every caption line box of the left, centre and right ghosts lies inside its lane (between the dividers or the field edge), with a screenshot `e2e/screenshots/polish-390-captions.png`.

### Requirement 10: The edge flash covers no control on the phone page

**User story:** As a user of the phone page, I do not want the flash bar to cover the theme toggle or the brand.

This requirement amends `phone-band` Requirement 10 (the edge flash) and 18. This is juror finding 9.

#### Acceptance criteria

1. THE top bar of the phone page (`.bb-phone-topbar`) SHALL have the same inline padding as the shell: `--bb-space-4` plus `--bb-space-3`, 28 px, clear of the 16 px flash bar on both sides. THE footer keeps it through the shell rule.
2. AT widths 320, 375, 390 and 412 px, NO control or text of the page (the brand, the theme buttons, the status, the card, the pills, the footer) SHALL sit under the left or the right flash bar: the left edge of every such box SHALL be at least the bar's right edge, and its right edge at most the bar's left edge. THE test SHALL read bounding boxes for both sides, with the flash shown for the side.
3. THE top bar SHALL not overflow the viewport at 320 px.

### Requirement 11: Tests for Requirements 7 to 10

**User story:** As a maintainer, I want tests that fail when one of the four fixes breaks.

#### Acceptance criteria

1. UNIT tests SHALL be written before the code: `tests/station/side-note.test.ts` (Requirement 7), `tests/station/station-polish-sources.test.ts` (Requirements 7 to 8: the wiring in the sources, the hidden rule), `tests/ghosts/caption-lane.test.ts` (Requirement 9, with a property test), the changed expectations of `tests/ghosts/layout.test.ts`, `tests/ghosts/properties.test.ts` and `tests/ghosts/draw.test.ts`, and `tests/station/phone-styles.test.ts` (Requirement 10).
2. PLAYWRIGHT: `e2e/station-polish.spec.ts` SHALL cover Requirements 7 to 9 and `e2e/phone-layout.spec.ts` Requirement 10. THE e2e expectations the change breaks SHALL be updated. The reviewer runs them.
3. THE feature SHALL add no dependency and no network request, and change nothing in `src/haptics/`, `src/audio/`, `src/classify/`, `src/bearing/` and `src/events/`.
4. `bun run typecheck`, `bun run test` and `bun run hooks:spec-tests` SHALL pass.

## Out of scope

- A "—" for a muted run: `latency` Requirement 6.6 stays.
- Any change to the pair dialog, the relay, the phone page or the vibration.
- A change to what the motors do, or to the Pattern card.
