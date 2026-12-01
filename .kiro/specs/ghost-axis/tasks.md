# Tasks: Ghost axis

Write the test first, see it fail for the right reason (a missing export, a wrong value, a missing word on the canvas), then implement. Run `bun run typecheck` and `bun run test` at every gate. The reviewer runs `bun run e2e` and `bun run build`. Requirement numbers refer to `requirements.md`. Tests use literal numbers and strings for the values the requirements fix. Before task 1 read `.kiro/specs/ghost-renderer/requirements.md`, `.kiro/specs/ghost-first/requirements.md` (Requirements 9 and 12), `src/ghosts/` (layout, constants, draw, ripple, text, types, field), the `.bb-station-ghosts .bb-ghost-field__canvas` rule in `src/station/station.css`, `tests/ghosts/` and `design/DESIGN.md` (Ghosts).

- [x] 1. The failing tests first
  - [x] 1.1 Update `tests/ghosts/layout.test.ts` to the new rule and add the new cases: literal `x` for width 600 at -90, -45, -30, -15.5, -15, 0, 15, 45 and 90 degrees (90, 174, 202, about 229.07, 230, 300, 370, 426, 510); the clamp beyond 90 degrees; the -10 degree centre ghost at `300 - (10 / 15) * 70`; an alarm at -30 degrees in the left lane at widths 390 and 1440; `laneEdges(600)` is `{ left: 230, right: 370 }`; `CENTRE_ZONE_DEG` equals `CENTRE_DEG` of `src/haptics/constants`; captions use the class name for all seven classes whatever the event label; a count adds " · x3"; two events that differ only in the label give equal layouts. Rows tests name the ghosts by class, and the wrapped-caption tests use a 14 px per character measure and the class names ("Vehicle · Centre · Medium" wraps to "Vehicle · Centre" over "Medium" in a 280 px field).
    - _Requirements: 2.1-2.5, 2.7, 4.1, 4.4, 6.2, 6.8_
  - [x] 1.2 Update `tests/ghosts/properties.test.ts`: the padding property uses `FIELD_PADDING_X` (90); a lane property (left `x <= cx - half / 3`, right `x >= cx + half / 3`, centre `|x - cx| <= half / 3`, unknown `x = cx`, for every valid event, bearing confidence, width 200 to 3000 and height 360 to 2000); `x` stays in `[FIELD_PADDING_X, width - FIELD_PADDING_X]`; `x` is monotonic in the bearing for certain ghosts (including across the lane edges).
    - _Requirements: 2.1, 2.2, 2.4, 6.3_
  - [x] 1.3 Extend `tests/ghosts/ripple.test.ts` with `clampRingRadius`: unchanged when it fits; clamped at the top, bottom, left and right edge; less the line width; never negative; 0 for NaN and Infinity inputs; a property that a ring of the clamped radius with its line width stays inside the canvas; `ringsFor` unchanged.
    - _Requirements: 3.1, 3.5, 6.4_
  - [x] 1.4 Write `tests/ghosts/draw.test.ts` with a recording context (a Proxy that records method calls and property sets, `measureText` returning 7 px a character) and a stub `Path2D`: the empty field draws "Left", "Centre" and "Right" in the muted colour and the label font and never "L" or "R"; the axis line and the two dashed dividers at `laneEdges` are stroked in the border colour; no `arc` of radius 24 or 4 at the bottom centre (no listener mark or semicircle); four urgent ghosts in a 390 x 360 field with the atmosphere on, 300 ms after they landed, have every ring and halo arc inside the canvas.
    - _Requirements: 1.3-1.7, 3.2-3.4, 6.5_
  - [x] 1.5 Write `tests/station/ghost-axis-styles.test.ts`: `src/station/station.css` has no `repeating-radial-gradient` and no `background-image` in the `.bb-station-ghosts .bb-ghost-field__canvas` rules.
    - _Requirements: 1.1, 6.6_
  - [x] 1.6 Update `e2e/ghosts.spec.ts` and `e2e/station.spec.ts` where they assert the old captions or the old positions: the uncertain test expects "Baby · Side unknown · Urgent"; the wrap test uses the short caption and keeps its checks (every line inside the edges, no ellipsis, the joined lines equal the label); the phone caption test expects a first line starting "Vehicle" and a last line ending "Medium"; a new check that a left ghost is left of the left divider (`data-x` below the left lane edge over the width).
    - _Requirements: 2.8, 4.1, 6.7_
  - **Gate:** the changed and new unit tests fail for the right reason before task 2 (the old linear `x`, the YAMNet label in the caption, a missing `laneEdges` and `clampRingRadius`, "L" and "R" drawn, the listener mark drawn, the sonar rule in the CSS).

