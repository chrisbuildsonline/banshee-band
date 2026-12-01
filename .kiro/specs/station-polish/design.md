# Design: Station polish

## Preview dialog (Requirement 1)

`src/station/phone-card.ts` replaces the `<details class="bb-station-phone__preview">` with a button and a second `<dialog>` built the way the pair dialog is: `el('dialog', 'bb-station-phone__dialog bb-station-phone__preview-dialog')`, `aria-labelledby` its title, children in order: frame box, caption, Close pill. The title is the visible "Phone band preview" heading kept small so the frame fits at 390 x 844.

- Exported constants: `PREVIEW_BUTTON_TEXT` ("No phone? Preview the phone band"), `PREVIEW_TITLE` ("Phone band preview"), `PREVIEW_SRC` ("phone.html?preview=1"), `PREVIEW_CAPTION` ("These alerts are examples, not sounds heard here.").
- The button calls `dialog.showModal()` and makes the iframe first (`frame.title`, `frame.src`), so the iframe exists only while open. The dialog's `close` event (Escape, Close, anything) empties the frame box and calls `button.focus()`.
- CSS (`phone-card.css`): the dialog reuses the pair dialog rule (`width`, `padding`, `surface`, shadow, `[open] { display: grid; justify-items: center }`). The iframe is `width: min(100%, 5.75 x space-8)` and `height: min(10 x space-8, 100dvh - 4.5 x space-8)`: at 844 px that is 556 px, and the dialog (padding 2 x 24, title, caption, Close pill, gaps) stays under `100dvh - space-5`. Tokens only.
- The old `.bb-station-phone__preview summary` rule goes. The button sits outside the `__actions` row, so the desktop grid rule `:has(> .bb-pill ~ .bb-pill)` is unchanged; it spans the row through the existing `> :not(.bb-heading):not(.__actions)` rule.

## Offline line (Requirement 2)

`station.css`: `.bb-station-title__offline` gets `visibility: hidden`; `html[data-offline-ready] .bb-station-title__offline { visibility: visible }`. The `display: none` rule goes. Nothing animates it. On the phone the whole title section is already visually hidden, so only the desktop layout changes.

## Empty pipeline (Requirement 3)

`format.ts` gains:

```ts
export const LATENCY_NOTES = { none, clip, live, nothing }          // src/station/latency-notes.ts, re-exported; same texts as before
export function stageTimeText(ms: number | null): string            // '' or formatMs(ms)
export function latencyFigure(ms, source): { kind: 'empty' | 'measured' | 'unmeasured'; number: string; unit: string; note: string }
```

- `empty` (source `null`): number "Run a sound to measure it.", unit "", note "".
- `measured`: number `latencyNumber(ms)`, unit "ms", note by source.
- `unmeasured` (a source but no valid number): number "—", unit "ms", note `nothing`.

`mountLatency` in `pipeline-view.ts` writes the three strings, the space text node (empty when there is no unit, so the figure's text has no trailing space), `data-empty` on the wrapper and the class `bb-latency__number--empty` (muted caption type). `fill()` writes `stageTimeText(ms)` into the time paragraph. The stage "No ... yet" lines stay.

## Motor cards (Requirement 4)

`src/band/motor-view.ts` (pure, imports `percentOf` and the `Segment` type):

```ts
export const PEAK_CAPTION = 'Peak of the last pattern';
export type MotorPhase = 'idle' | 'playing' | 'ended';
export function peakPercent(segments: readonly Segment[], motor: 'left' | 'right'): number
export function motorView(phase: MotorPhase, live: number, peak: number): { state: 'off' | 'live' | 'peak'; number: string; showUnit: boolean; caption: string; bar: number; level: number; peak: number }
```

`idle`, and `ended` with a peak of 0, give `off` ("Off", no unit, bar 0). `playing` gives `live`. `ended` with a peak above 0 gives `peak` (number and bar at the peak, `level` 0, the caption).

`createSegmentPlayer(onLevels, scheduler, onEnd?)` calls `onEnd` after the last 0/0 (timer, `stop()` of a playing command, empty command). `play()` of a new command cancels the old one without `onEnd`.

The simulator holds `phase`, `peaks` and the live levels. `play(command)` sets `phase = 'playing'`, computes the peaks, then starts the player. `show(levels)` stores the live levels and renders. `onEnd` sets `phase = 'ended'` and renders. `render(motor)` is the one writer of the number, unit (`hidden` when none), caption, `data-state`, `data-level`, `data-peak` and the bar width. The caption element always exists and reserves one caption line (`min-height`), so the card height does not change. `data-level` stays the live level, so `e2e/band.spec.ts` and the station recorder see the same values as before.

Changed e2e expectations: the band page's first number is "Off"; after the end the bar width is the peak and not "0%".

## Empty alerts card (Requirement 5)

`list.ts` adds a hint `<p class="bb-station-alerts__hint">` and sets `data-empty` on the card while there is no row. `add()` removes `data-empty` and hides the hint; `clear()` restores both. `station.css`:

```css
.bb-station-alerts[data-empty] { align-self: start; }
.bb-station-alerts[data-empty] > :is(.bb-station-alerts__eyebrow, .bb-station-alert, .bb-station-alerts__head, .bb-station-alerts__empty, .bb-station-rows) { /* the clip technique */ }
.bb-station-alerts__hint[hidden] { display: none; }
```

The live region and the list stay in the accessibility tree. The hint text is `EMPTY_ALERT_HINT` from `format.ts`.

## Test plan

| Requirement | Unit | E2E |
|---|---|---|
| 1 | `tests/station/phone-card.test.ts`, `tests/station/station-polish-styles.test.ts` | `e2e/pair-overlay.spec.ts` |
| 2 | `tests/station/station-polish-styles.test.ts` | `e2e/station-polish.spec.ts` |
| 3 | `tests/station/format.test.ts` | `e2e/station-polish.spec.ts`, `e2e/latency.spec.ts`, `e2e/station.spec.ts` |
| 4 | `tests/band/motor-view.test.ts`, `tests/band/segment-player-end.test.ts` | `e2e/station-polish.spec.ts`, `e2e/band.spec.ts` |
| 5 | `tests/station/format.test.ts`, `tests/station/station-polish-styles.test.ts` | `e2e/station-polish.spec.ts`, `e2e/station.spec.ts` |
