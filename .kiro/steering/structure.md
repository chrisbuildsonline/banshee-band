---
inclusion: always
---

# Structure

```
index.html, styleguide.html, band.html, capture-harness.html   page shells (index.html: listening station page; band.html: band simulator page; capture-harness.html: test-only page for the audio capture e2e test (e2e/audio-capture.spec.ts, script src/audio/harness.ts), not linked from the app)
src/events/     SoundEvent contract: type, class constants, validator
src/audio/      microphone and clip input, stereo capture, framing
src/classify/   YAMNet loading and inference, label-to-class mapping
  constants.ts        FRAME_SIZE (15600), SCORE_COUNT (521), DEFAULT_THRESHOLD (0.15), CLASS_PRIORITY (tie-break order)
  types.ts            ClassMapEntry, LabelMap, Classification, ClassifierOptions, Classifier (with `backend`), ClassifyErrorCode
  classmap.ts         parseClassMap: the 521-row yamnet_class_map.csv text to entries, throws with the line number (pure)
  rules.ts            RULES: the exact AudioSet display names per specific class (data only)
  labelmap.ts         buildLabelMap: rules and class map to a frozen LabelMap, throws on an unknown, repeated or double-claimed name (pure)
  aggregate.ts        aggregateScores: 521 scores to one Classification, max per class, threshold, priority on ties (pure)
  errors.ts           ClassifyError with a fixed plain-language message per code (pure)
  classifier.ts       createClassifier: loads the class map and the model, warm-up, one frame at a time; the only file that imports `@tensorflow/tfjs` (dynamic import)
  backend.ts          selectBackend: the WASM backend or the default, with fall back; tf passed in; the only file that imports `@tensorflow/tfjs-backend-wasm` (dynamic import)
  wasm-paths.ts       the three TF.js WASM binaries as bundled `?url` imports, for setWasmPaths (loaded only for backend 'wasm')
  vite-env.d.ts       Vite client types for import.meta.env.BASE_URL
  index.ts            public exports
src/bearing/    GCC-PHAT bearing estimation
src/haptics/    priority engine and vibration pattern language
  constants.ts        pattern limits (pulse, gap, cycle, total, repeat pause), distinctness ms, bearing confidence and centre zone, rate limit, other-motor factor, default loudness, PATTERN_CLASSES, URGENCY_BASE_LEVEL, URGENCY_RANK, CLASS_WEIGHT
  types.ts            HapticClass, Side, Pulse, Repeat, Pattern, Segment, HapticCommand, HapticInput, HapticSettings, DropReason, Decision, Violation, HapticEngine
  patterns.json       the rhythm of each of the six pattern classes (data only)
  patterns.ts         validatePatternData, loadPatterns: the bundled patterns checked against the language rules (pure)
  distinct.ts         cycleMs, totalMs, patternDistance, limitViolations, checkDistinctiveness (pure)
  priority.ts         priorityOf: urgency rank and class weight to one number (pure)
  settings.ts         DEFAULT_HAPTIC_SETTINGS, resolveHapticSettings: any input to complete valid settings (pure)
  side.ts             sideOf: event and bearing confidence to left, right, centre or unknown (pure)
  command.ts          buildCommand: pattern, side, urgency and intensity to a HapticCommand with segments and a vibrate list (pure)
  engine.ts           createHapticEngine: decide() to play or drop (class off, too quiet, rate limit, lower priority), time passed in (pure)
  index.ts            public exports
src/band/       haptic outputs: one HapticOutput interface, segment player, phone vibrate, band simulator, Bluetooth wristband link
  types.ts            HapticOutput interface
  segment-player.ts   timed motor levels from a HapticCommand (injected scheduler)
  phone-output.ts     navigator.vibrate output
  protocol.ts         byte protocol v1: BAND_SERVICE_UUID, BAND_COMMAND_UUID, BAND_NAME, crc8, encodePlay, encodeStop, decodeFrame (pure)
  ble-output.ts       createBandLink: Web Bluetooth link, state, problem, serialised writes, the 'band' HapticOutput (the only file that uses `bluetooth`)
  connect.ts          mountBandConnect: the Wristband row: glyph, heading, polite status line and one pill (Connect band when idle, a disabled Connecting… while connecting, Disconnect when connected, no button without Web Bluetooth); onConnected fires after a press here
  connect.css         connect row styles, design tokens only
  labels.ts           plain-word labels: class, side, percent, pattern name, pulse count, bandStatusText (the wristband status line for each link state and problem)
  simulator.ts        mountBandSimulator: motor cards, pattern timeline, live region
  simulator.css       simulator styles, design tokens only
  motor-view.ts       motorView, peakPercent, PEAK_CAPTION: what a motor card shows before a pattern (Off), while it plays (live level) and after it ended (the peak with a caption) (pure)
  index.ts            public exports
src/ghosts/     canvas ghost renderer: shape = class, position = bearing, glow = urgency
  caption.ts          wrapCaption: splits a ghost label into lines that fit, at the separators, then between words; never an ellipsis (pure)
  constants.ts        sizes, margins, urgency style, class names, life and motion values
  types.ts            GhostInput, GhostLayout, FieldSize, Slot, Block, GhostField
  shapes.ts           SHAPES: one SVG path per class in a 24-unit box (data only)
  input.ts            acceptInput: validator and shape check, never throws
  outline.ts          shapeParts, pathLength, dashFor: outer/details/eyes split and the uncertain dash pattern (pure)
  layout.ts           layoutGhost, layoutGhosts, ghostBasePx, ghostBlock (pure, uses sideOf)
  life.ts             createGhostSet: newest first, cap 4, expiry (time passed in)
  ripple.ts           ringsFor: ripple rings of a landing ghost (pure)
  drift.ts            sideDrift: the slow sideways slide of a left or right ghost over its first seconds, up to 12 px and never past the room it has; centre and unknown stay put (pure)
  atmosphere.ts       fog, motes, flash strength and the text rectangles the atmosphere keeps clear (pure)
  text.ts             list item text, canvas label summary, data-x
  glyph.ts            glyphSpec and createGlyph: inline SVG list glyphs
  draw.ts             drawField: furniture, uncertain arc, ghosts, labels (canvas only)
  field.ts            mountGhostField: canvas, "Now:" list, timers, observers, motion
  field.css           field, list and glyph styles, design tokens only
  index.ts            public exports
src/station/    listening station (index.html): microphone or sample clip to ghost, row, pattern and pipeline view
  constants.ts        PEAK_BUCKETS, MAX_ROWS
  dock.ts             mountDock: the phone bottom bar as a dock that collapses after a sound and opens again from its Try a sound pill
  buzz-strip.ts       mountBuzzStrip: the wrist strip in the ghost field's head: a left and a right motor lit with the pattern as it plays (the simulator's command and timing) and the name of the last pattern
  demo.ts             DEMO_STEPS and planDemo: the three-clip demo as data and its schedule (pure)
  demo-view.ts        demoView, DEMO_LABEL, DEMO_LOADING: the Play the demo button for each state (label, spinner, play icon, aria-disabled, aria-busy) and the one "Loading the listener…" wording (pure)
  diary.ts            the Sound diary data: DIARY_STORAGE_KEY (`banshee-band.diary.v1`), DIARY_MAX (500), parseEntries, todays, addEntry, diaryCounts, timeline helpers, load and save with injected storage; keeps class, side, urgency and time only, never audio (pure)
  diary-view.ts       mountDiary: the Sound diary card: counts per sound and per side (rolled with number-ticker), a timeline with a row for Left, Centre and Right, the empty state and Clear diary
  diary.css           Sound diary card styles: design tokens only, no animation, unknown side dashed
  autoplay.ts         AUTOPLAY_KEY (`banshee-band.autoplayed.v1`), shouldAutoplay, hasAutoplayed, markAutoplayed: the first-visit demo autoplay decision and its once-per-browser flag, storage injected (pure)
  demo-stop.ts        mountDemoStop: the Stop demo pill in the ghost field head, shown while the demo plays; a press stops it after the current step
  empty-field.ts      mountEmptyField: the empty ghost field with the Play the demo button
  hint.ts             mountHint: the first-visit hint; the intro now opens only from its How it works button or from Settings
  phone-card.ts       mountPhoneBand: the Phone band card (Pair a phone, QR code, status, New room)
  phone-card.css      Phone band card styles, design tokens only
  phone-preview.ts    previewView, idleView, PREVIEW_EDGE_MS: what the phone preview shows for an alert (arrow, edge, class words, urgent screen, the buzz as ticks from phoneVibration), titled "Phone preview (simulated)" unless a phone is paired (pure)
  phone-preview-view.ts mountPhonePreview: the large phone beside the canvas in the ghost field card with the arrow, ghost, words, ticks with a playhead, edge flash and urgent screen; aria-hidden decoration
  phone-preview.css   phone preview styles: hidden below 720px, a second column from 720px, design tokens only, motion only without reduced motion
  types.ts            TrySide, StageName, StageTimes, RunnerDeps, RunFailure, RunResult (the ok run result carries `latencyMs` and `onset`, clip or live)
  wav.ts              decodePcm16kWav: 16 kHz mono 16-bit WAV to samples (pure)
  summary.ts          summariseClassifications, rmsDb, loudestRmsDb (pure)
  waveform.ts         peak buckets for the waveform bars (pure)
  stereo.ts           simulated stereo pair for a chosen side, toStereoFrames (pure)
  format.ts           formatMs, formatClock, alertText, sideWord, dropText, failureText, classifyText, latencyNumber, latencyText ("Onset to output: 41 ms"), liveFailureText, dbText, mutedText, outputName (the output's name in the pipeline's Band tile: Band simulator, Phone vibration or Wristband) (pure)
  pipeline.ts         buildEvent and processEvent: classification and bearing to a SoundEvent (pure)
  runner.ts           runSound: load, classify, bearing, event, pattern, outputs, stage times; the latency is the run's first clock read (onset) to its last (after the outputs were handed the pattern)
  live-gate.ts        createLiveGate: per-class 3000 ms cooldown for live events (pure)
  live.ts             createLive: microphone windows to classify, bearing, event, pattern, outputs; newest window wins; each window's arrival time is its onset, so a wait behind a running classification is counted (deps injected, pure)
  mono.ts             createChannelCheck and MONO_TEXT: after one second of sound, 'same' when the two channels differ by less than -60 dB, so the Listen card says once that the microphone cannot tell left from right (pure)
  side-note.ts        showUnknownNote: the "Side unknown means ..." note shows while a ghost has the side unknown, or after the one-channel microphone note (pure)
  latency.ts          latencyMs: onset to output in ms from two clock reads, null for a missing, non-finite or backwards value (pure)
  latency-notes.ts    LATENCY_NOTES: the note under the latency figure before a run, after a clip run, after a live run and when nothing buzzed; its own file because the texts name the fetch and the microphone window
  listen-status.ts    LISTEN_STATES and listenStateFor: capture state to Listen pill word, glyph and tint (pure)
  listen.ts           mountListenCard: Start and Stop listening, Listen status pill, note and message line
  status.ts           mountStatusPill: output state pill; renderPill and GLYPHS shared by both pills; setOutput: the pill follows the output in use (Band connected, Phone vibration fallback or Alerts on screen)
  try-sound.ts        mountTrySound: sound chips, side control, busy state, messages
  list.ts             mountEventList: Latest alert and Recent sounds
  pipeline-view.ts    mountPipelineView: five stage tiles with times; Label tile shows backend and classify ms; the latency figure ("Onset to output" number with a note on what is and is not counted, `data-latency-ms`, `data-latency-source`)
  settings.ts         StationSettings: per-class on/off and level (-80 to -10 dB), Buzz on output; resolveSettings, parseSettings, load and save with injected storage (key `banshee-band.settings.v1`), settingsVerdict, createSettingsEngine, isMuted, effectiveOutput, outputsFor (pure)
  settings-panel.ts   mountSettings: the Settings sheet (native dialog) with a switch and level slider per class, Buzz on radios (Wristband enabled when the browser has Web Bluetooth, disabled with an honest caption when not; the connect row sits under the radios and a connect from there sets the output to the wristband) and Reset; the Buzz on radios come from output-options.ts; settings(), setOutput() and the Show intro again pill; browserStorage
  settings.css        Settings sheet styles: side sheet from 720px, bottom sheet below, design tokens only
  output-options.ts   the Buzz on option list, PHONE_OFF, BAND_OFF, shownOutput and mountOutputOptions: the three radio tiles shared by the Settings sheet and the intro
  onboarding.ts       first-run flag (key `banshee-band.onboarded.v1`, value `done`) with injected storage: isOnboarded, shouldShowIntro, markOnboarded; INTRO_STEPS, micSupport, micStepView (the microphone step for each Listen state) (pure)
  onboarding-sheet.ts mountOnboarding: the first-run intro (native dialog built at each open): Welcome with the aid sentence, Microphone through the station's Start listening, Where should alerts buzz? through the Settings sheet; Skip intro, Escape and Done mark it seen
  onboarding.css      intro styles: centred card from 720px, bottom sheet below, design tokens only
  station.ts          mountStation: builds the page, applies the saved settings (new settings engines and outputs on each change), runs a pick and starts or stops listening; keeps the Listen state for the intro and opens the intro on the first visit; creates the wristband link and re-applies the outputs on every link change
  station.css         station layout and card styles, design tokens only
  index.ts            public exports
src/pwa/        offline install: web manifest, generated icons, service worker
  manifest.ts         buildManifest, MANIFEST_ICONS (pure)
  icons.ts            renderIcon: ghost-on-disc icon to RGBA pixels, ICON_SPECS (pure)
  png.ts              encodePng: RGBA to PNG bytes, CRC-32, deflate injected (pure)
  precache.ts         buildPrecacheList, cacheNameFor: precache URLs and the banshee- cache name (pure)
  routes.ts           routeFor: request to navigate, asset or ignore (pure)
  sw.ts               service worker: precache at install, cache-first fetch, old caches removed; built to /sw.js
  register.ts         registerServiceWorker: production only, sets data-offline-ready
src/relay/      phone band relay: a phone on the same network is the band (alert metadata only, never audio)
  protocol.ts         room alphabet and limits, room ids, message types, validateMessage, allowedFrom (pure)
  hub.ts              createHub: rooms, tokens, listeners, presence, publish, close, sweep, with the clock passed in (pure)
  addresses.ts        isLoopback, rankAddresses, phoneUrl, RelayInfo (pure)
  qr.ts               QR encoder, versions 1 to 6, level M, no library; qrToSvg (pure)
  phone-pattern.ts    phoneVibration: the side cue of ticks before the class rhythm (pure)
  phone-view.ts       phoneView, phoneLineText, status texts, reconnectDelayMs (pure)
  phone-preview.ts    PREVIEW_ALERTS and PREVIEW_STEP_MS (3200 ms): the example alerts the phone page loops in preview mode, phone.html?preview=1 (pure)
  client.ts           fetchInfo, room creation and storage, joinRoom (EventSource and reconnect), postMessage; the only file with fetch and EventSource
  phone-band-output.ts createPhoneBandOutput: the 'phone-band' HapticOutput, deps injected
  index.ts            public exports
phone.html      the phone page shell, with src/ui/phone-page.ts (script) and src/ui/phone-page.css (styles)
src/ui/         settings, controls, text alerts, layout
  theme.ts            shared Day and Night theme control
  number-ticker.ts    tickValue and tickTo: a count rolls up to its new value with an ease-out and lands exactly on it; shown at once under reduced motion
  magic.css           Magic UI effects ported to plain CSS (border beam on Play the demo, ripple behind the empty field, shine) and the phone mirror styles: tokens only, every animation inside prefers-reduced-motion: no-preference
  band-page.ts        band simulator page script: status pill, Connect band card, Feel a pattern card (also plays on the wristband when it is connected)
  phone-page.ts       phone page script (phone.html): join the room with the band key, vibrate, ghost, arrow and edge flash
  phone-page.css      phone page styles, design tokens only
  styleguide.ts       styleguide page script: theme control, Ghosts section (field and glyph grid)
mcp/            banshee-log MCP server over stdio (recent_events, event_stats, replay_clip), run with bun
  log.ts              logPath, parseLog, readLog, appendRecord, recentEvents, eventStats: the JSONL sound log (parse and queries pure)
  replay.ts           listClips, replayClip: runs a clip headless through the real pipeline (runner, YAMNet on TF.js CPU, bearing, haptic engine, no outputs)
  vite-shim.ts        Bun plugin that loads Vite `?worker&url` imports as an empty string; imported before replay.ts
  banshee-log.ts      the server entry: the three tools and the stdio transport; loads replay.ts on the first replay_clip call
firmware/       ESP32 Arduino C++ for the two-motor band
  banshee-band/banshee-band.ino  BLE service, frame parser (same rules as decodeFrame), non-blocking two-motor PWM player
  README.md           parts list, wiring table, how to flash, the byte protocol with a worked example frame
scripts/        build-time scripts: make-icons.ts (bun run icons) writes public/icons/*.png and public/manifest.webmanifest; log-clips.ts (bun run log:seed) replays every clip through the pipeline and appends the events to the sound log
  scripts/relay-plugin.ts        the only Node code of the relay: createRelayHandler and relayPlugin, a Vite plugin for dev and preview; nothing in src imports it. It reads the environment variables BANSHEE_PUBLIC_URL, BANSHEE_TRUST_PROXY, BANSHEE_TRUSTED_PROXIES and BANSHEE_PUBLIC_HOST (hosting behind a proxy, `phone-band` Requirement 17)
  scripts/firmware-build.ts      bun run firmware:build: compiles the ESP32 sketch with arduino-cli, writes firmware/BUILD.md
  scripts/kiro-run.ts            bun run kiro:run: one kiro-cli chat, transcript saved to docs/kiro-runs/
  scripts/kiro-hooks-run.ts      bun run kiro:hooks: each hook's command run by hand, output in docs/kiro-runs/hooks.txt
  scripts/hooks/patterns.ts      bun run hooks:patterns: a pattern file (default src/haptics/patterns.json) against the pattern language limits and checkDistinctiveness
  scripts/hooks/spec-tests.ts    bun run hooks:spec-tests: every spec requirement is listed by a task that names an existing test file, or is a known gap in spec-gaps.json
  scripts/hooks/spec-gaps.json   the known requirement gaps (spec#N) with their reasons
  scripts/hooks/colour-alerts.ts bun run hooks:colour: no state of the station pill, Listen pill, ghost urgency or wristband row differs by colour alone
  scripts/hooks/fixtures.ts      bun run hooks:fixtures: reruns classify:report, bearing:report and log:seed in order
tests/          Vitest unit and property tests
  tests/ghosts/       unit, property, shape raster, repeat.test.ts (trail merge of a repeated sound)
  tests/ghosts/draw.test.ts canvas drawing with a fake context: lanes, rings kept inside the canvas, short class names
  tests/ghosts/drift.test.ts sideDrift: left and right slide up to 12 px after 4 s, centre and unknown stay, never past the room
  tests/band/         protocol unit and property, ble-output with a fake BluetoothLike, firmware sync (sketch and README against protocol.ts)
  tests/station/      unit, property, real clip side table, settings unit, property and styles tests, onboarding unit, property and styles tests, output-options test
  tests/station/mono.test.ts channel check: one second of sound, silence, -60 dB, one answer
  tests/station/diary.test.ts the diary data: storage key and cap, parseEntries, today's entries, addEntry, counts, timeline (sound-diary spec)
  tests/station/diary-styles.test.ts diary CSS (tokens only, no animation, unknown dashed, position by time), the diary card in the station grid and the diary view source
  tests/station/phone-preview.test.ts previewView and idleView: ticks in proportion, side cue ticks, urgent words, simulated or paired title, 800 ms edge flash (phone-preview spec)
  tests/station/phone-preview-styles.test.ts phone-preview.css (hidden below 720px, tokens only, motion only without reduced motion) and its wiring in the station
  tests/station/autoplay.test.ts shouldAutoplay over all sixteen inputs and the autoplay flag with missing or throwing storage (demo-autoplay spec)
  tests/station/demo-stop.test.ts the Stop demo pill, its CSS, how runDemo stops, and the autoplay and queued-press wiring in the station
  tests/classify/progress.test.ts createClassifier onProgress: fractions from 0 to 1, a throwing callback does not break the load
  tests/ui/number-ticker.test.ts tickValue: starts at the old value, only rises, lands exactly on the new one
  tests/ui/magic-styles.test.ts magic.css: animations only without reduced motion, loops no faster than 3 a second, no colour literal
  tests/station/ghost-axis-styles.test.ts ghost field CSS for the lane axis (ghost-axis spec)
  tests/relay/phone-preview.test.ts the four preview alerts, their order, validity and PREVIEW_STEP_MS
  tests/pwa/          manifest, icons, routes, precache, and the built dist/sw.js check (runs after bun run build)
  tests/mcp/          log unit and stdio integration tests
  tests/scripts/hooks/  the four hook scripts: unit tests and a run of each script
  tests/readme.test.ts  README against the code: classes, commands, credits, .kiro files, the screenshots
  tests/docker.test.ts  Dockerfile stages, docker scripts, README Run in Docker
  tests/writeup.test.ts no "[fill in" placeholder in README or docs/, devpost.md sections, honest claims and numbers matching the README
e2e/            Playwright tests
  e2e/ghosts.spec.ts  ghost field e2e
  e2e/audio-capture.spec.ts the capture harness: microphone and clip input, frame sizes and timing
  e2e/a11y.spec.ts    axe audits of every screen in Day and Night, keyboard, reduced motion, announcements
  e2e/station.spec.ts listening station e2e and screenshots
  e2e/live.spec.ts    Start listening with a fake microphone: Knock row, backend, Stop, Mic blocked
  e2e/pair-overlay.spec.ts Pair a phone dialog (named Scan with your phone, QR at least 280 px, inside the viewport at 1440 and 390), Escape and Done, Show code, closing when a phone joins, the preview panel
  e2e/phone-layout.spec.ts phone page layout at four widths, one card height, the urgent screen and Got it, axe in Day and Night
  e2e/settings.spec.ts Settings sheet: keyboard, persistence after reload, corrupt or blocked storage, muted Try a sound and live runs, Screen only, screenshots
  e2e/offline.spec.ts offline after one visit, against a production build (vite preview on 5288)
  e2e/band.spec.ts    band simulator page e2e and screenshots
  e2e/band-link.spec.ts Bluetooth band link with a mocked navigator.bluetooth: connect, written bytes, lost, cancelled, unsupported, band.html, screenshots
  e2e/fixtures.ts     shared test fixture: marks the intro as seen unless test.use({ onboarded: false })
  e2e/onboarding.spec.ts first-run intro: 1440 and 390, Day and Night, allow, denied and missing microphone, skip, Escape, shown once, corrupt or blocked storage, Show intro again, keyboard, reduced motion, screenshots
  e2e/latency.spec.ts  onset to output figure: Try a sound (1440 Day) and fake-microphone live run (390 Night) read a measured number, a muted run shows none, screenshots
  e2e/fast-hero.spec.ts loading state of Play the demo (ring, words, aria), a chip pressed during the load, reduced motion, the first ghost under 1000 ms on a warm load, the bigger ghost field (fast-hero spec)
  e2e/station-polish.spec.ts offline line keeps its space, the empty pipeline shows no number, motor cards say Off then the live level then the peak, the empty alerts card (station-polish spec)
  e2e/station-polish-mono.spec.ts the side-unknown note with a one-channel fake microphone (its own file: a launch option forces its own worker)
  e2e/sound-diary.spec.ts Sound diary: empty at first, counts and timeline after the demo, kept over a reload, Clear diary, corrupt storage, axe in Night, one Tab stop, full width at 1440
  e2e/phone-preview.spec.ts phone preview beside the ghost field: waiting before a sound, the urgent baby with its ticks, axe in Night, hidden at 390 px, reduced motion
  e2e/demo-autoplay.spec.ts first-visit demo autoplay and Stop demo: no second autoplay, none under reduced motion or after a click or key press, a queued press during the load
  e2e/magic-motion.spec.ts mini phone mirror (labelled as simulated) at wide widths and absent at 390 px, the empty-field ripple never scrolls sideways, nothing animates under reduced motion
public/         static files served as they are
  public/clips/                six CC0 or public-domain 16 kHz mono WAV fallback clips, manifest.json, LICENSE.txt (source, author and licence per clip)
  public/models/yamnet/        YAMNet TF.js graph model (model.json, four group1-shard*of4.bin), yamnet_class_map.csv, LICENSE.txt, SHA256SUMS; unmodified, checked by tests/classify/model-files.test.ts; about 16 MB
  public/fonts/                Inter and Bricolage Grotesque (OFL), served locally, no font service
  public/icons/                the app icons, generated by bun run icons
  public/manifest.webmanifest  the web manifest, generated by bun run icons
vite.config.ts  banshee-pwa plugin: injects the precache list and cache name into /sw.js, fails over 40 MB or on a missing file
eval/           held-out evaluation
  eval/clips/         37 held-out CC0 and public-domain clips with manifest.json; tests/classify/eval.ts (bun run classify:eval) writes docs/evaluation.md
design/DESIGN.md  UI source of truth
render.yaml     Render Blueprint: one free Docker web service, health check /relay/info, BANSHEE_PUBLIC_URL and BANSHEE_TRUST_PROXY=1 (checked by tests/docker.test.ts)
Dockerfile      two targets: the default (last) stage `app` builds the app and serves it with `vite preview --host 0.0.0.0 --port ${PORT:-4173} --strictPort` (EXPOSE 4173); the `test` stage (`docker build --target test`) runs typecheck, build, test and e2e and prints GATE PASSED or GATE FAILED; package.json scripts docker:serve and docker:test run them
docs/           written documents
  docs/bearing.md     direction accuracy report, written by bun run bearing:report
  docs/yamnet.md      YAMNet notes
  docs/devpost.md     the Devpost submission text, numbers taken from the README
  docs/demo-script.md the demo script
  docs/screenshots/   README screenshots of the station, band simulator and pipeline card at 1440 px Day and Night, plus one 390 px Night phone shot, made by the Playwright specs against the dev server and the production build
  docs/kiro-runs/     unedited kiro-cli transcripts (bun run kiro:run, bun run kiro:hooks)
.kiro/hooks/     Kiro agent hooks: on save, run bun run hooks:patterns, hooks:spec-tests, hooks:colour and hooks:fixtures
.kiro/agents/banshee-builder.json  the custom builder agent (run with bun run kiro:run <name> <prompt> agent:banshee-builder): writes only src, tests, e2e, .kiro/specs, design and public; runs only bun run test, bun run typecheck and bun run hooks:spec-tests; no git, no other shell
.kiro/specs/     one folder per feature (requirements.md, design.md, tasks.md), including `fast-hero` (the model preloads, an honest loading state on Play the demo, the ghost field as the hero), `station-polish` (first-visit fixes: the phone preview dialog, the steady offline line, the empty pipeline and alerts states, motor cards that say Off and Peak, the side-unknown note), `phone-preview` (a large phone beside the ghost field showing what the band does for each alert; written by the builder agent), `demo-autoplay` (the demo plays by itself on a first visit, a Stop demo pill, the loading progress and a queued press; written by the builder agent), `sound-diary` (today's alerts by sound and side, kept in this browser only; written by the builder agent), `ghost-axis` (the left, centre and right lanes of the ghost field, written by the builder agent) and `loudness-side` (the side of a sound from the loudness difference of the two channels: src/station/stereo.ts and src/haptics/side.ts, written by kiro-cli)
```

