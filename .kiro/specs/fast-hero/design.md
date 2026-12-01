# Design: Fast hero

## Overview

Two changes, one idea: the first screen should be the ghost field, and it should be ready when the visitor presses the button.

```
mount ──► preload createClassifier() ──► promise (one, shared)
              │                              │
   demo button: spinner + "Loading the       ├── demo        (needs the clip list and the classifier)
   listener…" (aria-busy, aria-disabled)     ├── a chip      (awaits the same promise)
              │                              └── Start listening (awaits the same promise)
              ▼ ready
   "Play the demo" + play icon ──► press ──► planDemo(0) at once ──► first ghost < 1000 ms (warm)
```

## Decisions

| Decision | Choice | Why |
|---|---|---|
| When the model loads | At the end of `mountStation`, `void loadClassifier()`, with no idle-callback or delay | The juror's two seconds were all spent after the press. The model is bundled and same-origin, so an early request is free of privacy cost (`privacy.md`). Rendering is not blocked: `mountStation` has finished by then. |
| One promise | The existing `loading` promise in `station.ts`, now started at mount. `loadClassifier()` is the only caller of `createClassifier` | The demo, the chips and Start listening already awaited it, so no path changes. A failed load clears `loading`, so the next press retries (as before). |
| Who owns the loading state | `loadClassifier` calls `empty.setLoading(true)` when it starts a load and `setLoading(false)` when it settles. `setRunning` no longer touches it | The old code derived "loading" from the chip's message text, which would show the loading state on a retry only after a press. Now the state follows the load itself, so a preload shows it from the first paint. |
| The button's view | Pure `demoView({ loading, busy })` in `src/station/demo-view.ts`, rendered by `empty-field.ts` | The words, the spinner, the icon and the ARIA state are testable in the Node unit tests (no DOM there). |
| The ring | A bordered `span.bb-shimmer__spinner`, `--bb-color-accent`, one quarter open, `transform: rotate` keyframes with `--bb-motion-spin` (1000ms, new token, `0s` under reduced motion), keyframes inside `no-preference` | Same pattern as the shimmer and the beam. Under reduced motion the ring is still. |
| `aria-disabled`, not `disabled` | As in `ghost-first` Requirement 4.5 | The focus is kept and screen readers still reach the button and read "Loading the listener…". `aria-busy="true"` only while loading. |
| Wording | One constant, `DEMO_LOADING` = "Loading the listener…" (`LOADING_LISTENER` in `demo-view.ts`), used by the button, the Try a sound message and the Listen message | "Listener" is a word a visitor understands. "Sound model" was jargon. |
| Warm first ghost | No code change to the demo path, only a check. Step 0 of `planDemo` is `start`, `runDemo` awaits only `manifest` (already resolved), and the model is loaded when the button is enabled. The first ghost costs the clip fetch and one clip run (about 130 ms measured on WASM) | Measured, not guessed: `e2e/fast-hero.spec.ts` reads the time from the press to the first `li[data-class]` with a `MutationObserver` in the page. A source test (`tests/station/demo.test.ts`) fails if a later change adds an `await` before the first run. |
| Bigger ghosts | `GHOST_BOX_MAX_PX` 120. A box is limited to `2 * (FIELD_PADDING_X - glowBlur)` (144 px urgent, 164 medium, 172 low) | The lane padding (90 px) is what keeps a ghost and its glow inside the field at the edge of its lane. Raising the padding would squeeze the three lanes on a phone (342 px canvas: the lanes would be 22 px wide). Limiting the box keeps the lanes. The urgent box stays 144 px, which the demo needs (at least 140); medium and low grow with the base. Where the base is 120 px, medium and urgent are both 144 px (the box never goes down with urgency, and the word, the outline and the glow still differ). |
| The canvas | Card padding 16 px, gap 12 px, 8 px between canvas and Recent: list, a `min-height` clamp for the card (not a `height`), canvas floor `--bb-space-8 * 8.75` = 560 px, `--bb-field-max` 760px, field `min-height: auto` | At 1440 x 900 the field starts near y = 166, so the card is about 722 px: 32 padding, a 64 px head, 12 + 8 gaps, the 30 px list leaves about 575 px of canvas. The 8 columns are 760 px wide, so 16 px padding gives a 728 px canvas (24 px gave 712, under the 720 required). With `min-height` the card grows to hold the canvas floor, so the canvas can never overflow or be squeezed. |
| Key row | The `ghostFoot` element (caption, key, side-unknown note) is appended to the side column, which is `display: contents` on a desktop, so it is a grid item: columns 1 to 8, row 5; the pipeline moves to row 6. Hidden below 720 px as before | It has to sit under the Recent row, outside the card, so the canvas has the room. `data-ghost-foot` marks it for tests. |
| Subtitle | Removed from the head. Its words are the key's caption | One legend, in one place. |
| `data-box` | `li.dataset.box = boxText(boxPx)` next to `data-x` | Tests read the size the canvas drew, not pixels. |
| Hint on a phone | `.bb-station-hint { display: none }` at the base, `display: flex` from 720 px | CSS only. The hint stays mounted, so Dismiss, the flag and the focus code are unchanged, and a resize to a desktop shows it. How it works stays reachable from Settings: "Show intro again" (`data-settings="intro"`, `ghost-first` Requirement 2.7). |
| Listen sentence | `LISTEN_NOTE` = "Listens on this device only. Nothing is recorded or sent." | Same privacy meaning, one short line. |

