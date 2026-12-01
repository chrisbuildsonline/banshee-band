# Requirements: Ghost axis (left and right that read)

## Introduction

A juror opened the station after the demo and Try a sound on a 1440 x 900 desktop and found three faults in the ghost field:

1. **Left and right do not read.** The canvas sits on concentric "sonar" rings around a listener mark at the bottom centre, so the field reads as a radar seen from above, where the top centre means "straight ahead". But a ghost's row is only its age (newest at the top) and its x is the bearing scaled from the centre. A smoke alarm played from the left (bearing about -30 degrees) lands 90 px left of the centre at the top, which reads as "ahead", not "left". A knock from the left in the second row reads the same way.
2. **Clipped rings.** The ripple rings and the breathing halo of an urgent ghost in the top row are cut off by the top edge of the canvas.
3. **Two names for one sound.** The captions on the canvas say YAMNet's raw display names ("Smoke detector, smoke alarm · Left · Urgent", "Crying, sobbing · Centre · Urgent") while the list under the field, the buttons and the wrist caption say "Alarm" and "Baby".

This feature fixes the three. The field becomes a flat left-right axis with three lanes and no radar; every ring stays inside the canvas; the canvas caption uses the short class names. The mapping stays: shape = class, position = bearing, glow = urgency. The field is still an aid and not a safety device.

Amended in the same change (each amended text is marked in the requirement that changes it): `ghost-renderer` Requirements 3.3, 3.4, 3.5, 3.7, 4.4, 5.2 (the listener-mark zone), 6.3, 7.15, 9.2, 9.3, 10.11 and 14.3; `ghost-first` Requirements 9.1 (ripple radius) and 9.12 (read from tokens). The station's sonar backdrop (a comment and a rule in `src/station/station.css`) goes.

Terms:

- **Field**, **Row**, **Block**, **Layout**, **Side**: as in `ghost-renderer`.
- **half**: `width / 2 - FIELD_PADDING_X`, the inner half-width of the field.
- **cx**: `width / 2`, the middle of the field.
- **Third**: `half / 3`.
- **Lane**: one of three vertical strips of the inner field. The left lane is `[cx - half, cx - third]`, the centre lane `[cx - third, cx + third]`, the right lane `[cx + third, cx + half]`.
- **Axis**: the straight horizontal line with the words "Left", "Centre" and "Right" under it (Requirement 1).
- **Dividers**: the two faint vertical dashed lines at `cx - third` and `cx + third`.
- **Ring**: a ripple ring (`ghost-first` Requirement 9.1) or the breathing halo of an urgent ghost (`ghost-renderer` Requirement 10.11).
- **Caption**: the label drawn under a ghost, `labelText` of the layout.

## Requirements

### Requirement 1: A straight axis instead of sonar rings

**User story:** As a user, I want the field to read left to right like a line I can place a sound on, so that "left" looks like left and not like "ahead".

#### Acceptance criteria