- [x] 2. The layout: lanes and short captions
  - [x] 2.1 Add `CENTRE_ZONE_DEG`, `AXIS_Y_FROM_BOTTOM_PX`, `AXIS_WORD_GAP_PX`, `DIVIDER_ALPHA` and `DIVIDER_DASH` to `src/ghosts/constants.ts`, each with a doc comment.
    - `tests/ghosts/constants.test.ts`: the new constants and their relations.
    - _Requirements: 1.3, 1.5, 2.2_
  - [x] 2.2 In `src/ghosts/layout.ts` add `laneEdges` and `laneX`, use `laneX` in `layoutGhost`, clamp the final `x` to the padding, and build `labelText` from `CLASS_NAMES`. Export `laneEdges` from `src/ghosts/index.ts`. Make tasks 1.1 and 1.2 pass.
    - `tests/ghosts/layout.test.ts`, `tests/ghosts/properties.test.ts`.
    - _Requirements: 2.1-2.7, 4.1-4.4_
  - **Gate:** `tests/ghosts/layout.test.ts`, `tests/ghosts/properties.test.ts`, `tests/ghosts/repeat.test.ts`, `tests/ghosts/boundaries.test.ts` and `tests/ghosts/text.test.ts` pass; `typecheck` passes.

- [x] 3. The drawing: axis, dividers and clamped rings
  - [x] 3.1 Add `clampRingRadius` to `src/ghosts/ripple.ts` and export it. Make task 1.3 pass.
    - `tests/ghosts/ripple.test.ts`.
    - _Requirements: 3.1_
  - [x] 3.2 In `src/ghosts/draw.ts` replace the L and R letters, the listener mark and the bearing arc with the axis, the three words and the dividers (design: Drawing the furniture); use `clampRingRadius` for every ripple ring and the halo. Make task 1.4 pass.
    - `tests/ghosts/draw.test.ts`.
    - _Requirements: 1.2-1.8, 3.2-3.5_
  - [x] 3.3 In `src/station/station.css` remove the sonar `background-image` of the station canvas and fix its comment. Make task 1.5 pass.
    - `tests/station/ghost-axis-styles.test.ts`.
    - _Requirements: 1.1_
  - **Gate:** `tests/ghosts/*`, `tests/station/*` and `tests/ui/*` pass; `typecheck` passes.

- [x] 4. Docs and the whole suite
  - [x] 4.1 `design/DESIGN.md`: the Field and Uncertain paragraphs of the Ghosts section (axis, words, dividers, lanes, short captions, rings inside the canvas).
    - `tests/ui/design-parse.test.ts` keeps passing.
    - _Requirements: 5.1-5.3_
  - [x] 4.2 Run `bun run typecheck`, `bun run test` and `bun run hooks:spec-tests`. All three must pass.
    - `tests/ghosts/layout.test.ts`, `tests/ghosts/draw.test.ts`.
    - _Requirements: 6.1, 6.8, 7.1, 7.2_
  - **Gate:** all three commands exit 0. The reviewer runs `bun run e2e` and `bun run build`.
