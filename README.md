# Banshee Band

![Banshee Band: sounds you can't hear, buzzed on your phone and shown as a ghost that points to them. A phone shows a knock ghost with an arrow to the left.](docs/thumbnail.png)

Sounds you cannot hear, felt on your wrist and seen as ghosts that point to where they came from.

Built for [Kiroween 2026](https://kiroween.devpost.com/), Frankenstein category: a Google sound model on WebAssembly, a hand-written direction finder, a phone turned into a vibrating band over a tiny local relay, Web Bluetooth, an ESP32 sketch and an MCP server, stitched into one browser app. Submissions close 2026-12-04.

**Banshee Band is an aid, not a safety device.** It can miss a sound or name it wrongly. Keep your smoke alarms and any certified alerting devices.

## Try it in 30 seconds

1. `docker build -t banshee-band . && docker run --rm -p 4173:4173 banshee-band` (or `bun install && bun run dev`, then use port 5173).
2. Open http://localhost:4173 and press **Play the demo** in the empty ghost field: a knock lands on the left, a doorbell on the right and a baby crying in the centre, each as a ghost, a buzz pattern and a line of text. No account, no key, no microphone needed.
3. Optional, the wow part: press **Pair a phone** in the Phone band card, scan the code with a phone on the same Wi-Fi, tap **Wear the band**, and play a sound. The phone buzzes and points to the side, and an urgent sound fills its screen ([details](#use-your-phone-as-the-band); with Docker add `-e BANSHEE_PUBLIC_HOST=<this computer's LAN address>:4173`). No phone? Open **No phone? Preview the phone band** on the card.

Gallery (all real screenshots of the app, rendered by `bun run thumbnails`): [ghost field](docs/gallery/01-ghost-field.png), [phone band](docs/gallery/02-phone-band.png), [one-click demo](docs/gallery/03-one-click-demo.png), [pipeline](docs/gallery/04-pipeline.png), [band simulator](docs/gallery/05-band-simulator.png), [evaluation](docs/gallery/06-evaluation.png), [built with Kiro](docs/gallery/07-built-with-kiro.png).

![The first view of the station in Night after three sample clips: the ghost field over 8 columns with an urgent crying baby on the right, a knock on the left and a doorbell in the centre, each labelled, and the Listen and Try a sound cards beside it](docs/screenshots/station-1440-night.png)

Chromium at 1440 x 900 and 390 x 844, after pressing Doorbell (Centre), Knock (Left) and Baby (Right) in **Try a sound**. The station shots are the first view, without scrolling, made by `e2e/station.spec.ts` ("README shots"); the phone shots by `e2e/phone-band.spec.ts`; the band and pipeline shots by the band spec and the same dev server.

| | Night (the default) | Day |
|---|---|---|
| Ghost field | ![First view in Night: the ghost field fills the first screen, the crying baby on the right at full strength, the knock on the left and the doorbell in the centre dimmed as they age](docs/screenshots/station-1440-night.png) | ![First view in Day: the same three ghosts beside the Listen and Try a sound cards](docs/screenshots/station-1440-day.png) |
| Band simulator | ![Band simulator in Night playing a pattern on two motors with its timeline](docs/screenshots/band-1440-night.png) | ![Band simulator in Day](docs/screenshots/band-1440-day.png) |
| Pipeline | ![Pipeline card in Night for the baby clip: waveform, label Crying, sobbing, bearing dial pointing right, pattern, outputs, and the onset-to-output time](docs/screenshots/pipeline-1440-night.png) | ![Pipeline card in Day for the same run](docs/screenshots/pipeline-1440-day.png) |

Every page opens in Night; Day is one press away and the choice is remembered. The first view is the ghost field: no intro covers it (a first visit gets one dismissible line instead), and while it is empty it holds the **Play the demo** button. Ghosts land with ripple rings (three, and a slow pulse, for an urgent sound), a soft fog drifts and a few motes brighten with each sound's loudness; under reduced motion all of it is still and the meaning is the same. Ghosts stay: the latest one stays until a newer sound arrives, and older ones stay for 30 seconds, dimmer the older they are. On a 390 px phone the bottom dock starts folded to Start listening and a **Try a sound** pill, so the field fills the screen.

| Station on a phone | The phone as the band |
|---|---|
| ![The station on a 390 px phone in Night: the baby, knock and doorbell ghosts with their labels, the Recent list, and the folded dock](docs/screenshots/station-390-night.png) | ![The phone band page after a knock from the left: the knock ghost, a big arrow pointing left, Knock, Left, Medium urgency](docs/screenshots/phone-390-night.png) |

## What it is

A listening station that runs in the browser, for people who are Deaf or hard of hearing. It listens through the device microphones, names the sound with the YAMNet model, estimates which side it came from, and tells you two ways:

- **On screen**, each sound appears as a ghost. Its shape shows the class, its place shows the side and its glow shows the urgency. A "Recent:" list and a Latest alert say the same in words.
- **On the wrist**, each class has its own vibration rhythm, stronger on the side the sound came from. It plays on phone vibration, on the on-screen band simulator, or on a DIY two-motor ESP32 wristband over Web Bluetooth (Chrome and Edge only).

There are seven sound classes, the same as the event contract in `src/events`: `knock`, `doorbell`, `alarm`, `baby`, `vehicle`, `voice` and `other`. Six of them have a vibration pattern; `other` (music, silence, anything else) shows a ghost but never buzzes. You choose which classes alert and how loud they must be. All audio stays on the device: nothing is uploaded, and no audio is stored.

Without a microphone, **Try a sound** plays one of six sample clips through the same pipeline, from the left, the centre or the right.

## Quick start

Needs [bun](https://bun.sh) and a Chromium-based browser for the wristband.

```sh
bun install
bun run dev          # http://localhost:5173
```

Open http://localhost:5173, press a **Try a sound** chip, or **Start listening** and allow the microphone. The band simulator is at http://localhost:5173/band.html and the design system at http://localhost:5173/styleguide.html.

| Command | What it does |
|---|---|
| `bun run dev` | Vite dev server on http://localhost:5173 |
| `bun run dev:phone` | The same, listening on your network too, so a phone on the same Wi-Fi can be the band (see [Use your phone as the band](#use-your-phone-as-the-band)) |
| `bun run typecheck` | `tsc --noEmit` (strict) |
| `bun run test` | Vitest unit and property tests, once |
| `bun run build` | Type check, then static build to `dist/` with the service worker |
| `bun run e2e` | Playwright tests: starts the dev server on port 5287 and a production build with `vite preview` on port 5288; screenshots go to `e2e/screenshots/`. Run `bunx playwright install chromium` once first |
| `bun run mcp:banshee-log` | Starts the `banshee-log` MCP server on stdio (see [MCP server](#mcp-server)) |
| `bun run log:seed` | Replays every sample clip from the left, centre and right through the real pipeline and appends the 18 events to the sound log |
| `bun run classify:report` | Runs YAMNet (TF.js CPU) over the six clips and rewrites `tests/classify/clip-results.json` |
| `bun run classify:eval` | Runs YAMNet over the 37 held-out clips of `eval/clips/` and rewrites the confusion matrix in `docs/evaluation.md` and below |
| `bun run firmware:build` | Compiles the ESP32 sketch with arduino-cli and the esp32 core 3.3.13 (downloads them once), writes `firmware/BUILD.md` |
| `bun run kiro:run <name> <prompt file> [tools]` | Runs one `kiro-cli chat` in the repo and saves the unedited transcript to `docs/kiro-runs/<name>.txt` |
| `bun run kiro:hooks` | Runs the command of every Kiro hook by hand and saves the output to `docs/kiro-runs/hooks.txt` |
| `bun run bearing:report` | Runs the seeded direction cases and rewrites `tests/bearing/accuracy.json` and `docs/bearing.md` |
| `bun run bearing:mutate`, `bun run haptics:mutate` | Break the code on purpose, one change at a time, and check that a test catches each change |
| `bun run hooks:patterns`, `bun run hooks:spec-tests`, `bun run hooks:colour`, `bun run hooks:fixtures` | The four checks behind the Kiro hooks (see [Kiro hooks](#kiro-hooks)) |
| `bun run icons` | Regenerates `public/icons/*.png` and `public/manifest.webmanifest` from code (same bytes every run; the output is committed) |

### Run in Docker

Needs only Docker. The `Dockerfile` installs from `bun.lock` in a clean Linux box and has two targets.

**Serve the app** (the default target): it builds the production app and serves it with `vite preview` on `0.0.0.0`, port 4173 (set `PORT` to change it). No key, no account; the YAMNet model and the six sample clips are in the image.

```sh
docker build -t banshee-band . && docker run --rm -p 4173:4173 banshee-band
# or: bun run docker:serve
```

Then open http://localhost:4173 and press a **Try a sound** chip. The band simulator is at http://localhost:4173/band.html. The microphone needs `localhost` or HTTPS, so open it on the same machine (or put HTTPS in front of it).

**Host it over HTTPS** (Render, Coolify, Traefik or any reverse proxy): run the same image and point the proxy at its port. The image's command serves the app and the phone relay together on `$PORT`.

**On Render** (free plan): `render.yaml` is a Blueprint for one Docker web service. Render sets `PORT=10000`, checks `/relay/info`, and forwards from private `10.x` addresses, which the default `BANSHEE_TRUSTED_PROXIES` covers. If Render names the service something other than `banshee-band.onrender.com`, change `BANSHEE_PUBLIC_URL` to match, or the host check answers 403.

| Variable | Default | What it does |
|---|---|---|
| `PORT` | `4173` | The port `vite preview` serves the app and the relay on |
| `BANSHEE_PUBLIC_URL` | none | The public origin, e.g. `https://banshee-band.example.com`. The phone QR code then uses it, so a phone opens it from any network over HTTPS, and the card drops the "same Wi-Fi" line |
| `BANSHEE_TRUST_PROXY` | off | `1` behind a proxy: the relay counts rooms per client from the last `X-Forwarded-For` entry (the one the proxy added) instead of the proxy's own address, but only for requests that come from a trusted proxy address |
| `BANSHEE_TRUSTED_PROXIES` | `10.0.0.0/8,172.16.0.0/12,192.168.0.0/16,127.0.0.1` | With `BANSHEE_TRUST_PROXY=1`: the proxy addresses or CIDR ranges whose `X-Forwarded-For` is believed (the default fits Docker and Coolify behind Traefik). From any other address the socket address counts |
| `BANSHEE_PUBLIC_HOST` | none | For a home server in Docker: `<LAN address>:<port>`, because a container only knows its bridge address |
| `BANSHEE_ROOMS_PER_CLIENT` | `6` | Phone rooms one client may hold open (1 to 256). The e2e servers set 64, because every parallel test pairs from 127.0.0.1 |

**With proxy trust on, do not publish the app's port directly** (no `-p 4173:4173` on a public interface): only the proxy should reach it, or a client inside a trusted range could claim any address. `vite preview` answers only for `localhost`, IP addresses and the host names of `BANSHEE_PUBLIC_URL` and `BANSHEE_PUBLIC_HOST`, so set `BANSHEE_PUBLIC_URL` to the hosted name or the proxy's requests are refused.

Without `BANSHEE_PUBLIC_URL`, a station opened over HTTPS (or any address that is not localhost) uses its own origin for the phone link, so the protocol always follows the page. The relay is Server-Sent Events: the proxy must not buffer `text/event-stream` responses (Traefik does not by default; the relay also sends `X-Accel-Buffering: no` for nginx). Limits for a public host: 256 rooms in all, 6 per client, 8 devices per room, rooms dropped 30 s after their station leaves.

**Run the tests** (the `test` target): `bun run typecheck`, `bun run build`, `bun run test` and `bun run e2e` (Chromium from the Playwright image). It stops at the first failure, prints every e2e result as a list and ends with `GATE PASSED` or `GATE FAILED`.

```sh
docker build --target test -t banshee-band-test . && docker run --rm --ipc=host banshee-band-test
# or: bun run docker:test
```

## How it works

```
microphone (stereo, getUserMedia, no echo cancel / noise suppression / AGC)
   or a sample clip (16 kHz mono WAV, turned into a simulated stereo pair for the chosen side)
        |
  AudioWorklet tap --> resample to 16 kHz mono --> 15600-sample windows (0.975 s, 50% overlap)
        |                                                   |
  stereo blocks of 1024                              YAMNet (TensorFlow.js, WASM in the browser)
        |                                                   |
  GCC-PHAT delay between the two mics,               521 AudioSet scores --> rules --> one of 7 classes
  level difference as a fallback                     (max per class, threshold 0.15)
        \                                                  /
         `--------------> SoundEvent (src/events) <-------'
                          class, label, confidence, bearing, bearing source, loudness, urgency
                                     |
                       Settings (class on/off, loudness level)
                                     |
                       haptic engine: pattern per class, side from bearing,
                       priority, 3 s rate limit per class
                          /                |                     \
               ghost field (canvas)   phone vibration     wristband frame over Web Bluetooth
               + "Recent:" list        or band simulator   (ESP32, two motors)
```

- `src/audio` captures the microphone or a clip and frames it. `src/classify` loads YAMNet once and maps its 521 AudioSet labels to the seven classes by exact name (`src/classify/rules.ts`). `src/bearing` estimates the side with GCC-PHAT and falls back to the loudness difference, or reports "unknown" when both microphones carry the same signal. `src/haptics` turns an event into a vibration command. `src/band` plays it on one of three outputs behind one interface. `src/ghosts` draws the ghosts on a 2D canvas. `src/station` wires it into the page.
- Urgency comes from the class: `alarm` and `baby` are high; `doorbell`, `knock` and `vehicle` medium; `voice` and `other` low.
- Two microphones tell left from right, not front from back. Many laptops and phones give the same signal on both channels; then the side is "unknown", not "ahead".
- A production build is an installable web app that works offline after one visit (see [Install and offline](#install-and-offline)).

## Use your phone as the band

No wristband? Any phone on the same Wi-Fi can be the band, with no app and no account.

1. Run the station so the phone can reach it: `bun run dev:phone` (or the Docker image; if the card shows no usable address, add `-e BANSHEE_PUBLIC_HOST=<this computer's LAN address>:4173`).
2. Open the station on the computer and press **Pair a phone** in the **Phone band** card. The code opens large in the middle of the screen (**Show code** opens it again).
3. Scan the QR code with the phone camera. The phone page opens and the code closes by itself; tap **Wear the band** once (a browser only vibrates after a tap).
4. Play a sample in **Try a sound**, press **Play the demo**, or start listening. Each alert buzzes the phone, shows the class ghost with a big arrow to the side, and flashes that edge of the screen. An urgent sound (smoke alarm, baby) takes over the whole phone screen until you tap **Got it**.

No phone at hand? Open **No phone? Preview the phone band** on the card: the phone page plays a few example alerts in a frame (`phone.html?preview=1`, no station needed).

How it works: the app's own server (Vite in dev, `vite preview` in the image) has a tiny relay (`scripts/relay-plugin.ts`, `src/relay/`). **Pair a phone** asks it for a room; the station gets a room code and two random 128-bit keys, one per role, and the QR code carries the room and the band's key. The station posts each alert (class, side, urgency, label and the rhythm, nothing else) and the phone reads them over Server-Sent Events. The code alone lets nobody join or post, a wrong key and an unknown room get the same answer, a room ends with its station (or 30 s after it left), and one computer can hold at most 6 rooms (`BANSHEE_ROOMS_PER_CLIENT`). The QR code is drawn by our own encoder (`src/relay/qr.ts`, no library), checked against an independent decoder in the tests.

Honest limits:

- **One motor.** A phone has one vibration motor, so the side is a count of short ticks before the class rhythm (one tick for left, two for right, none for centre or unknown), not a left or right motor. That is the wristband's job. Ticks may be faint on some phones.
- **Keep the screen on.** A locked phone or a background tab may not buzz. The page asks for a wake lock, which browsers only grant on HTTPS or localhost, so on the plain-HTTP network link it usually does not.
- **iPhone Safari cannot vibrate from a web page.** It still shows each alert, and says so.
- **Plain HTTP on the local network**, protected only by the keys in the link: for a home or a demo network. Nothing leaves the local network and nothing is stored.
- **Tested in Playwright, not on a real phone yet**: `e2e/phone-band.spec.ts` drives a station and a phone in two browser contexts and checks the exact `navigator.vibrate` pattern (`[40, 160, 70, 100, 70]` for a knock from the left).

## Evaluation on held-out recordings

Six demo clips prove the pipeline runs; they say little about accuracy. So `eval/clips/` holds 37 more real recordings (CC0 or public domain, from Wikimedia Commons and Freesound, none of them the demo clips), and `bun run classify:eval` runs each through the same YAMNet model. Full table, every clip and every licence: [docs/evaluation.md](docs/evaluation.md).

<!-- eval:start -->
**Live rule** (what listening does: an alert for every window that hears a class): 30 of 37 clips heard as the right class (81.1%), 5 missed, 2 heard as a wrong class. **Whole-clip rule** (Try a sound: the most frequent class of all frames, silence included): 19 of 37 (51.4%).

| Actual \ Heard as | Knock | Doorbell | Alarm | Baby | Vehicle | Voice | Other | Recall |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **Knock** (7) | **5** | · | · | · | · | · | 2 | 71.4% |
| **Doorbell** (6) | · | **4** | 1 | · | · | · | 1 | 66.7% |
| **Alarm** (6) | · | · | **5** | · | · | · | 1 | 83.3% |
| **Baby** (6) | · | · | · | **5** | · | 1 | · | 83.3% |
| **Vehicle** (6) | · | · | · | · | **5** | · | 1 | 83.3% |
| **Voice** (6) | · | · | · | · | · | **6** | · | 100% |
<!-- eval:end -->

These are web recordings trimmed to the sound, not the app's microphone in a real room, and the set is small (6 or 7 per class). The whole-clip rule that Try a sound uses counts silent frames, so it scores lower than the live rule.

## Measured numbers

Every number here comes from a script or test in this repo, run on the development PC (Windows, WSL2). None is from a phone, a real room or a user test.

**Classification** (`bun run classify:report`, `tests/classify/clip-results.json`; Node, `@tensorflow/tfjs` 4.22.0 on the `cpu` backend, threshold 0.15). All 6 of 6 clips get their class; mean frame accuracy 0.7778 over 70 windows. Two pass narrowly: `knock-01` (6 knock windows, 5 silence between knocks) and `alarm-smoke-01` (5 alarm, 4 voice: there is quiet speech in the room after the alarm stops). Six clips are a regression check, not an accuracy figure. Details in `docs/yamnet.md`.

| Clip | Class | Windows | Frame accuracy | Top label |
|---|---|---|---|---|
| `doorbell-01` | `doorbell` | 6 | 1.0 | Doorbell |
| `knock-01` | `knock` | 11 | 0.5455 | Knock |
| `alarm-smoke-01` | `alarm` | 11 | 0.4545 | Smoke detector, smoke alarm |
| `baby-cry-01` | `baby` | 18 | 1.0 | Crying, sobbing |
| `vehicle-horn-01` | `vehicle` | 6 | 0.6667 | Vehicle horn, car horn, honking |
| `voice-speech-01` | `voice` | 18 | 1.0 | Speech |

**Direction** (`bun run bearing:report`, `docs/bearing.md`). 244 seeded synthetic cases, 0 miss their rule. At 48 kHz with an assumed 8 cm microphone spacing: white noise at 20 dB SNR, mean error 0.23°, worst 0.95°; at 0 dB SNR, mean 0.43°, worst 1.03°. A clap-like set of 1008 windows at 10 dB: 99.90% within 4°, worst 4.47°. Pure tones are the weak spot (worst 21° at 0 dB, reported at low confidence). These are synthetic signals, not rooms.

**Latency** (`e2e/latency.spec.ts`, headless Chromium, TF.js `wasm` backend): onset to output median **131 ms** for Try a sound on the 6.3 s knock clip (whole-clip processing, 11 windows), and **12.7 ms** for listening on a fake microphone. See [Latency](#latency) for what is and is not counted.

**Tests**: 1641 Vitest unit and property tests in 153 files, and 229 Playwright end-to-end tests in Chromium (some against the production build: offline, and the relay under vite preview; one with two browser contexts as a station and a phone), all passing when this was written. `tests/readme.test.ts` checks this README against the code: the seven classes, the commands, the credits for every clip and the files under `.kiro`.

**Size**: the YAMNet model is about 16 MB; the service worker caches about 18 MB in all at the first visit.

## The station

### Install and offline

The station is an installable web app. A production build (`bun run build`) writes a service worker, `dist/sw.js`, that caches the pages, the scripts, the YAMNet model and the sample clips at the first visit. After that one online visit the station opens, classifies and listens with no network, and the title block says "Works offline after the first visit." Your browser's install or "Add to Home Screen" option installs it. The dev server never registers the worker, so offline only works from a production build. For the same reason the offline test (`e2e/offline.spec.ts`) runs against the production build on port 5288, and `tests/pwa/build.test.ts` checks `dist/sw.js` after `bun run build` (it is skipped with a message when `dist/` is missing).

### Onboarding

Nothing covers the station on a first visit. One line under the title says "New here? Play the demo, or press Start listening to use your microphone." with a **How it works** button and a close button. How it works opens a short three-step intro: what Banshee Band does, that it is an aid and not a safety device, an Allow microphone button that runs the normal Start listening (the sample clips still work if the microphone is blocked or missing), and where alerts buzz (phone, screen or the DIY wristband). Closing the line or the intro sets the flag `banshee-band.onboarded.v1` in `localStorage`, so it does not come back; Settings has "Show intro again".

### Settings

The Settings pill in the station header opens a sheet: switch each sound class on or off, set how loud it must be to alert (−80 to −10 dB, default −50 dB), and choose where the buzz goes (phone vibration, screen only or the wristband). Changes apply at once, in Try a sound and while listening, and are saved in this browser's `localStorage` only.

### Wristband

The wristband is an ESP32 with two vibration motors, one on each side of the wrist. Press **Connect band** in Settings (under Buzz on) or on the band simulator page and pick the band in the browser's chooser; from then on each alert is sent to it as a short byte frame, and it buzzes the pattern stronger on the side the sound came from. The band only plays what it is sent; it does not listen or store anything. If it drops, the screen takes over at once.

The link uses Web Bluetooth, so it works in Chrome and Edge only. Safari and Firefox do not have it; there the Wristband option is disabled and the phone or the screen is used instead.

Parts, wiring, flashing and the byte protocol are in [firmware/README.md](firmware/README.md). **Honest note: the firmware compiles, not flashed.** `bun run firmware:build` compiles the sketch for the ESP32 with arduino-cli and the esp32 core 3.3.13 with no errors and no warnings (1.12 MB of flash, 85%; [firmware/BUILD.md](firmware/BUILD.md)), but no ESP32 was used in this build, so it has never run on a real band. The browser side is tested against a mocked `navigator.bluetooth`, and a test checks that the sketch uses the same constants as `src/band/protocol.ts`.

The design system lives in `design/DESIGN.md` and `src/ui/tokens.css`.

## Accessibility

The people this is for are Deaf and hard of hearing, so accessibility is checked on every run of the end-to-end tests. `e2e/a11y.spec.ts` checks:

- an axe audit (`@axe-core/playwright`, the `wcag2a`, `wcag2aa` and `wcag21aa` rules, none turned off) of the station empty, the station with events, ghosts and the pipeline card, the Settings sheet, each of the three intro steps, `band.html` and `styleguide.html`, in Day and in Night. A violation fails the test. In Night the page is checked a second time with the background glow flattened to its brightest colour, because axe cannot measure text over a gradient;
- the keyboard: the Tab order of the station, a visible focus ring on every stop, Tab and Shift+Tab staying inside the Settings sheet and the intro, Escape closing them and returning the focus, Start listening with Enter and Space, a Settings switch with Space and a loudness slider with the arrow keys;
- reduced motion: with `prefers-reduced-motion: reduce`, no animation or transition on the ghost field, the status pills, the Settings sheet or the intro;
- announcements: each new sound is said once, politely, by the Latest alert, with its class, side and urgency in words, and nothing on the station or `band.html` is `assertive` or `role="alert"`.

`bun run hooks:colour` checks that no state is told apart by colour alone. Run everything with `bun run e2e`, or only these checks with `bunx playwright test e2e/a11y.spec.ts`.

Limits, honestly: axe finds only part of the WCAG problems, and a passing audit is not a claim of WCAG conformance or of any certification. There has been no testing with screen-reader users yet, and no testing with Deaf or hard-of-hearing users. The ghosts are drawn on a canvas, so axe checks only the canvas's name; a screen reader gets them through the "Recent:" list and the canvas label instead.

## Latency

The pipeline card shows **Onset to output**: the measured time from the start of a sound to the moment its vibration pattern is handed to the outputs. It is read from `performance.now()` in the page, not estimated.

Measured with `e2e/latency.spec.ts` (Knock, one test at a time, `--repeat-each=5 --workers=1`) in headless Chromium from Playwright, dev server, on the development PC under WSL2; TensorFlow.js reported the `wasm` backend (SIMD), which the station uses since the ghost-first work:

| Path | Five runs (ms) | Median |
|---|---|---|
| Try a sound, `knock-01.wav` (6.3 s clip) | 130.1, 131, 136.9, 131.4, 138.1 | 131 ms |
| Listening, fake microphone playing the same clip | 13.1, 12.2, 12.5, 12.9, 12.7 | 12.7 ms |

On the WebGL backend the same tests read 814 ms and 70 ms, and Chromium logged a "GPU stall due to ReadPixels" warning for the score read-back; WASM removed both. A phone will differ.

What onset means:

- **Try a sound**: the start of the run, right after the chip press once the model is loaded. It counts fetching the clip and classifying every 0.975 s window of it (11 for this clip), then the side, the pattern and the output. The clip is processed faster than real time, so this is processing time on a whole clip, not a live delay. The one-time model load on the first press is not counted.
- **Listening**: the moment a 0.975 s microphone window reaches the page, which is the end of that window. It counts any wait behind a classification still running, then classify, side, pattern and output.

Output is the moment the last output's `play()` returned: the band simulator and phone vibration start then; for the wristband the frame has been queued for the Bluetooth write.

Not counted: the model load; the microphone, operating system and Web Audio buffering before a window reaches the page; the time the sound sat inside its window before the window ended (up to 0.975 s); the screen paint; the Bluetooth radio time and the motor spin-up. When nothing buzzed (the sound was muted in Settings or has no pattern) the card says so and shows no number.

## MCP server

`banshee-log` lets an agent such as Kiro or Claude Code ask what was heard and try a sound, offline, with no key. It runs with Bun over stdio (`mcp/banshee-log.ts`, built on `@modelcontextprotocol/sdk` with zod input schemas).

**The log.** The station is a browser app: it saves only its settings and never writes events to disk. So the server reads its own local log, a JSONL file at `BANSHEE_LOG`, by default `.banshee/events.jsonl` in the folder it runs from (gitignored). Each line is one event in the same shape as `src/events` (class, label, confidence, bearing, bearing source, loudness, urgency, with `t` in epoch ms), plus the `clip` and `side` it came from. Lines that are not valid events are skipped and counted. `bun run log:seed` fills it from the sample clips; `replay_clip` with `append: true` adds one event. The log holds event data only, never audio.

| Tool | What it does |
|---|---|
| `recent_events` | Newest events first. Optional `limit` (1 to 100, default 10), `class` (knock, doorbell, alarm, baby, vehicle, voice, other) and `since` (epoch ms). |
| `event_stats` | Counts per class, urgency and bearing source, mean confidence per class, first and last time and the loudest event. Optional `since`. |
| `replay_clip` | Runs a sample clip (`knock-01`, `doorbell-01`, `alarm-smoke-01`, `baby-cry-01`, `vehicle-horn-01`, `voice-speech-01`) through the same code as Try a sound: YAMNet on the TensorFlow.js CPU backend, the GCC-PHAT side estimate on a simulated stereo pair for `side` (left, centre or right), and the haptic engine. Returns the event, the pattern it would buzz, the bearing and the stage times. Nothing buzzes. The first call loads the model (a few seconds). `append: true` also writes the event to the log. |

Bad input (a `limit` of 0, an unknown class, an unknown clip) comes back as an error result, not a crash; an unknown clip lists the known ones.

Run it with `bun run mcp:banshee-log`. It is registered for Kiro in `.kiro/settings/mcp.json` (`recent_events` and `event_stats` auto-approved; `replay_clip` asks, because it can write), so opening this repo in Kiro should start it. To add it to another client, use the command `bun` with the arguments `run mcp:banshee-log`, run from the repo root, and set `BANSHEE_LOG` to point at another log file if you like.

`tests/mcp/banshee-log.test.ts` spawns the server over stdio and calls every tool, including the bad-input cases; `tests/mcp/log.test.ts` covers the log file itself.

## Built with Kiro

**25 Kiro specs cover every feature** (requirements in WHEN/SHALL form, a design, tasks that name the test proving each one; all written by kiro-cli; for most features before the code, and the order table below says where not). Kiro's custom agent built eight of the features end to end; by `git blame`, its build commits hold 13.0% of today's code and test lines (the share table below). Claude Code wrote the rest from the specs.

**Latest Kiro builds** (each by the custom agent, end to end: its own spec, failing tests, then code; transcripts unedited, its hooks logging to [hook-log.txt](docs/kiro-runs/hook-log.txt)):

- **Phone preview** (`phone-preview`, [phone-preview-build.txt](docs/kiro-runs/phone-preview-build.txt)): a large phone beside the ghost field on desktop that shows what the band does for each alert: the arrow, the ghost, the buzz as ticks with a playhead, the edge flash and the full-screen urgent state. "Phone preview (simulated)" unless a phone is paired.
- **Demo autoplay** (`demo-autoplay`, [demo-autoplay-build.txt](docs/kiro-runs/demo-autoplay-build.txt)): on a first visit the demo plays by itself once the model is ready, with a Stop demo pill; not under reduced motion, not after an interaction or with a paired phone; the loading button shows the download progress and queues a press.
- **Sound diary** (`sound-diary`, [sound-diary-build.txt](docs/kiro-runs/sound-diary-build.txt)): today's alerts by sound and side, kept in this browser.

**Kiro, plainly:**

- **Which Kiro:** the CLI, `kiro-cli` 2.33.0, in a terminal, non-interactive (`kiro-cli chat --no-interactive`). The Kiro IDE was not used to build this. **Kiro powers:** not used.
- **Specs and steering:** every file under `.kiro/` was written by kiro-cli (the transcripts below).
- **Custom agent:** `.kiro/agents/banshee-builder.json` (below) built the later features end to end. Its allow and deny lists are guard rails for an agent on the developer's own machine, **not a sandbox**: `bun run test` runs whatever test code is in the repo.
- **Hooks, two kinds:** the four `.kiro/hooks/*.kiro.hook` files are Kiro IDE hooks that fire when a file is saved in the IDE; they never fired, because the build ran in the CLI. The same four checks ran in the CLI as `bun run hooks:patterns`, `hooks:spec-tests`, `hooks:colour` and `hooks:fixtures`, by hand ([hooks.txt](docs/kiro-runs/hooks.txt)) and in the unit suite (`tests/scripts/hooks/`). The custom agent has CLI hooks of its own (userPromptSubmit, postToolUse, stop; agentSpawn is configured but did not fire in non-interactive runs) that only append a timestamp, the hook name and `git diff --stat | tail -1` to [hook-log.txt](docs/kiro-runs/hook-log.txt), with git and coreutils only, never repo code.
- **Property-based testing:** yes, with fast-check, in 39 test files: `tests/bearing`, `tests/haptics`, `tests/ghosts`, `tests/relay`, `tests/station`, `tests/band`, `tests/audio`, `tests/events`, `tests/pwa`, `tests/ui`, `tests/clips` and `tests/classify`.
- **MCP:** our `banshee-log` server, called by kiro-cli ([mcp-banshee-log.txt](docs/kiro-runs/mcp-banshee-log.txt)).

**Who built what.** Kiro built eight features end to end (spec, failing tests, code); Claude Code (Anthropic's Claude) built everything else from the specs and reviewed and fixed Kiro's work.

| Feature | Built by | Kiro build commit | Run |
|---|---|---|---|
| Level-difference side cue (`loudness-side`) | Kiro | `c1b57df` | [loudness-side-build.txt](docs/kiro-runs/loudness-side-build.txt) |
| Phone page layout and full-screen urgent alert (phone-band Requirement 18) | Kiro | `572eb8f` | [phone-layout-build.txt](docs/kiro-runs/phone-layout-build.txt) |
| Left, centre and right lanes (`ghost-axis`) | Kiro | `06d2fe0` | [ghost-axis-build.txt](docs/kiro-runs/ghost-axis-build.txt) |
| Model preload, loading state, hero field (`fast-hero`) | Kiro | `b3cad1a` | [fast-hero-build.txt](docs/kiro-runs/fast-hero-build.txt) |
| Station polish: preview dialog, empty states, motor cards, side note, lane captions (`station-polish`) | Kiro | `ab9b75a`, `44ba5e1` | [polish-a-build.txt](docs/kiro-runs/polish-a-build.txt), [polish-b-build.txt](docs/kiro-runs/polish-b-build.txt) |
| Sound diary: today's alerts by sound and side, kept on this device (`sound-diary`) | Kiro | `08dcf23` | [sound-diary-build.txt](docs/kiro-runs/sound-diary-build.txt) |
| Phone preview beside the ghost field (`phone-preview`) | Kiro | `9b789cf` | [phone-preview-build.txt](docs/kiro-runs/phone-preview-build.txt) |
| Demo autoplay on a first visit, Stop demo, loading progress (`demo-autoplay`) | Kiro | `03aa79e` | [demo-autoplay-build.txt](docs/kiro-runs/demo-autoplay-build.txt) |
| Every file under `.kiro/` (25 specs, 7 steering files, 4 IDE hooks, the agent) | Kiro | many | all of [docs/kiro-runs/](docs/kiro-runs/) |
| Everything else: audio capture, YAMNet wiring, GCC-PHAT, haptic engine, ghost renderer, relay and QR encoder, band simulator, BLE and firmware, MCP server, PWA, evaluation, docs; and in the later rounds the ghost drift, bigger phone ghosts and the Magic UI pass | Claude Code | | |

Kiro's share in lines, measured with `git blame` on the current files (`.ts` and `.css`) against the nine Kiro build commits above, on 2026-12-03:

| Part | Lines from Kiro's build commits | All lines | Kiro's share |
|---|---|---|---|
| `src/` | 1,755 | 16,719 | 10.5% |
| `tests/` | 2,276 | 17,599 | 12.9% |
| `e2e/` | 1,220 | 6,059 | 20.1% |
| **Total** | **5,251** | **40,377** | **13.0%** |

A lower bound: lines Kiro wrote that we later changed count as ours, and one mixed commit (`c4b60ab`, review fixes on top of the first polish run) counts as ours too. The `.kiro/` files (all Kiro) are not in these numbers.


**Proof, unedited:** every recent `kiro-cli` run is saved as it came out, with its command, version, exit code, stdout and the tool calls on stderr, in [docs/kiro-runs/](docs/kiro-runs/):

| Run | What Kiro did |
|---|---|
| [f23-spec.txt](docs/kiro-runs/f23-spec.txt) | wrote the `ghost-first` spec (requirements, design, tasks); see the order table below for how it lined up with the code |
| [f24-spec.txt](docs/kiro-runs/f24-spec.txt) | wrote the `phone-band` spec, including the QR encoder and relay rules |
| [mcp-banshee-log.txt](docs/kiro-runs/mcp-banshee-log.txt) | called the project's MCP server: `@banshee-log/event_stats`, `recent_events` and `replay_clip` twice, and reported the per-class numbers it got back |
| [sync-steering.txt](docs/kiro-runs/sync-steering.txt) | updated `structure.md`, `tech.md`, `pattern-language.md` and both specs after the build and a security review |
| [loudness-side-build.txt](docs/kiro-runs/loudness-side-build.txt) | **wrote code, not just a spec**: the `loudness-side` spec, then its failing tests, then the code (`src/station/stereo.ts`, `src/haptics/side.ts`), ran the tests green and ticked the tasks, with shell access (`--trust-tools=fs_read,fs_write,execute_bash`). Committed unchanged as `c1b57df` |
| [sync-round1.txt](docs/kiro-runs/sync-round1.txt), [phone-band-task17.txt](docs/kiro-runs/phone-band-task17.txt), [ghost-first-task12.txt](docs/kiro-runs/ghost-first-task12.txt) | brought the specs and steering in line with the first jury fix round (urgent ghost sizes, the wrist strip, hosting over HTTPS), then added the tasks that name the tests for the new requirements, checking itself with `bun run hooks:spec-tests` |
| [agent-create.txt](docs/kiro-runs/agent-create.txt), [agent-fix.txt](docs/kiro-runs/agent-fix.txt), [agent-fix2.txt](docs/kiro-runs/agent-fix2.txt), [agent-harden.txt](docs/kiro-runs/agent-harden.txt) | wrote the custom agent `.kiro/agents/banshee-builder.json`, then tightened it twice, the last time after a security review: exact test commands only, no shell reads, no git |
| [agent-smoke-1.txt](docs/kiro-runs/agent-smoke-1.txt) .. [agent-smoke-4.txt](docs/kiro-runs/agent-smoke-4.txt) | the agent checking its own permissions: the first two show a refused call cancelling the rest of its batch; the fourth, on the final config, shows the three test commands allowed and `; echo`, `cat`, `git` and `bun test --version` refused |
| [phone-layout-build.txt](docs/kiro-runs/phone-layout-build.txt) | **the agent built a feature**: phone-band Requirement 18 (arrow inside the card, centred ghost, one card height, the full-screen urgent alert with Got it), the new tokens and contrast rows, the unit tests and `e2e/phone-layout.spec.ts`, then the code. Its browser test passed on the first run by the reviewer |
| [ghost-axis-build.txt](docs/kiro-runs/ghost-axis-build.txt) | **the agent built a feature**: the `ghost-axis` spec, then failing tests (24 red), then the code: left, centre and right lanes on a straight axis instead of sonar rings, rings clamped inside the canvas, short class names in the captions. Its e2e changes passed on the first run by the reviewer |
| [sync-round2.txt](docs/kiro-runs/sync-round2.txt) | brought the specs and steering in line with the rest of the second fix round (the pair overlay and phone preview, the one-channel microphone note, the Render blueprint, the new header pill words) |
| [fast-hero-build.txt](docs/kiro-runs/fast-hero-build.txt) | **the agent built a feature**: the `fast-hero` spec, tests and code: the model loads as the page opens with an honest "Loading the listener…" state, bigger ghosts and less copy above the fold. The reviewer raised the canvas floor (584, then 576 px) so a 140 px urgent ghost fits, and moved the phone intro test to Settings |
| [agent-hooks.txt](docs/kiro-runs/agent-hooks.txt), [agent-smoke-5.txt](docs/kiro-runs/agent-smoke-5.txt) | added the agent's logging hooks and the wider deny list (package.json, test configs, scripts, fixtures, .github, its own config), then checked them: writes to `scripts/`, `vitest.config.ts.probe` and `e2e/fixtures.ts` and `bun run test -- --help` refused |
| [polish-a-build.txt](docs/kiro-runs/polish-a-build.txt), [polish-b-build.txt](docs/kiro-runs/polish-b-build.txt) | **the agent built** the `station-polish` spec in two runs with its hooks logging: the phone preview dialog, the steady offline line, empty pipeline and alerts states, motor cards that say Off and Peak, the side note only when relevant, the demo giving the side picker back, phone captions inside their lanes, the edge flash clear of the toggle. Review fixes: the preview's Close takes the focus, the offline note sits on the eyebrow line, demo clips are fetched ahead, the one-channel test moved to its own file |
| [sound-diary-build.txt](docs/kiro-runs/sound-diary-build.txt) | **the agent built a feature**: the `sound-diary` spec, tests and code (its log notes it never saw the tests fail first): today's alerts by sound and side, kept in this browser only, with a timeline and Clear diary. Its browser tests passed on the reviewer's first run |
| [sync-round5.txt](docs/kiro-runs/sync-round5.txt) | listed the new files (diary, demo-view, motor-view, side-note, phone mirror, drift, number ticker, magic.css) in `structure.md` |
| [hooks.txt](docs/kiro-runs/hooks.txt) | not a Kiro run: each agent hook's configured command run by hand (`bun run kiro:hooks`), all four exit 0 |

**Spec and code, in the order they happened** (times UTC; the run times are in each transcript's header, the commit times in `git log`). Honest ordering: not every spec came strictly before its first line of code.

| Spec | kiro-cli run | Spec committed | Code commits | Order |
|---|---|---|---|---|
| `ghost-first` (F23) | 2026-11-30 22:46-22:52 | `847a9d3` 22:57 | `a560540` (WASM backend) and `1ae1628` (demo and ripple math) 22:57, then `c6448bf` 23:20 | The WASM test and backend change were written while kiro-cli was still writing the spec, and those two code commits landed a moment before the spec commit. The rest of the feature (`c6448bf`: hint, demo button, layout) was built from the spec. `4984c5a` ("ghost field first", 2026-11-30 01:12) is the earlier F22 change from the `listening-station` spec (Requirement 19), not this one |
| `phone-band` (F24) | 2026-11-30 22:52-23:01 | `6c27cc1` 23:21 | `e816a08` 23:21, then `a8446db` .. `6fe9169` | First drafts of the relay protocol and hub were written during the run and then rewritten to the spec's API; the code was committed after the spec |
| `loudness-side` | 2026-12-01 00:36-00:38 | `c1b57df` 00:38 | `c1b57df` (the same commit) | kiro-cli wrote the spec, the tests and the code itself; nothing was edited by hand |
| `sync-steering` | 2026-11-30 23:38-23:43 | `1f58a08` 23:43 | none | Steering and specs updated after the code, to match it |
| `phone-band` Requirement 18 | 2026-12-01 12:32-12:41 | `572eb8f` | `572eb8f` (the same commit) | The builder agent wrote the requirement, the tests and the code in one run; the reviewer only raised the e2e servers' room cap (`29e6e41`), because the new parallel tests all pair from 127.0.0.1 |
| `ghost-axis` | 2026-12-01 12:44-12:55 | `06d2fe0` | `06d2fe0` (the same commit) | The builder agent wrote the spec, the tests and the code; nothing was edited by hand |

**Other AI tools.** Kiro (`kiro-cli`) wrote every file under `.kiro/` and eight features end to end, spec, tests and code (the table above). Most of the rest of the code, tests, docs and screenshots was written by Claude Code (Anthropic's Claude models) working from those specs, which also found and trimmed the evaluation clips; `cursor-agent` fetched the design reference shots (not in the repo). Claude Code's own settings (`.claude/`) stay out of the repo because they hold this machine's paths, not project code.

`bun run kiro:run <name> <prompt file> [tools]` makes a new one the same way.

Kiro was used as the spec-and-steering author for the whole build, through `kiro-cli` in a terminal (`kiro-cli chat --no-interactive --trust-tools=fs_read,fs_write "<prompt>"`). The files under `.kiro/` were written by `kiro-cli` from prompts that pointed it at the code and the measured results, and its output was committed as it came out. The code was then built against those specs, one feature at a time, each with a failing test first. Kiro was asked again whenever the code taught us something the spec did not know, for example the measured YAMNet threshold, the ghost eyes, the latency arithmetic slip, or the stale Risks list of the YAMNet design.

**Steering** (`.kiro/steering/`):

| File | Included | What it holds |
|---|---|---|
| `product.md` | always | users, the problem, core flows, the local log and MCP, what it is not |
| `tech.md` | always | the stack, constraints and commands |
| `structure.md` | always | every folder and file with its job, and the import rules between modules (checked by boundary tests) |
| `accessibility.md` | always | the accessibility rules every screen follows |
| `privacy.md` | always | audio never leaves the device, no network in the audio path, no analytics, what may be logged |
| `pattern-language.md` | on `src/haptics/**` | the vibration pattern language: pulse and gap limits, rhythm per class, intensity for urgency and side |
| `halloween-style.md` | on `src/ghosts/**`, `src/ui/**` | spooky but readable: ghost mapping, tokens, contrast, motion |

**Specs** (one folder per feature in `.kiro/specs/`, each with `requirements.md` in WHEN/SHALL form, `design.md` and `tasks.md`), in the order they were written: `design-system`, `integration-event-contract`, `audio-capture`, `yamnet-classification`, `gcc-phat-bearing`, `haptic-priority-engine`, `haptic-outputs`, `ghost-renderer`, `listening-station`, `listening-live`, `settings`, `band-ble-protocol`, `latency`, `banshee-log-mcp`, `onboarding`, `accessibility`, `ghost-first`, `phone-band`, `loudness-side`, `ghost-axis`, `fast-hero`, `station-polish`, `sound-diary`, `phone-preview` and `demo-autoplay` (these seven, plus phone-band Requirement 18, are the features kiro-cli carried out end to end: spec, tests and code). Each task names the test file that proves it, and `bun run hooks:spec-tests` keeps that true.

**Hooks**: four agent hooks in `.kiro/hooks/`: `pattern-distinctiveness.kiro.hook`, `spec-requirement-tests.kiro.hook`, `no-colour-only-alerts.kiro.hook` and `regenerate-fixtures.kiro.hook` (see [Kiro hooks](#kiro-hooks)).

**MCP**: the `banshee-log` server above, registered in `.kiro/settings/mcp.json`, and called by `kiro-cli` in [docs/kiro-runs/mcp-banshee-log.txt](docs/kiro-runs/mcp-banshee-log.txt).

**Custom agent**: `.kiro/agents/banshee-builder.json`, written by `kiro-cli` and run with `bun run kiro:run <name> <prompt> agent:banshee-builder` (`kiro-cli chat --no-interactive --agent banshee-builder`). It runs locally on the developer's machine. It loads the steering and this README, works spec first and test first, may write only under `src/`, `tests/`, `e2e/`, `.kiro/specs/`, `design/` and `public/`, and may run exactly three commands: `bun run test`, `bun run typecheck` and `bun run hooks:spec-tests` (no other shell command, no git, no servers). Its file reads go through Kiro's own read, grep and glob tools. The permission checks are saved too: [agent-smoke-4.txt](docs/kiro-runs/agent-smoke-4.txt) shows those three allowed and `; echo`, `cat`, `git` and `bun test --version` refused.

**Honest limits**: the hooks have not been tried inside the Kiro IDE itself. Each hook runs one of the four hook scripts above, and those scripts are tested on their own (`tests/scripts/hooks/`) and their commands were run by hand ([hooks.txt](docs/kiro-runs/hooks.txt)), but the IDE's on-save triggers were not exercised. The MCP server was called by `kiro-cli` (above), not from the IDE. The specs and steering were written through `kiro-cli`, not the IDE's spec panel.

## Kiro hooks

Four agent hooks in `.kiro/hooks/` run a check when a matching file is saved in Kiro. Each one runs a bun script through `package.json`, so you can run the same check by hand. A script prints every problem it finds and exits 1 when there is one.

| Hook | Runs on save of | Command | What it checks |
|---|---|---|---|
| Pattern distinctiveness on save | `src/haptics/patterns.json`, `patterns.ts`, `distinct.ts` | `bun run hooks:patterns` | Every vibration pattern keeps the pattern language limits, and no two patterns feel too alike (`checkDistinctiveness`). Takes an optional file path. |
| Every spec requirement has a test | spec `requirements.md` and `tasks.md`, `scripts/hooks/spec-gaps.json`, test files | `bun run hooks:spec-tests` | Every `### Requirement N` of each spec in `.kiro/specs/` is listed by a task that names a test file that exists. The 10 known gaps (review steps, gate commands, mutation scripts) are listed with their reasons in `scripts/hooks/spec-gaps.json`. A known gap that later gets a test also fails the check, so the list stays accurate. |
| No colour-only alerts | `src/station/status.ts`, `listen-status.ts`, `src/ghosts/constants.ts`, `src/band/labels.ts`, `connect.ts`, `connect.css` | `bun run hooks:colour` | The station pill, the Listen pill, the ghost urgencies and the wristband row never tell two states apart by colour alone. Each state has a word, and two states with different colours also differ in word and, where they have one, in shape. |
| Regenerate fixtures | `public/clips/*.wav`, `public/clips/manifest.json`, `src/classify/*.ts`, `src/bearing/*.ts` | `bun run hooks:fixtures` | Reruns `classify:report`, `bearing:report` and `log:seed` in order, and stops at the first one that fails. |

The scripts are in `scripts/hooks/` and their tests are in `tests/scripts/hooks/`.

## Stack

TypeScript (strict), Vite, Web Audio API with an AudioWorklet, TensorFlow.js 4.22.0 with YAMNet, a GCC-PHAT module written here (own FFT, no DSP library), canvas 2D for the ghosts, Web Bluetooth, a service worker, an ESP32 Arduino sketch (compiles, never flashed, see above), an MCP server on Bun over stdio, Vitest with fast-check, Playwright with axe-core.

## Credits and licences

- **YAMNet** model by Google, TensorFlow.js graph model from Kaggle Models (`google/yamnet/tfJs/tfjs/1`), unmodified: Apache License 2.0. `yamnet_class_map.csv` from `tensorflow/models`: Apache License 2.0. See `public/models/yamnet/LICENSE.txt`.
- **AudioSet class names** (the display names and ids in the class map, from the AudioSet ontology by Google): CC BY-SA 4.0, https://creativecommons.org/licenses/by-sa/4.0/.
- **TensorFlow.js** (`@tensorflow/tfjs`) by Google: Apache License 2.0.
- **Magic UI** (magicui.design) by Dillion Verma and contributors: MIT License. The border beam, blur fade, ripple, shine border and number ticker effects are ideas from its components, re-written by hand in plain CSS and TypeScript (`src/ui/magic.css`, `src/ui/number-ticker.ts`); no Magic UI code or package is included.
- **Sample clips** in `public/clips/`, each converted to 16 kHz mono 16-bit WAV (sources, links and cuts in `public/clips/LICENSE.txt`):

| File | Source | Author | Licence |
|---|---|---|---|
| `doorbell-01.wav` | Wikimedia Commons | Amada44 | CC0 1.0 |
| `knock-01.wav` | Freesound 426736 | SamuelGremaud | CC0 1.0 |
| `alarm-smoke-01.wav` | Freesound 136482 | erihamster | CC0 1.0 |
| `baby-cry-01.wav` | Wikimedia Commons | the_yura | CC0 1.0 |
| `vehicle-horn-01.wav` | Wikimedia Commons | 15HPanska_Ruttner_Jan | CC0 1.0 |
| `voice-speech-01.wav` | LibriVox, US Historical Documents (Gettysburg Address) | Michael Scherer (LibriVox volunteer reader) | Public domain: LibriVox readers donate their recordings to the public domain (librivox.org/pages/public-domain), and the text (Lincoln, 1863) is public domain everywhere. LibriVox's "Public Domain in the USA" caveat is about the copyright of the books it reads, which does not apply here |

- Other libraries (`@modelcontextprotocol/sdk`, zod, Vite, Vitest, fast-check, Playwright, axe-core) are used under their own licences, as installed by `bun install`.

## License

The code is MIT, see LICENSE. The model, the class names and the clips keep the licences above.