1. THE station's ghost field canvas SHALL have no `repeating-radial-gradient` and no other backdrop image. THE rule `.bb-station-ghosts .bb-ghost-field__canvas` in `src/station/station.css` SHALL lose its `background-image`, and the comment above it SHALL no longer describe sonar rings. The field's own canvas drawing (not CSS) carries the axis. This amends `ghost-renderer` Requirement 9.3 and removes the "on field ring" use of the accent tint behind the canvas.
2. THE field SHALL NOT draw the listener mark (the filled circle at the bottom centre) or the semicircle bearing arc above it. This amends `ghost-renderer` Requirement 9.3.
3. THE field SHALL draw a straight horizontal axis line near the bottom of the field, inside the bottom margin `FIELD_BOTTOM_PX`, from `ARC_INSET_PX` to `width - ARC_INSET_PX`, 2 px wide, in the border colour, with the line cap round.
4. THE field SHALL draw the words "Left", "Centre" and "Right" under the axis: "Left" under its left end, "Right" under its right end and "Centre" under its middle. The words SHALL be drawn in the muted text colour in the label font (`labelFont`: weight 500, 13 px, the token font family). The words replace the single letters "L" and "R" of `ghost-renderer` Requirement 9.2: the field SHALL NOT draw the text "L" or "R" any more. The words SHALL lie fully inside the canvas.
5. THE field SHALL draw two faint vertical dividers at `cx - third` and `cx + third`, from the top margin `FIELD_TOP_PX` down to the axis, dashed, 1 px wide, in the border colour at an alpha of at most 0.5. They split the field into the three lanes of Requirement 2. The ghosts and their captions SHALL be drawn over the dividers.
6. THE axis, the words and the dividers SHALL take every colour and the font from the `DrawState` colours (`muted`, `border`, `font`), which `field.ts` reads from tokens. No new token and no hard-coded colour SHALL be added. The muted text keeps its pair of 4.5:1 and the border its pair of 3:1 on `--bb-color-surface` (`ghost-renderer` Requirement 11.4).
7. THE drawing SHALL be the same with and without motion, and SHALL need no animation frame. THE axis, the words and the dividers SHALL be drawn before the ghosts and after the atmosphere.
8. THE layout margin constants SHALL NOT change: the bottom margin of 40 px holds the axis and its words, and the label blocks of the ghosts still end above it (`ghost-renderer` Requirement 5.3).
9. THE styleguide's ghost field (`ghost-renderer` Requirement 12) SHALL use the same code. It has no sonar backdrop and SHALL show the axis, the words and the dividers through `drawField`.

### Requirement 2: Lanes: x follows the side first, then the bearing

**User story:** As a user, I want a sound from the left to sit in the left third of the field and a sound from the right in the right third, so that I can tell the side at a glance without reading.

#### Acceptance criteria

1. LET `half`, `cx` and `third` be as in the Terms. FOR a ghost whose side from `sideOf` is `'left'`, THE layout SHALL give `x <= cx - third`. FOR `'right'`, `x >= cx + third`. FOR `'centre'`, `|x - cx| <= third`. FOR `'unknown'`, `x = cx`. This amends `ghost-renderer` Requirements 3.3 and 3.7 (the straight linear map across the whole field).
2. INSIDE its lane, `x` SHALL still follow the bearing, further out for a larger angle: `x` SHALL be monotonic non-decreasing in the bearing over all certain ghosts, and continuous at the lane edges. The mapping SHALL be:
   - centre: `x = cx + clamp(bearing / CENTRE_ZONE_DEG, -1, 1) * third`;
   - left: `x = cx - third - clamp((-bearing - CENTRE_ZONE_DEG) / (BEARING_RANGE_DEG - CENTRE_ZONE_DEG), 0, 1) * (half - third)`;
   - right: `x = cx + third + clamp((bearing - CENTRE_ZONE_DEG) / (BEARING_RANGE_DEG - CENTRE_ZONE_DEG), 0, 1) * (half - third)`.
   `CENTRE_ZONE_DEG` is 15, a constant of `src/ghosts/constants.ts` equal to the centre zone of `sideOf` (`CENTRE_DEG` of `src/haptics`, which `src/ghosts` may not import: a test SHALL check that the two are equal). `BEARING_RANGE_DEG` stays 90.
3. A bearing beyond -90 or +90 degrees SHALL clamp to the outer edge of its lane, as before (`ghost-renderer` Requirement 3.4, amended: the edge is `cx -/+ half`, that is `FIELD_PADDING_X` and `width - FIELD_PADDING_X`).
4. A ghost SHALL NEVER leave `[FIELD_PADDING_X, width - FIELD_PADDING_X]`, for every finite bearing and every field width of `FIELD_MIN_WIDTH_PX` (200) or more. This keeps `ghost-renderer` Requirement 3.5. THE layout SHALL clamp the final `x` to this range, so rounding cannot push a ghost out.
5. A smoke alarm at a bearing of -30 degrees with a confident bearing SHALL land in the left lane, on a 1440 px wide field and on a 390 px wide field (a test SHALL check both, with the exact value for width 600: `x = 230 - (15 / 75) * 140 = 202`).
6. THE row of a ghost (newest at the top, `y`) SHALL NOT change, and `x` SHALL NOT depend on the row (`ghost-renderer` Requirement 5.5 still holds).
7. THE module SHALL export `laneEdges(width)` from `src/ghosts/layout.ts`: `{ left: cx - third, right: cx + third }`, the same two numbers the dividers use, so the drawing and the layout share one definition. It SHALL be pure.
8. THE text of `sideText` ("Left", "Centre", "Right", "Side unknown") and the list item text and `data-side` SHALL NOT change. `data-x` SHALL still be `x / width`; for a left ghost it is therefore below 0.5 as before.

