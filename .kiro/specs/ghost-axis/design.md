# Design: Ghost axis

Requirement numbers refer to `requirements.md`.

## Decisions

1. **Lanes, not a rescaled map.** The old map was one linear scale from -90 to +90 degrees across the field. A ghost at -30 degrees sat 70 px left of the centre of a 600 px field, which is inside the middle third, so it read as "ahead". The new map makes the side decide the lane (the same `sideOf` the band uses) and the bearing decide the place inside the lane. The side and the picture can no longer disagree.
2. **The lane edges are the centre zone.** `sideOf` calls a bearing within +-15 degrees "centre". The centre lane is therefore `cx +- third`, and 15 degrees is where a ghost crosses a divider. The map is continuous there: at 15 degrees the centre formula and the right formula both give `cx + third`.
3. **`CENTRE_ZONE_DEG` is a local copy.** `src/ghosts` may import only `sideOf` and `Side` from `src/haptics` (ghost-renderer Requirement 1.1). A constant `CENTRE_ZONE_DEG = 15` in `constants.ts` carries the number, and a unit test compares it with `CENTRE_DEG` of `src/haptics/constants`. A change on one side fails the test.
4. **Axis in the canvas, not CSS.** The old rings were a CSS background of the station's canvas, so the styleguide and the station differed. The axis, the words and the dividers are drawn by `drawField`, so both pages and the Day and Night themes share one code path, and the colours come from the same `DrawState` colours as everything else.
5. **The ring clamp is a pure helper in `ripple.ts`.** `ripple.ts` is already on the pure list. The function takes plain numbers, so a property test can prove "inside the canvas" without a canvas.
6. **Short names come from `CLASS_NAMES`.** The layout builds `labelText` from the class, so `event.label` no longer reaches the canvas or the list. It stays in the pipeline card, which reads the event itself.

## Files

| File | Change |
|---|---|
| `src/ghosts/constants.ts` | add `CENTRE_ZONE_DEG` (15), `AXIS_Y_FROM_BOTTOM_PX` (28), `AXIS_WORD_GAP_PX` (6), `DIVIDER_ALPHA` (0.4), `DIVIDER_DASH` (`[4, 6]`) |
| `src/ghosts/layout.ts` | `laneEdges(width)`, `laneX(side, bearingDeg, width)` (pure, exported), the lane map in `layoutGhost`, the final clamp of `x`, `labelText` from `CLASS_NAMES` |
| `src/ghosts/ripple.ts` | `clampRingRadius(radius, x, y, size, lineWidth)` |
| `src/ghosts/draw.ts` | `furniture` draws the axis, the three words and the dividers (no L and R, no listener mark, no arc); the ring loop and the halo use `clampRingRadius` |
| `src/ghosts/types.ts`, `src/ghosts/index.ts` | doc comments and exports (`laneEdges`, `clampRingRadius`) |
| `src/station/station.css` | remove the `background-image` of `.bb-station-ghosts .bb-ghost-field__canvas` (both the base rule and the comment) |
| `design/DESIGN.md` | Field and Uncertain paragraphs |
| `tests/ghosts/*.test.ts`, `e2e/ghosts.spec.ts`, `e2e/station.spec.ts` | see tasks |

No new file under `src/`. `.kiro/steering/structure.md` already lists these files, so it does not change.

## The lane map

```
half  = width / 2 - FIELD_PADDING_X
third = half / 3
cx    = width / 2
b     = clamp(bearingDeg, -90, 90)
Z     = CENTRE_ZONE_DEG (15)

unknown : x = cx
centre  : x = cx + clamp(b / Z, -1, 1) * third
left    : x = cx - third - clamp((-b - Z) / (90 - Z), 0, 1) * (half - third)
right   : x = cx + third + clamp((b - Z) / (90 - Z), 0, 1) * (half - third)
x       = clamp(x, FIELD_PADDING_X, width - FIELD_PADDING_X)
```

Width 600: `half` 210, `third` 70.

| Bearing | Side | x |
|---|---|---|
| -90 | left | 90 |
| -45 | left | 174 |
| -30 | left | 202 |
| -15.5 | left | about 229 |
| -15 | centre | 230 |
| 0 | centre | 300 |
| 15 | centre | 370 |
| 45 | right | 426 |
| 90 | right | 510 |

A 200 px wide field has `half` 10, so all three lanes are 20 px wide in all and the old test values (`x` 90 and 110 at -90 and +90) hold.

## Drawing the furniture

