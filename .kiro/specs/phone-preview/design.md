# Design: Phone preview

## Overview

A large preview of the phone page sits inside the ghost field card from 720 px. It is fed by the same command the simulator output plays, shown through one pure view model, and drawn by a small DOM view. It replaces the round 5 mini phone mirror.

## Decisions

- **Files.** `src/station/phone-preview.ts` is pure (view model, constants). `src/station/phone-preview-view.ts` is the DOM (`mountPhonePreview`), like `diary.ts` and `diary-view.ts`. `src/station/phone-preview.css` holds its styles and the card's grid, so `station.css` (whose last block is read by `diary-styles.test.ts`) is not touched. `station.ts` imports the CSS next to `magic.css`.
- **Feed.** The wrapped `simulatorOut.play` calls `preview.show(command, paired)`, where it called `mirror.show`. The simulator is in every output list, so every alert that buzzes reaches the preview, and the phone band output gets the same command. Paired is `phoneBand.output.available()` at play time; the title also follows the pairing before any alert through a new optional `PhoneCardDeps.onPaired`, called from the card's `render`.
- **Ticks.** `phoneVibration(side, rhythm)` is an alternating list, pulse first. The pulses are the even places above 0. `leftPct` and `widthPct` are the start and length over the sum of the whole list, rounded to 2 decimals.
- **View.** The words come from `phoneView` (`classWord`, `sideWord`, `urgencyWord`, `arrow`, `edge`, `urgent`), so the preview and the phone page cannot drift apart. `classLabel` and `URGENCY_BY_CLASS` build the alert message it needs, as the mirror did.
- **Layout.** From 720 px the card (`.bb-station-ghosts`) becomes a grid of two columns: `minmax(0, 1fr)` and `calc(var(--bb-space-8) * 3.75)` (240 px). The head spans both, the field takes the first column, the preview the second. The preview stretches to the field's height, so it is a tall phone shape. At 1440 px the card is about 792 px wide, so the canvas gets about 792 - 32 - 16 - 240 = 504 px. Below 720 px it is `display: none`.
- **Motion.** The playhead is a CSS animation (`bb-preview-playhead`) that runs once over `--bb-preview-ms` (set inline on the playhead, from the view) with `linear` timing and `forwards` fill. A new element is made for each alert, so it restarts. Under reduced motion there is no animation and the playhead is hidden: the words "Buzzing" and the ticks carry the state. The shake and the urgent flash reuse `--bb-motion-mirror-shake` (340 ms) and `--bb-motion-mirror-flash` (700 ms), both at least 333 ms, so under 3 a second. The edge flash is a state set for 800 ms by a timer; its fade (`--bb-motion-slow`) is only in the no-preference block.
- **Urgent screen.** `[data-urgent]` on the root sets the root's background to `--bb-urgent-screen`, and the text, arrow, ticks and ghost to `--bb-on-urgent`, as the phone page does for `html:root[data-urgent]`, but scoped to the preview.
- **Removal.** The station stops importing `phone-mirror.ts` and `magic.css` loses the `.bb-mirror` rules and keyframes. The file itself cannot be deleted by the builder agent, so it is cut down to an empty module with a note and the reviewer deletes it.

## The view model

```ts
interface PreviewTick { startMs: number; ms: number; leftPct: number; widthPct: number }
interface PreviewView {
  title: string;
  cls: HapticClass | null;
  word: string;            // "Baby", or "Waiting for a sound"
  detail: string;          // "Centre · Urgent", or ""
  arrow: 'left' | 'right' | 'centre' | 'unknown' | 'none';
  edge: 'left' | 'right' | 'both' | 'none';
  urgent: boolean;
  urgency: Urgency | null;
  ticks: PreviewTick[];
  totalMs: number;
}
previewView(command: Pick<HapticCommand, 'class' | 'side' | 'vibrate'>, paired: boolean): PreviewView
idleView(paired: boolean): PreviewView
```

## The DOM

```
.bb-preview[aria-hidden=true][data-state=idle|buzzing|done][data-edge][data-urgent][data-class][data-ticks]
  .bb-preview__edge--left, .bb-preview__edge--right
  .bb-preview__title
  .bb-preview__visual  (grid: arrow row, then [left arrow] ghost [right arrow])
    svg.bb-preview__arrow[data-arrow], .bb-ghost-glyph
  .bb-preview__word, .bb-preview__detail
  .bb-preview__track > .bb-preview__tick * n, .bb-preview__playhead
  .bb-preview__buzzing  ("Buzzing", visibility hidden unless buzzing)
```

`mountPhonePreview(host)` returns `{ show(command, paired), setPaired(paired) }`. `show` renders the view, sets `data-state="buzzing"` for the pattern's total time (at least 600 ms) and `data-edge` for 800 ms.

## Tests

- `tests/station/phone-preview.test.ts`: the view model (ticks, urgent, edge, titles, idle), with fast-check properties for the ticks.
- `tests/station/phone-preview-styles.test.ts`: the grid and the 240 px column from 720 px, hidden below, tokens only, keyframes only without reduced motion, loops at least 333 ms, `station.ts` wiring, `onPaired`.
- `tests/station/phone-mirror.test.ts` (replaced): the station no longer mounts the mirror, `magic.css` has no `.bb-mirror`.
- `tests/ui/magic-styles.test.ts`: the mirror's keyframes are no longer expected.
- `e2e/phone-preview.spec.ts` (run by the reviewer).
