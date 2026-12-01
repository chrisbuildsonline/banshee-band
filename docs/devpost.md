# Banshee Band: Devpost write-up

The text for the Devpost form. Every number comes from the README, which names the script or test behind it; `tests/writeup.test.ts` fails if one drifts.

## Inspiration

Someone knocks on your front door. You don't hear it. The WHO counts 430 million people with disabling hearing loss, and over 700 million by 2050 ([WHO fact sheet, 2026](https://www.who.int/news-room/fact-sheets/detail/deafness-and-hearing-loss)). For them that is an ordinary day: the doorbell, a baby crying next door, a car horn behind you. The world announces its urgent events in the one channel they cannot use.

In Irish folklore the banshee's wail warns of what is coming. Banshee Band is a banshee you feel instead of hear: the knock becomes a buzz on your wrist and a ghost on your screen that points at the door.

Apple's Sound Recognition and Android's Sound Notifications already name a sound and send a notification. Neither tells you where it came from. Banshee Band adds the side (from two microphones), a ghost you read at a glance, and a rhythm per sound on a band that buzzes that side.

## What it does

The listening station runs in the browser. It hears through the microphone, names the sound with Google's YAMNet model (knock, doorbell, alarm, baby, vehicle, voice), works out which side it came from, and tells you three ways at once:

- **A ghost** on a dark field: its shape is the sound, its place is the side, its size and colour are how urgent. An urgent sound is a big pink ghost with a pulsing halo; a knock is a small violet one on the left.
- **A buzz**: each sound has its own rhythm, stronger on the side it came from, on the on-screen wrist strip, the band simulator, an ESP32 wristband over Web Bluetooth, or **your own phone**.
- **Words**: "Knock, left, medium", for screen readers too.

**Your phone is the band.** Press Pair a phone, scan the QR code, tap Wear the band, and every alert buzzes the phone (one tick for left, two for right, then the sound's rhythm), shows the ghost with a big arrow to the side, and flashes that edge of the screen; an urgent sound takes over the whole screen until you tap Got it. A tiny relay on the app's own server carries it, with a random key per room; hosted over HTTPS it works from any network.

No microphone? **Play the demo** drops a knock on the left, a doorbell on the right and a baby crying in the centre through the real pipeline. Audio never leaves the device, and `docker run -p 4173:4173 banshee-band` serves it all with no key.

## How we built it

**Kiro tally:** 22 specs (requirements in WHEN/SHALL form, a design, tasks that each name the test proving them), 7 steering files, 4 agent hooks, our `banshee-log` MCP server (Kiro called all three of its tools), 13 property-based test files (fast-check) that the spec tasks name, and one custom Kiro agent, `banshee-builder`, which may write only code, tests and specs and run only the test commands. Kiro built three features end to end, spec first, then failing tests, then code: the level-difference side cue, the phone page's layout and full-screen urgent alert, and the ghost field's left-right lanes. Every run is saved unedited in `docs/kiro-runs/`.

Web Audio and an AudioWorklet capture stereo audio; YAMNet runs through TensorFlow.js on WebAssembly. A GCC-PHAT direction finder we wrote ourselves (own FFT, no DSP library) gives the side from the time difference between the two microphones, with the level difference as a fallback. A haptic engine turns class, side and loudness into a pattern. The ghosts are drawn on a 2D canvas with ripple rings, slow fog and drifting motes (Magic UI ideas ported to plain canvas and CSS), all still under reduced motion. The phone band is Server-Sent Events on the app's own server, with a QR encoder we wrote and check against an independent decoder.

Who built what: Kiro wrote every file under `.kiro/` and the three features above. Claude Code (Anthropic's Claude) wrote most of the other code and tests from the specs, reviewed Kiro's work and ran the browser tests. The README's table shows which spec came when relative to its code (two small commits beat their spec by minutes).

## Challenges

Stitching pieces never meant to meet: a model that wants 16 kHz mono windows, a direction finder that needs two aligned channels, Bluetooth timing, and graphics that must stay readable. Many laptops give the same signal on both channels, so the app says so once and shows "side unknown" instead of guessing. A phone has one motor, so its side is a count of ticks, not a direction.

**The numbers, all measured** (development PC, headless Chromium where it is a browser):

| What | Result |
|---|---|
| Held-out recordings, 37 CC0 and public-domain clips | 30 of 37 heard right with the live rule (81.1%), 19 of 37 when the whole clip must win |
| Demo clips (a regression check, not an accuracy figure) | 6 of 6, mean frame accuracy 0.7778 over 70 windows |
| Direction finder, seeded synthetic cases | 244 cases, mean error 0.23° on white noise at 20 dB SNR |
| Onset to output, TensorFlow.js on WASM | 131 ms for a 6.3 s clip, 12.7 ms per live window |
| Firmware | compiles for the ESP32 with no errors (85% of flash) |
| Tests | 1463 unit and property tests, 176 Playwright end-to-end tests |

## Accomplishments

One pipeline from microphone to wrist with every stage and its time on screen. A phone becomes the band in ten seconds, with no app. No state is told by colour alone (a Kiro hook checks it), and every screen passes axe audits in Day and Night.

## What we learned

Accessibility punishes guessing, so requirements came first and what the code taught us went back into the specs. Touch is a small language: a handful of rhythms is learnable, many are not.

## What's next

Testing with Deaf and hard-of-hearing people. The phone band on real phones. Flashing the ESP32 band. Direction measured in real rooms.

## Limits

- Banshee Band is an aid, not a safety device: it can miss a sound or name it wrongly. Keep certified alarms.
- Not yet tested with Deaf or hard-of-hearing people.
- The phone band is tested in Playwright with a stubbed `navigator.vibrate`, not yet on a real phone.
- We had no ESP32: the wristband firmware compiles, but has never been flashed.
- A mono microphone (or one copied to both channels) cannot tell sides; Try a sound simulates the second channel.
- The Kiro hooks have not fired inside the Kiro IDE; their commands were run by hand and pass.