Inside `furniture(ctx, state)`, with `W`, `H` and `{ left, right } = laneEdges(W)`:

1. Axis: `axisY = H - AXIS_Y_FROM_BOTTOM_PX` (`H - 28`). A 2 px round-capped line from `ARC_INSET_PX` to `W - ARC_INSET_PX` in `colours.border`, solid.
2. Dividers: two lines at `left` and `right`, from `FIELD_TOP_PX` to `axisY`, 1 px, `setLineDash(DIVIDER_DASH)`, `globalAlpha = DIVIDER_ALPHA`, `colours.border`. The dash and the alpha are reset afterwards.
3. Words: `ctx.font = labelFont(colours.font)`, `fillStyle = colours.muted`, `textBaseline = 'top'` at `y = axisY + AXIS_WORD_GAP_PX` (`H - 22`, the text ends near `H - 9`, inside the 40 px margin). "Left" is `textAlign = 'left'` at `ARC_INSET_PX`, "Right" is `textAlign = 'right'` at `W - ARC_INSET_PX`, "Centre" is `textAlign = 'center'` at `W / 2`. That keeps every word inside the canvas at any width of 200 or more.

The label blocks of the ghosts end at `H - 40` at the lowest, so no caption touches the axis (`axisY` is 12 px below that).

The empty-field overlay of the station (`.bb-station-ghosts__idle`) already leaves the bottom `space-8 + space-4` of the canvas free, so it does not cover the axis.

## The ring clamp

```
clampRingRadius(radius, x, y, size, lineWidth) =
  all inputs finite ? min(radius, max(0, min(x, W - x, y, H - y) - lineWidth)) : 0
```

`draw.ts` uses it at two places:

- the rings: `r = clampRingRadius(ring.scale * boxPx / 2, l.x, l.y, size, ringLineWidth)`; skip the ring when `r <= 0`. The line width is 3 for an urgent ghost and 2 otherwise, as now. The alpha is untouched, so a clamped ring keeps fading;
- the halo: `r = clampRingRadius(boxPx * (0.85 + 0.15 * beat), l.x, l.y + dy, size, 0)`, inner radius `min(boxPx * 0.2, r)`. Skip when `r <= 0`.

At the top row of a four-row field `y` is about 8 + 17 + 21 = 46 px for an urgent ghost, so the clamp matters: a ring of radius 1.2 * 42 = 50 would cross the top edge. In the first row of a one-ghost 480 px field `y` is 206 and nothing changes.

The ghost body and its shadow glow are not rings and are not clamped: the layout already keeps the body inside the top margin (ghost-renderer Requirement 5.3).

## The caption

`layoutGhost` builds `labelText` as `${CLASS_NAMES[event.class]} · ${sideText} · ${urgencyWord}${repeats}`. The rest (wrapping, rows, the chip behind the label) is untouched. The longest caption is now "Vehicle · Side unknown · Urgent · x12", so wrapping happens only in very narrow fields. The wrap code stays and keeps its tests.

## Testing strategy

- `tests/ghosts/layout.test.ts`: literal lane values, the -30 degree alarm at 390 and 1440 px, `laneEdges`, `CENTRE_ZONE_DEG` against `CENTRE_DEG`, captions with class names, labels that differ do not change the layout.
- `tests/ghosts/properties.test.ts`: the lane rule and the padding for every event, confidence, width and height; monotonic `x` in the bearing per side.
- `tests/ghosts/ripple.test.ts`: `clampRingRadius` literals and a property.
- `tests/ghosts/draw.test.ts` (new): a recording context. `drawField` runs under Node with a stub `Path2D`. Recorded calls give the words, their fill colour and font, the axis and divider strokes, and every ring and halo arc.
- `tests/station/ghost-axis-styles.test.ts` (new): no `repeating-radial-gradient` in the ghost field canvas rule of `station.css`.
- Playwright (reviewer runs it): `e2e/ghosts.spec.ts` and `e2e/station.spec.ts` change captions to the short names; the `-60` degree knock and the left third keep passing; a new check that a left ghost is left of the left divider.

## Risks

- The lanes use the full width, so two ghosts from the same side in different rows now stack in the same third. That is the point: the side reads. Two sounds with the same side differ only by row and by their bearing inside the lane.
- A field narrower than 200 px is outside the promise (ghost-renderer Requirement 3.5). The final clamp is applied only for `width >= 2 * FIELD_PADDING_X`; below that `x` is `cx`, so `min > max` cannot occur.
