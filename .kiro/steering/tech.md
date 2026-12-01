---
inclusion: always
---

# Tech

## Stack

- TypeScript (strict), Vite
- Web Audio API for capture and processing
- TensorFlow.js with the YAMNet audio classifier. The station runs YAMNet on the TF.js WASM backend (`@tensorflow/tfjs-backend-wasm`, SIMD, binaries bundled by Vite and served from the app's own origin, falls back to the default backend if WASM cannot start). The Node tests and scripts run it on the CPU backend.
- Custom GCC-PHAT stereo bearing DSP module (no DSP libraries)
- Haptic priority engine with a vibration pattern language
- Web Bluetooth to an optional ESP32 band (Arduino C++, two motors: left and right)
- Software band simulator and `navigator.vibrate` fallback
- Canvas ghost renderer
- Two OFL fonts (Inter and Bricolage Grotesque) bundled locally in `public/fonts/`; no font service
- Phone band relay on the app's own server (a Vite plugin for dev and preview): Server-Sent Events plus POST, no WebSocket and no new dependency
- Hosting behind a proxy is set by environment variables read in `scripts/relay-plugin.ts`: `BANSHEE_PUBLIC_URL`, `BANSHEE_TRUST_PROXY`, `BANSHEE_TRUSTED_PROXIES`, `BANSHEE_PUBLIC_HOST` and `BANSHEE_ROOMS_PER_CLIENT` (rooms one client may hold, a whole number from 1 to 256, default 6; the e2e servers set 64). `render.yaml` is a Render Blueprint for the free Docker web service (health check `/relay/info`, `BANSHEE_PUBLIC_URL`, `BANSHEE_TRUST_PROXY=1`)
- Node.js MCP server `banshee-log` (`mcp/`)
- Tests: Vitest (unit and property-based with fast-check), Playwright e2e, `tsc` type check
- Package manager and script runner: bun

## Constraints

- All client-side. Static hosting only, no backend, no API keys.
- Web Bluetooth needs Chromium (Chrome, Edge) over HTTPS or localhost. Other browsers must still work through the simulator and the vibrate fallback, and say so in the UI.
- Disable echo cancellation, noise suppression and auto gain on `getUserMedia`. They break inter-channel timing and level differences that GCC-PHAT depends on.
- The band is optional. Every feature must work without hardware.
- Recorded CC0 clips are the fallback input when there is no microphone. Keep licence notes next to the clips.
- Keep audio-path code free of allocations in hot loops where practical, and deterministic so it can be property-tested.

## Commands

```
bun run dev        # Vite dev server
bun run test       # Vitest (unit + fast-check)
bun run e2e        # Playwright
bun run typecheck  # tsc --noEmit
```

Run `typecheck` and `test` before reporting a change done. Run `e2e` for UI or flow changes.
