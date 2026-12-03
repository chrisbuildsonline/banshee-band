# Requirements: Demo autoplay

## Introduction

A juror opens the station, waits for the model, and has to find and press Play the demo before anything happens. This feature lets the demo play by itself on a first visit, gives every demo a Stop demo pill, and makes the wait for the model honest: a percentage while it downloads, and a press during the wait that starts the demo when the model is ready.

The station stays an aid and not a safety device. The demo plays recorded sample clips with simulated sides. No audio leaves the device, nothing new is requested, and nothing checks whether the browser is automated (`navigator.webdriver` is not read), so an automated browser sees the autoplay as a person does.

Amended by this spec (each amended text is marked in the requirement that changes it): `ghost-first` Requirement 4.3 (the demo no longer starts only by a press); `fast-hero` Requirement 1.4 (a press while the listener loads is no longer ignored: it queues the demo), Requirement 1.4's words "Loading the listener…" (a percentage may follow) and the "no percentage" line of its Out of scope list.

Terms:

- **Autoplay**: the demo starting without a press.
- **Autoplay flag**: the `localStorage` key `banshee-band.autoplayed.v1`, value `done`, set when an autoplay starts.
- **Interacted**: a `pointerdown` or `keydown` reached the page after it loaded and before the model was ready.
- **Paired**: a phone room is saved for this tab (`savedRoom` of `src/relay`, the same read the Phone band card makes).
- **Reduced motion**: `prefers-reduced-motion: reduce`.
- **Stop demo pill**: the secondary pill "Stop demo" with a square stop glyph, in the ghost field's head.
- **Queued**: a demo requested while the model loads, started when it is ready.

## Requirements

### Requirement 1: The demo plays by itself on a first visit

**User story:** As a visitor who opens the station for the first time, I want to see a ghost land without finding a button, so that I understand the station in seconds.

#### Acceptance criteria