### Requirement 3: Rings stay inside the canvas

**User story:** As a user, I want an urgent sound at the top of the field to show its whole halo, so that nothing looks cut off.

#### Acceptance criteria

1. THE module SHALL export a pure function `clampRingRadius(radius, x, y, size, lineWidth)` from `src/ghosts/ripple.ts`. It SHALL clamp the radius to the distance from the ghost's centre `(x, y)` to the nearest canvas edge less `lineWidth`: it returns `min(radius, max(0, min(x, size.width - x, y, size.height - y) - lineWidth))`. A radius that already fits is returned unchanged. A non-finite input SHALL give 0. The function SHALL use no `document`, `window`, `console`, `Math.random` or `Date`, and SHALL be on the pure list of `tests/ghosts/boundaries.test.ts` as `ripple.ts` already is.
2. EVERY ripple ring drawn by `draw.ts` SHALL use `clampRingRadius` with the ghost's centre (including the drift offset), the canvas size and the ring's line width (2 px, 3 px for an urgent ghost). A ring that would pass the edge stops growing at it and keeps fading: its alpha SHALL NOT change. This amends `ghost-first` Requirement 9.1 (the ring radius).
3. THE breathing halo of an urgent ghost SHALL use `clampRingRadius` with a line width of 0 for its outer radius, and its inner radius SHALL be the smaller of `boxPx * 0.2` and the outer radius. A halo whose clamped radius is 0 SHALL NOT be drawn. This amends `ghost-renderer` Requirement 10.11.
4. FOR every ghost, every ring and halo of a frame SHALL lie inside `[0, width] x [0, height]`: for each drawn ring or halo arc of centre `(x, y)` and radius `r`, `x - r >= 0`, `x + r <= width`, `y - r >= 0` and `y + r <= height`. A test SHALL record the canvas calls of a four-row field with urgent ghosts in the top row and check this.
5. THE clamp SHALL NOT change the ring count, timing, alpha or order (`ringsFor` is unchanged), and under reduced motion no ring is drawn, as before. The halo stays still under reduced motion.

### Requirement 4: The caption uses the short class name

**User story:** As a user, I want the same word for a sound everywhere on the screen, so that "Alarm" on the list is "Alarm" on the ghost.

#### Acceptance criteria

1. THE `labelText` of a layout SHALL be `<Class name> · <side text> · <urgency word>` with the class name from `CLASS_NAMES` (Knock, Doorbell, Alarm, Baby, Vehicle, Voice, Other), a middle dot (U+00B7) between spaces, and with " · x<n>" at its end for a count `n` of 2 or more (`ghost-renderer` Requirement 7.15 stays). It SHALL NOT use the event's `label`. This amends `ghost-renderer` Requirements 4.4 and 6.3 and the examples in them: "Baby crying · Side unknown · Urgent" becomes "Baby · Side unknown · Urgent".
2. THE YAMNet label (`event.label`) SHALL stay in the pipeline card only. NO canvas text, list item or `aria-label` of the ghost field SHALL contain it. `canvasSummary`, `listItemText` and the list keep their short names and SHALL NOT change.
3. THE caption SHALL still wrap by `wrapCaption` when it is wider than the field less 16 px, and SHALL NEVER end in an ellipsis (`ghost-renderer` Requirement 9.4).
4. THE layout SHALL still not depend on `event.confidence`, `event.loudnessDb`, `event.id` or `event.t`. It SHALL now also not depend on `event.label` (two events that differ only in the label give equal layouts).