## Files

| File | Change |
|---|---|
| `src/station/demo-view.ts` | New, pure: `DEMO_LABEL`, `DEMO_LOADING`, `LOADING_LISTENER`, `demoView` |
| `src/station/empty-field.ts` | Renders `demoView`: spinner, play icon, label, `aria-disabled`, `aria-busy`, `data-loading` |
| `src/station/station.ts` | Preload at the end of `mountStation`, loading state owned by `loadClassifier`, no field subtitle, the foot moved to the side column with its caption, `LOADING_MODEL` is `LOADING_LISTENER` |
| `src/station/listen.ts` | `LISTEN_NOTE` |
| `src/station/station.css` | Spinner, hint hidden below 720 px, canvas floor, card padding and min-height, key row grid placement, pipeline row 6, subtitle rules removed |
| `src/ui/tokens.css`, `design/DESIGN.md` | `--bb-motion-spin`, `--bb-field-max` 760px |
| `src/ghosts/constants.ts`, `layout.ts` | `GHOST_BOX_MAX_PX` 120, the padding limit on the box |
| `src/ghosts/text.ts`, `field.ts`, `index.ts` | `boxText`, `data-box` |
| `tests/station/demo-view.test.ts`, `fast-hero-styles.test.ts`, `demo.test.ts`, `boundaries.test.ts` | New and extended |
| `tests/ghosts/layout.test.ts`, `properties.test.ts`, `constants.test.ts`, `text.test.ts` | Box sizes and `boxText` |
| `e2e/fast-hero.spec.ts` | New; the other e2e specs are updated for the new wording, the Listen sentence, the key row and the preload |

## What does not change

The classifier code, the WASM backend, the demo's clips and gap, the runner, the settings, the haptics, the band outputs, the relay, the service worker and the privacy rules. The classifier is requested earlier, not differently: same files, same origin.

## Risks

- **Measured at 1440 x 900 only by the reviewer.** The canvas height (at least 560 px) depends on where the field starts (about 166 px) and on the head's height. The canvas floor and the `min-height` card make the 560 px certain; the "whole card above the fold" claim depends on the field starting no lower than about 190 px. If it does not hold, the fix is in the head (put the wrist strip's caption beside the band) and not in a smaller canvas.
- **A first press that cannot happen.** If the model load fails, the demo button goes back to "Play the demo" and a press shows the existing failure message; it is not stuck on the loading state.
- **A slow network.** The preload does not make the model smaller (about 16 MB). The honest state is the point: the visitor sees "Loading the listener…" and a turning ring, not a button that looks ready.