1. WHEN the model is ready AND `shouldAutoplay` says yes, THE station SHALL start the same three-step demo as the Play the demo button (`DEMO_STEPS`: knock left, doorbell right, baby centre, `DEMO_GAP_MS` apart) without a press. On a warm load the first ghost SHALL land within about 3 seconds of the page load. This amends `ghost-first` Requirement 4.3.
2. `shouldAutoplay` SHALL be a pure function in `src/station/autoplay.ts` taking `{ reducedMotion, interacted, paired, played }` (booleans) and returning true only when all four are false.
3. THE station SHALL NOT autoplay WHEN reduced motion is on (the big Play the demo button stays), WHEN the visitor interacted before the model was ready, WHEN a phone is paired, or WHEN the autoplay flag is already set.
4. WHEN an autoplay starts, THE station SHALL set the autoplay flag in `localStorage` at that moment, so a reload does not play it again. A blocked or unreadable storage SHALL read as "not played yet" and SHALL NOT throw.
5. THE station SHALL listen for `pointerdown` and `keydown` on the page from mount until the model is ready (or its load fails), and SHALL then stop listening.
6. THE station SHALL NOT read `navigator.webdriver` or any other sign of an automated browser.
7. THE autoplay SHALL ask for no microphone permission and make no request that Play the demo does not make.
8. THE autoplay SHALL NOT start while another run holds the page busy (a chip, or Start listening's first load waiting).

### Requirement 2: Stop demo

**User story:** As a visitor, I want to stop a demo that plays by itself, so that I stay in control.

#### Acceptance criteria

1. WHILE the demo plays, started by autoplay or by the button, THE ghost field's head SHALL show the Stop demo pill: a `<button type="button">` with the class `bb-pill bb-pill--secondary`, the words "Stop demo" and a square stop glyph (`aria-hidden`).
2. WHEN the pill is pressed (click, Enter or Space), THE demo SHALL stop after the current step finishes: no later step runs, the Try a sound side control SHALL be put back to the person's earlier choice (as `station-polish` Requirement 7 does at the end of a demo), the chips and the demo button SHALL be free, and the pill SHALL go.
3. WHEN the demo ends by itself or fails, THE pill SHALL go. THE pill SHALL NOT show when no demo plays.
4. THE pill SHALL be reachable by keyboard with the standard visible focus ring, at least 44 px high, and its meaning SHALL be in its words, not in colour or motion. WHEN the pill has the focus as it goes, THE focus SHALL move to the first Try a sound chip, never be lost to the page.
5. UNDER reduced motion no animation SHALL run on the pill.

### Requirement 3: An honest loading state with progress, and a queued press

**User story:** As a visitor on a cold load, I want to see how far the model has come, and I want my press on Play the demo to count.

#### Acceptance criteria

1. THE `ClassifierOptions` of `src/classify` SHALL take `onProgress(fraction)`; `createClassifier` SHALL pass it to `tf.loadGraphModel` as its `onProgress` option. THE callback SHALL never throw into the loader, and a classifier made without it SHALL behave as before.
2. WHILE the model loads and a fraction is known, THE demo button SHALL read "Loading the listener… 45%" (the percent is the fraction times 100, rounded down, kept in 0 to 100). Before the first fraction, and when the fraction is not a finite number, it SHALL read "Loading the listener…". This amends `fast-hero` Requirement 1.4 (its words) and its Out of scope line about a percentage.
3. WHEN the demo button is pressed while the model loads, THE demo SHALL be queued: the button SHALL read "Starting when ready…", keep the spinner, `aria-busy="true"` and `aria-disabled="true"`, and a second press SHALL do nothing. This amends `fast-hero` Requirement 1.4 (a press did nothing).
4. WHEN the model becomes ready AND a demo is queued, THE station SHALL start the demo at once and clear the queue. A queued demo SHALL NOT also count as an autoplay, and SHALL NOT set the autoplay flag.
5. WHEN the load fails while a demo is queued, THE queue SHALL be cleared, the button SHALL return to its ready state and the Try a sound card SHALL show "The sound model could not be loaded. Reload the page to try again." The next press SHALL try the load again, as `fast-hero` Requirement 1.3 says.
6. THE words SHALL come from constants (`DEMO_LOADING`, `DEMO_QUEUED`) and a pure function, in `src/station/demo-view.ts`. The new pure logic SHALL use no DOM, `window`, `navigator`, `fetch`, `console`, `Math.random` or `Date`, and `autoplay.ts` SHALL be listed with the pure files of `tests/station/boundaries.test.ts`.

### Requirement 4: Tests, docs and gates

**User story:** As the maintainer, I want each change proven by a test that failed first.

#### Acceptance criteria

1. THE tests SHALL be written before the code, and `tasks.md` names the test file of every task.
2. UNIT tests SHALL cover: `shouldAutoplay` for all sixteen inputs, the flag read and write with an injected, a missing and a throwing storage (`tests/station/autoplay.test.ts`); the progress text, the queued state and the view for each state (`tests/station/demo-view.test.ts`); the classifier passing fractions to the loader (`tests/classify/progress.test.ts`); the Stop demo pill's source and styles and the station's wiring (`tests/station/demo-stop.test.ts`).
3. `e2e/demo-autoplay.spec.ts` (opting in with `test.use({ autoplay: true })`) SHALL check: a first visit at 1440 x 900 shows a ghost within 15 s of load with no press, and the Stop demo pill stops it; a second visit does not autoplay; with reduced motion it does not autoplay and Play the demo is there; a click on the page before the model is ready prevents it; a press while the model loads queues the demo. The reviewer makes `e2e/fixtures.ts` set the autoplay flag before every other spec's page loads, and runs `bun run e2e` and `bun run build`.
4. `.kiro/steering/structure.md`, the README and `docs/devpost.md` are outside the builder agent's write scope; the reviewer lists `autoplay.ts`, `demo-stop.ts` and the new spec there.
5. `bun run typecheck`, `bun run test` and `bun run hooks:spec-tests` SHALL pass.

## Out of scope

- A setting to turn autoplay off, or to play it again (a returning visitor has the button, and Settings keeps Show intro again).
- Any detection of automated browsers.
- Moving the model into a worker, or changing the demo's clips, order or gap.
- Testing with Deaf or hard-of-hearing users.
