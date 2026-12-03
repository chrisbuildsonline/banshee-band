# Banshee Band: Devpost write-up

The text for the Devpost form. Every number comes from the README, which names the script or test behind it; `tests/writeup.test.ts` fails if one drifts.

**Category:** Frankenstein. **Bonus:** Best Ghost of Kiroween Past (registered for Kiroween 2025).

## Inspiration

Someone knocks on your front door. You don't hear it. The WHO counts 430 million people with disabling hearing loss, and over 700 million by 2050 ([WHO fact sheet, 2026](https://www.who.int/news-room/fact-sheets/detail/deafness-and-hearing-loss)). For them the doorbell, a baby crying next door or a car horn behind them is easy to miss.

In Irish folklore the banshee's wail warns of what is coming. Banshee Band is a banshee you feel instead of hear: the knock becomes a buzz on your phone (or, with the DIY band, your wrist) and a ghost on your screen that points at the door.

Apple's Sound Recognition and Android's Sound Notifications already name a sound and send a notification. Neither tells you where it came from. Banshee Band adds the side (from two microphones), a ghost you read at a glance, and a rhythm per sound that buzzes that side.

## What it does

The listening station runs in the browser. It hears through the microphone, names the sound with Google's YAMNet model (knock, doorbell, alarm, baby, vehicle, voice), works out the side, and tells you three ways at once:

- **A ghost** in a left, centre or right lane: its shape is the sound, its size and colour are how urgent.
- **A buzz**: a rhythm per sound, stronger on its side, on the on-screen wrist strip, the band simulator, an ESP32 wristband over Web Bluetooth, or **your own phone**.
- **Words**: "Knock, left, medium", for screen readers too.

**Your phone is the band.** Pair a phone with the QR code and tap Wear the band: each alert buzzes it (one tick for left, two for right, then the rhythm) and shows the ghost with an arrow to the side; an urgent sound fills the screen until you tap Got it. No phone at hand? The station previews the phone page in a dialog.

No microphone? **Play the demo** drops a knock on the left, a doorbell on the right and a baby crying in the centre through the real pipeline. Audio never leaves the device.

## How we built it

Web Audio and an AudioWorklet capture stereo audio; YAMNet runs through TensorFlow.js on WebAssembly, loaded as the page opens. Our own GCC-PHAT direction finder (own FFT) gives the side from the time difference between the two channels, with the level difference as a fallback. A haptic engine turns class, side and loudness into a pattern. The ghosts are drawn on a 2D canvas; the motion ideas come from Magic UI, ported to plain CSS and TypeScript and still under reduced motion. The phone band is Server-Sent Events on the app's own server, with a QR encoder we wrote.

**25 Kiro specs cover every feature**, and Kiro's own agent built eight of them end to end; by `git blame` its build commits hold 13.0% of today's code and test lines. The details, plainly:

- **Which Kiro:** kiro-cli 2.33.0 in a terminal. The Kiro IDE was not used. **Kiro powers:** not used.
- **Specs:** 25 specs (WHEN/SHALL requirements, design, tasks that name their tests), 7 steering files, all written by kiro-cli.
- **Custom agent:** `banshee-builder` may write only code, tests and specs, and run only `bun run test`, `bun run typecheck` and `bun run hooks:spec-tests`. Its own hooks (agentSpawn, userPromptSubmit, postToolUse, stop) only append a line to `docs/kiro-runs/hook-log.txt`. The allow and deny lists are guard rails, not a sandbox.
- **Features Kiro built end to end** (spec, failing tests, code): the level-difference side, the phone page's layout and urgent screen, the left-right lanes, the model preload and hero field, the station polish, the sound diary (written spec and tests first, though its log notes the tests were never seen failing before the code), the phone preview beside the ghost field, and the demo that plays by itself on a first visit. Every run is saved unedited in `docs/kiro-runs/`.
- **IDE hooks:** the four `.kiro/hooks` files are IDE save hooks and never fired; the same four checks ran in the CLI as `bun run hooks:*` and in the unit tests.
- **MCP:** Kiro called our `banshee-log` server's three tools.
- **Property-based testing:** yes, fast-check, in 39 test files (bearing, haptics, ghosts, relay, station and more).

Who built what: Kiro built those eight features and every `.kiro/` file; Claude Code (Anthropic's Claude) wrote the rest from the specs, reviewed Kiro's work and ran the browser tests. By `git blame`, Kiro's build commits hold 13.0% of today's code and test lines (5,251 of 40,377; the README's table splits it by part).

## Challenges

Stitching pieces never meant to meet: a model that wants 16 kHz mono windows, a direction finder that needs two aligned channels, Bluetooth timing, and graphics that must stay readable. Many laptops give the same signal on both channels, so the app says so once and shows "side unknown" instead of guessing. A phone has one motor, so its side is a count of ticks.

**The numbers, all measured** (development PC, headless Chromium where it is a browser):

| What | Result |
|---|---|
| Held-out recordings, 37 CC0 and public-domain clips | 30 of 37 heard right with the live rule (81.1%), 19 of 37 when the whole clip must win |
| Demo clips (a regression check, not an accuracy figure) | 6 of 6, mean frame accuracy 0.7778 over 70 windows |
| Direction finder, seeded synthetic cases | 244 cases, mean error 0.23° on white noise at 20 dB SNR |
| Onset to output, TensorFlow.js on WASM | 131 ms for a 6.3 s clip, 12.7 ms per live window |
| Firmware | compiles for the ESP32 with no errors (85% of flash) |
| Tests | 1641 unit and property tests, 229 Playwright end-to-end tests |

## Accomplishments

One pipeline from microphone to wrist with every stage and its time on screen. A phone becomes the band with no app. No state is told by colour alone (a test checks it), and the station, phone page and band page pass axe audits in Day and Night in the test suite.

## What we learned

Accessibility needs every state named in words before it is drawn: side unknown, a microphone that cannot tell sides, a phone that cannot vibrate. Writing them as requirements first kept them from being an afterthought.

## What's next

Testing with Deaf and hard-of-hearing people. The phone band on real phones. Flashing the ESP32 band. Direction measured in real rooms.

## Limits

- Banshee Band is an aid, not a safety device: it can miss a sound or name it wrongly. Keep certified alarms.
- Not yet tested with Deaf or hard-of-hearing people.
- The phone band is tested in Playwright with a stubbed `navigator.vibrate`, not yet on a real phone.
- We had no ESP32: the wristband firmware compiles, but has never been flashed.
- A mono microphone cannot tell sides; Try a sound simulates the second channel.
- The Kiro IDE hooks never fired (no IDE); the agent's agentSpawn hook did not fire in non-interactive runs either.