### Requirement 5: Wording, docs and nothing else

**User story:** As the designer, I want the design document to describe what ships.

#### Acceptance criteria

1. THE Ghosts section of `design/DESIGN.md` SHALL be updated in the same change: the **Field** paragraph (the axis with "Left", "Centre" and "Right", the two dashed dividers and the three lanes, no L and R letters, no listener mark and no bearing arc, the bearing convention inside a lane, the short class name in the caption, rings that stay inside the canvas) and the **Uncertain** paragraph (the arc now runs "from the left end to the right end"). If a test of `tests/ui/` breaks on the new text, it is fixed in the same change.
2. THE feature SHALL add no token, no dependency and no file under `src/` other than changes to existing files. It SHALL NOT change `src/events`, `src/haptics`, `src/audio`, `src/classify`, `src/bearing` or `src/band`. The contrast table of `design/DESIGN.md` keeps its rows (the accent-tint pairs are still valid pairs, now used only where the tint is a surface elsewhere).
3. NO copy SHALL say that the field keeps the user safe.

### Requirement 6: Tests

**User story:** As a developer, I want tests that fail when a left sound reads as ahead, when a ring leaves the canvas or when a raw label comes back.

#### Acceptance criteria

1. UNIT and property tests live in `tests/ghosts/`, use Vitest and `fast-check` (fixed seed, at least 100 runs each) and need no browser. They SHALL be written before the code and be seen to fail for the right reason.
2. A LAYOUT unit test SHALL cover: the literal `x` values for a width of 600 (`half` 210, `third` 70) at -90, -45, -30, -15.5, -15, 0, 15, 45 and 90 degrees; a left alert at -30 degrees in the left lane at widths 390 and 1440; the centre zone; the clamp beyond 90 degrees; an uncertain ghost at `cx`; `laneEdges`; `CENTRE_ZONE_DEG` equal to the haptics `CENTRE_DEG`; the caption with the class name for all seven classes and a different event label; the caption with a count.
3. A PROPERTY test SHALL show, for every valid event, every bearing confidence and every field width of 200 or more and height of 360 or more: the lane rule of Requirement 2.1 for the side `sideOf` gives; `x` in `[FIELD_PADDING_X, width - FIELD_PADDING_X]`; and, for two certain ghosts of the same side, monotonic `x` in the bearing.
4. A RING test SHALL cover `clampRingRadius` with literals (unchanged when it fits, clamped at each of the four edges, less the line width, never negative, 0 for a non-finite input) and a property that the clamped ring is inside the canvas.
5. A DRAW test (`tests/ghosts/draw.test.ts`, with a recording fake canvas context and a stub `Path2D`) SHALL cover: the words "Left", "Centre" and "Right" are drawn in the muted colour in the label font, and "L" and "R" are not; the axis line and the two dashed dividers at the lane edges are stroked with the border colour; no semicircle arc and no listener-mark circle is drawn; and the ring and halo arcs of urgent ghosts in a four-row field stay inside the canvas.
6. A STYLES test SHALL check that `src/station/station.css` has no `repeating-radial-gradient` rule for the ghost field canvas.
7. `e2e/ghosts.spec.ts` and `e2e/station.spec.ts` SHALL be updated where they assert the old captions or the old x positions (the reviewer runs Playwright).
8. THE existing unit tests that assert the old linear `x` or the YAMNet label in a caption SHALL be changed to the new rule in the same change, and no other check SHALL be removed or weakened.

### Requirement 7: Gates

**User story:** As a maintainer, I want the change to leave the repository green.

#### Acceptance criteria

1. WHEN the feature is done, `bun run typecheck`, `bun run test` and `bun run hooks:spec-tests` SHALL pass. The reviewer runs `bun run e2e` and `bun run build`.
2. THE feature SHALL add no run-time or dev dependency.
