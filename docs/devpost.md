# Banshee Band: Devpost write-up

The text for the Devpost form. Every number comes from the README, which names the script or test behind it; `tests/writeup.test.ts` fails if one drifts.

## Inspiration

Someone knocks on your front door. You don't hear it. For people who are Deaf or hard of hearing that is an ordinary day: the doorbell, the kettle, a baby crying in the next room, a car horn behind you on the street. The world announces its urgent events in the one channel they cannot use. Banshee Band turns that knock into a buzz on your wrist and a ghost on your screen that points at the door.

## What it does

The listening station runs in the browser. It hears through the microphone, names the sound with Google's YAMNet model (knock, doorbell, alarm, baby, vehicle, voice), works out which side it came from, and tells you three ways at once:

- **A ghost** on a dark field: its shape is the sound, its place is the side, its size and colour are how urgent. An urgent sound is a big pink ghost with a pulsing halo; a knock is a small violet one on the left.
- **A buzz**: each sound has its own rhythm, stronger on the side it came from, on the on-screen wrist strip, the band simulator, an ESP32 wristband over Web Bluetooth, or **your own phone**.
- **Words**: "Knock, left, medium", for screen readers too.

**Your phone is the band.** Press Pair a phone, scan the QR code, tap Wear the band, and every alert buzzes the phone (one tick for left, two for right, then the sound's rhythm), shows the ghost with a big arrow to the side, and flashes that edge of the screen. A tiny relay on the app's own server carries it, with a random key per room; hosted over HTTPS it works from any network.

No microphone? **Play the demo** drops a knock on the left, a doorbell on the right and a baby crying in the centre through the real pipeline. Audio never leaves the device, and `docker run -p 4173:4173 banshee-band` serves it all with no key.

Banshee Band is an aid, not a safety device: it can miss a sound or name it wrongly.

## How we built it

Web Audio and an AudioWorklet capture stereo audio; YAMNet runs through TensorFlow.js on WebAssembly. A GCC-PHAT direction finder we wrote ourselves (own FFT, no DSP library) gives the side from the time difference between the two microphones, with the level difference as a fallback. A haptic engine turns class, side and loudness into a pattern. The ghosts are drawn on a 2D canvas with ripple rings, slow fog and drifting motes (Magic UI ideas ported to plain canvas and CSS), all still under reduced motion. The phone band is Server-Sent Events on the Vite server, with a QR encoder we wrote and check against an independent decoder.

We built it spec first with Kiro through `kiro-cli`: 19 specs under `.kiro/specs/` (requirements in WHEN/SHALL form, a design, tasks that name the test proving each one), 7 steering files, 4 agent hooks and the `banshee-log` MCP server. The unedited runs are in `docs/kiro-runs/`: Kiro writing the ghost-first and phone-band specs, calling our MCP server (`event_stats`, `recent_events`, `replay_clip`), and, for the `loudness-side` feature, writing the spec, the failing tests and the code itself. The README's table shows which spec came when relative to its code (two small commits beat their spec by minutes). Claude Code (Anthropic's Claude) wrote most of the other code and tests from the specs. The hooks have not fired inside the Kiro IDE; their commands were run by hand and pass.

## Challenges

Stitching pieces never meant to meet: a model that wants 16 kHz mono windows, a direction finder that needs two aligned channels, Bluetooth timing, and graphics that must stay readable. Many laptops give the same signal on both channels, so the app says "side unknown" instead of guessing. A phone has one motor, so its side is a count of ticks, not a direction. And we had no ESP32: the wristband firmware compiles, but has never been flashed.

**The numbers, all measured** (development PC, headless Chromium where it is a browser):

| What | Result |
|---|---|
| Held-out recordings, 37 CC0 and public-domain clips | 30 of 37 heard right with the live rule (81.1%), 19 of 37 when the whole clip must win |
| Demo clips (a regression check, not an accuracy figure) | 6 of 6, mean frame accuracy 0.7778 over 70 windows |
| Direction finder, seeded synthetic cases | 244 cases, mean error 0.23° on white noise at 20 dB SNR |
| Onset to output, TensorFlow.js on WASM | 131 ms for a 6.3 s clip, 12.7 ms per live window |
| Firmware | compiles for the ESP32 with no errors (85% of flash), never flashed |
| Tests | 1422 unit and property tests, 159 Playwright end-to-end tests |

## Accomplishments

One pipeline from microphone to wrist with every stage and its time on screen. A phone becomes the band in ten seconds, with no app. No state is told by colour alone (a Kiro hook checks it), and every screen passes axe audits in Day and Night.

## What we learned

Accessibility punishes guessing, so requirements came first and what the code taught us went back into the specs. Touch is a small language: a handful of rhythms is learnable, many are not.

## What's next

Testing with Deaf and hard-of-hearing people, which we have not done. The phone band on real phones (so far tested in Playwright with a stubbed `navigator.vibrate`). Flashing the ESP32 band. Direction measured in real rooms.