## Rules

- `src/events/` is a leaf. It imports nothing from the project, and every module (and `mcp/`) may import it.
- Dependencies flow one way: audio -> classify and bearing -> haptics -> band and ghosts -> ui. Lower modules must not import from `ui`.
- `src/band` exposes one output interface. The Bluetooth band, simulator and vibrate fallback implement it, so `haptics` never knows which is active.
- Modules take plain data in and return plain data out where possible, so they can be tested without a browser.
- Tests mirror source paths, for example `tests/bearing/gcc-phat.test.ts`.
- `mcp/` reads and writes the log with `src/events` only; `mcp/replay.ts` is the one file that may also import the real pipeline (`src/station/runner.ts`, `src/classify`, `src/haptics`) to run a clip headless. Nothing in `src/` imports `mcp/`.
- `src/station` sits with `ui` at the top of the flow: it may import the other modules, and nothing but `src/main.ts` (and `mcp/replay.ts`, for `runner.ts`) imports it.
- `src/pwa/` imports nothing from the other project modules. Only `src/main.ts` imports `src/pwa/register.ts`.
- The pure files of `src/station` and `src/pwa` (`live-gate.ts`, `live.ts`, `latency.ts`, `settings.ts`, `onboarding.ts`, `precache.ts`, `routes.ts`, `manifest.ts`, `icons.ts`) use no `document`, `window`, `navigator`, `localStorage`, `fetch`, `caches`, `console`, `Math.random` or `Date`; `tests/station/boundaries.test.ts` checks this.
