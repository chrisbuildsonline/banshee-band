# Design: Demo autoplay

## Decisions

- **One pure decision, one flag.** `src/station/autoplay.ts` holds `AUTOPLAY_KEY` (`banshee-band.autoplayed.v1`), `shouldAutoplay({ reducedMotion, interacted, paired, played })`, `hasAutoplayed(storage)` and `markAutoplayed(storage)`. The storage is passed in (`Pick<Storage, 'getItem' | 'setItem'> | null`), every access sits in try/catch, so the file uses no `window` or `localStorage` and joins the pure files of `boundaries.test.ts`. A blocked storage reads as "not played".
- **The station gathers the inputs.** In `mountStation`: `reducedMotion` from `matchMedia('(prefers-reduced-motion: reduce)')`, `interacted` from capture-phase `pointerdown` and `keydown` listeners on `document` (removed when the preload settles), `paired` from `savedRoom(sessionStore())` (the same read the Phone band card makes), `played` from `hasAutoplayed(browserStorage())`. No `navigator.webdriver`.
- **Where it starts.** After the preload resolves: if a demo is queued, the queue wins and the flag is not set; else if nothing is busy and `shouldAutoplay` is true, the flag is set and `runDemo()` runs. `runDemo` keeps its shape (the existing test counts the awaits before the first run).
- **Stop demo.** `src/station/demo-stop.ts` mounts a hidden secondary pill with a square glyph into the ghost field's title column. `runDemo` shows it at the start and hides it in its `finally`. A press sets `stopRequested`; the loop checks it at the top of each step and after the wait between steps (a wait ending in a stop frees the chips with `setRunning(null)`). The existing `finally` puts the side picker back. If the pill had the focus as it hides, the first chip gets it.
- **Progress.** `ClassifierOptions.onProgress?: (fraction: number) => void`, handed to `tf.loadGraphModel(url, { fetchFunc, onProgress })`; the call is wrapped so a throwing callback never reaches the loader. The station sends each fraction to `empty.setProgress`.
- **Queued press.** `demoView` takes optional `progress` (a number or null) and `queued`. Label while loading: queued gives `DEMO_QUEUED` ("Starting when ready…"), a finite progress gives `loadingText(progress)` ("Loading the listener… 45%"), else `DEMO_LOADING`. `ariaDisabled` and `ariaBusy` stay as before. The empty field's click ignores a press when busy or queued and otherwise calls `onDemo`; the station's `startDemo` runs the demo when the model is ready and otherwise queues it and waits on the shared load promise (a failed load clears the queue and shows the model message).

## Amendments

`ghost-first` 4.3 (the demo may start without a press); `fast-hero` 1.4 (a press while loading queues; the words may carry a percentage) and its Out of scope percentage line.

## Files

- new: `src/station/autoplay.ts`, `src/station/demo-stop.ts`
- changed: `src/classify/types.ts`, `src/classify/classifier.ts`, `src/station/demo-view.ts`, `src/station/empty-field.ts`, `src/station/station.ts`, `src/station/station.css`
- tests: `tests/station/autoplay.test.ts`, `tests/station/demo-view.test.ts`, `tests/station/demo-stop.test.ts`, `tests/station/boundaries.test.ts`, `tests/classify/progress.test.ts`, `e2e/demo-autoplay.spec.ts`

## Risks

- The model's own fractions come from the loader: a cached model may report one jump from nothing to 100%. The text then goes straight from "Loading the listener…" to ready.
- Autoplay on a very slow load starts late; any pointer or key press before then cancels it, by design.
