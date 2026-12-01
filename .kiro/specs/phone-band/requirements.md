# Requirements: Your phone is the band (F24)

## Introduction

The product promise is "felt on your wrist", but the ESP32 band has been compiled and never flashed, so a judge cannot feel anything. Almost everyone has a phone with a vibration motor. This feature turns any phone on the same Wi-Fi into the band, with no app install and no account.

The listening station (`index.html`) shows a QR code. A phone scans it and opens `phone.html?room=<room>&key=<band token>`, a full-screen page called "Phone band". Every alert that the station plays is also sent to that page, which vibrates the phone with the class rhythm plus a side cue, shows the ghost and a big arrow, and flashes the screen edge on the side of the sound.

The messages travel through a tiny relay inside the app's own server. A Vite plugin adds the same endpoints to `vite` (dev) and to `vite preview` (the production server that the Docker image runs). The relay keeps no data and nothing leaves the local network.

The feature has five parts:

1. **Relay protocol** (`src/relay/`): room ids, message validation and the hub, pure and tested.
2. **Relay server** (`scripts/relay-plugin.ts`, a Vite plugin): `GET /relay/info`, room creation and closing, a Server-Sent Events stream and a POST endpoint. A security review changed this part: only a station creates a room, and every join and post needs the capability token of its role (Requirements 2.9, 3, 4).
3. **Station side**: a "Phone band" card (QR code, URL, status) and one more `HapticOutput`, of kind `'phone-band'`.
4. **Phone side**: `phone.html`, the vibration pattern with the side cue, the alert view and the reconnect logic.
5. **Tests and docs**: unit and property tests, a two-browser Playwright test, axe checks, and the README.

The phone has one motor. It cannot buzz the left or the right side of a wrist. Side is therefore a tick count before the rhythm, not a motor. The README and the page say so.

The band stays an aid and not a safety device. Wherever the UI states it, it uses the sentence of `design/DESIGN.md` Principle 6: "Banshee Band is an aid, not a safety device. It can miss or misread sounds, so keep your smoke alarms and other certified alerting devices."

Terms:

- **Relay**: the endpoints under `/relay/` of the app's own server (Requirement 4).
- **Room**: a 6-character id. Everything sent into a room goes only to the listeners of that room.
- **Token**: a random 128-bit capability, written as 22 characters of base64url. A room has two, the **station token** and the **band token**, one per role. The room code alone lets nobody join or post.
- **Role**: `station` (the listening station page) or `band` (the phone page).
- **Hub**: the pure object in `src/relay/hub.ts` that holds rooms and listeners (Requirement 3).
- **Message**: a JSON object of one kind: `hello`, `alert`, `stop` or `bye` (Requirement 2).
- **Presence**: a server event that tells every listener of a room how many stations and bands are listening.
- **Phone band**: a phone that has opened `phone.html` for a room.
- **Rhythm**: the `vibrate` array of a `HapticCommand` (the class pattern, starting and ending with a pulse).
- **Side cue**: the ticks played before the rhythm (Requirement 9).
- **Armed**: the phone page has had its first tap ("Wear the band"), so the browser lets it vibrate.

## Requirements

### Requirement 1: Module boundaries, privacy and scope

**User story:** As a developer, I want the relay protocol pure and the Node code in one file, and as a user, I want nothing but alert metadata to reach my phone.

#### Acceptance criteria

1. THE pure files `src/relay/protocol.ts`, `hub.ts`, `addresses.ts`, `qr.ts`, `phone-pattern.ts` and `phone-view.ts` SHALL use no `document`, `window`, `navigator`, `fetch`, `EventSource`, `sessionStorage`, `localStorage`, `console`, `Math.random`, `Date`, `process`, `setTimeout` or `setInterval`, and SHALL import no `node:` module. They SHALL import only `../events`, `../haptics` (types and constants), `../band/labels` and `../band/types` (the label helpers and the output type, not the DOM files) and files of `src/relay/`. `tests/relay/boundaries.test.ts` SHALL scan them (comments removed) and fail on a violation.
2. `src/relay/client.ts` MAY use `fetch`, `EventSource`, `sessionStorage`, `crypto` and timers (through an injected scheduler). It SHALL NOT use `console`, `Math.random`, `localStorage` or `navigator.bluetooth`, and SHALL import nothing from `src/station` or `src/ui`. `src/relay/phone-band-output.ts` SHALL use none of those APIs: it gets everything through its `deps`. THE words `fetch` and `EventSource` SHALL appear in `src/relay/client.ts` only, and nowhere else in `src/relay/`, `src/band/`, `src/haptics/`, `src/audio/`, `src/classify/` and `src/bearing/`.
3. THE Node code (the HTTP handler and the Vite plugin) SHALL live in `scripts/relay-plugin.ts` only. It SHALL import the hub and the protocol from `src/relay/` and SHALL NOT be imported by anything in `src/`.
4. THE feature SHALL NOT change `src/haptics/`, `src/audio/`, `src/classify/`, `src/bearing/` or `src/events/`, and SHALL add no run-time dependency and no dev dependency. THE QR code SHALL be encoded in `src/relay/qr.ts`, with no library.
5. THE relay SHALL carry only messages of Requirement 2. No audio, spectrum, score, event id, bearing in degrees, confidence or loudness SHALL be sent. Nothing SHALL be written to disk, to `localStorage` or to a log: the hub holds rooms in memory only, and a room is dropped when its last listener leaves, or `ROOM_IDLE_MS` after its station left (Requirement 3.3).
6. NO request SHALL leave the origin of the page. THE station and the phone page SHALL call only paths under `/relay/` of their own origin. THE relay SHALL add no CORS header, so a page from another origin cannot read it. THE feature SHALL add no analytics, third-party script or API key.
7. THE only thing that stores the room id and its tokens SHALL be `sessionStorage` of the station tab (Requirement 7.5). The phone page SHALL store nothing.
8. EVERY exported function, constant and type of `src/relay/` and of `scripts/relay-plugin.ts` SHALL have a short doc comment, and `src/relay/index.ts` SHALL carry a module comment that says the relay forwards alert metadata on the local network only and that the band is an aid and not a safety device.

### Requirement 2: Rooms and messages

**User story:** As a developer, I want one exact definition of a room id and of each message, so that the server, the station and the phone cannot drift apart.

#### Acceptance criteria

1. `src/relay/protocol.ts` SHALL export `ROOM_ALPHABET` (the 32 characters `ABCDEFGHJKLMNPQRSTUVWXYZ23456789`: no `I`, `O`, `0` or `1`), `ROOM_LENGTH` (6), `MAX_MESSAGE_BYTES` (4096), `MAX_LISTENERS_PER_ROOM` (8) and `MAX_ROOMS` (256). (Amended for hosting, Requirement 17: `MAX_ROOMS` was 32.)
2. `isRoomId(x)` SHALL return true exactly for a string of 6 characters that are all in `ROOM_ALPHABET`. Lower case SHALL be false. `normaliseRoom(x)` SHALL return the trimmed upper-case string when that is a valid room id, else `null`. Neither SHALL throw, for any input.
3. `roomIdFromBytes(bytes)` SHALL take 6 bytes and return the room id whose character `i` is `ROOM_ALPHABET[bytes[i] & 31]`. It SHALL throw `RangeError` for a length other than 6. The caller supplies the bytes (the server, when it creates a room, Requirement 4.10), so the function is pure. Because 32 divides 256, every character is equally likely for uniform bytes.
4. A message SHALL be a JSON object with `v: 1` and one `kind`:
   - `hello`: `{ v, kind, vibrate: boolean, armed: boolean }`. A phone sends it. `vibrate` says whether the page can vibrate; `armed` says the first tap has happened.
   - `alert`: `{ v, kind, class, side, urgency, label, vibrate }`. The station sends it. `class` is one of the six pattern classes (`knock`, `doorbell`, `alarm`, `baby`, `vehicle`, `voice`), `side` one of `left`, `right`, `centre`, `unknown`, `urgency` one of `low`, `medium`, `high`. `label` is a string of 1 to 40 characters with no control characters. `vibrate` is the rhythm: an array of 1 to 64 integers, odd in length, each from 1 to 65535, with a sum of at most 10000.
   - `stop`: `{ v, kind }`. The station sends it, to cancel the vibration now.
   - `bye`: `{ v, kind }`. Either role sends it when it leaves.
5. `validateMessage(input)` SHALL return `{ ok: true, message }` with a fresh, frozen copy that has exactly the keys above, or `{ ok: false, error: 'bad-message' }`. It SHALL reject an unknown `kind`, any extra key, a wrong type, a wrong `v`, a `NaN`, a non-integer or out-of-range number, and an array that is too long, even in length or too large in sum. It SHALL never throw, for any input, including cyclic objects and objects with throwing getters.
6. `allowedFrom(role, kind)` SHALL be true for: `station` sending `alert`, `stop` or `bye`; `band` sending `hello` or `bye`. Every other pair SHALL be false.
7. `encodeMessage(message)` SHALL return the JSON string of a validated message. It SHALL be at most `MAX_MESSAGE_BYTES` bytes in UTF-8 for every message that `validateMessage` accepts (the largest accepted alert is well under 1 KB).
8. THE `label` of an alert SHALL be the plain class label (for example `Knock`), not the model's AudioSet name. THE phone page SHALL show it as text only, never as HTML.
9. (Amended by the security review.) A **token** SHALL be 22 characters of base64url (`A-Z a-z 0-9 - _`), the encoding of 128 random bits, made by the server and never by a client.

### Requirement 3: The hub

**User story:** As a developer, I want rooms, listeners and limits in one pure object, so that I can test them with no server.

#### Acceptance criteria

1. (Amended by the security review.) `src/relay/hub.ts` SHALL export `createHub(options?)`, where `options` is `{ clock?, maxListeners?, maxRooms?, ... }` with the limits of Requirement 2.1 and 3.3 as defaults, and `clock` a function that returns the time in ms (passed in, Requirement 3.9). It SHALL return `{ create, join, publish, close, sweep, counts, size }` with these signatures: `create(room, tokens, owner)`, `join(room, role, token, deliver)`, `publish(room, from, token, message)`, `close(room, stationToken)`, `sweep()`, `counts(room)` and `size()`. `tokens` is `{ station, band }`, and `owner` is the client address that created the room (Requirement 3.3).
2. (Amended by the security review.) `create(room, tokens, owner)` SHALL make a room with its two tokens and return `{ ok: true }`, or `{ ok: false, error }` with a code for each refusal (a bad room id or token, a room that exists, too many rooms, too many rooms for this client). Only `create` makes a room: `join` and `publish` never do. `join(room, role, token, deliver)` SHALL return `{ ok: true, leave }` or `{ ok: false, error }` with `error` one of `bad-room`, `bad-role`, `not-found` or `room-full`. `deliver` is a function that takes a hub event: `{ type: 'message', message }`, `{ type: 'presence', station, band }` or `{ type: 'closed' }`. A `join` SHALL succeed only when `token` equals the token of that role in that room. A wrong token and an unknown room SHALL both return `not-found`, so a caller cannot tell them apart.
3. (Amended by the security review.) A room SHALL be made only by `create`. A room SHALL be dropped when its last listener leaves, and also `ROOM_IDLE_MS` (30 000 ms) after its station left, including a room that nobody joined: `sweep()` SHALL drop every such room, using the injected clock. `size().rooms` therefore never counts an empty room that has outlived its idle time. A `join` that would give a room more than `maxListeners` listeners (both roles together) SHALL return `room-full`. A `create` beyond `maxRooms` rooms SHALL be refused, and a `create` by an owner that already holds `MAX_ROOMS_PER_CLIENT` (6) rooms SHALL be refused, with no change. (Amended for hosting, Requirement 17: the per-client cap was 4.)
4. `leave()` SHALL remove that listener and SHALL be safe to call twice.
5. ON every successful `join` and every `leave`, THE hub SHALL send a presence event with the current counts of stations and bands to every listener of the room that remains (including the new one on `join`). A listener SHALL therefore receive its own presence first. WHEN the last listener of a room leaves, the room SHALL be dropped (3.3).
6. (Amended by the security review.) `publish(room, from, token, message)` SHALL send `{ type: 'message', message }` to every listener of the room whose role is not `from`, and to nobody else (not the sender's role, not another room), only when `token` is the token of role `from` in that room. It SHALL return `{ delivered }` with the number of listeners it reached, for the caller's own use; the relay SHALL NOT tell the sender this number (Requirement 4.5). It SHALL NOT create a room. A wrong token, a room that does not exist, or a role with no listener gives `{ delivered: 0 }`. It SHALL NOT validate the message (the caller does, with Requirement 2).
7. WHEN a `deliver` function throws, THE hub SHALL remove that listener as if it had left, SHALL NOT count it in `delivered`, SHALL still reach the other listeners, and SHALL NOT throw to its caller.
8. `counts(room)` SHALL return `{ station, band }` (both 0 for an unknown room). `size()` SHALL return `{ rooms, listeners }`.
9. (Amended by the security review.) `close(room, stationToken)` SHALL close the room when `stationToken` is its station token: the hub SHALL hand each listener a `{ type: 'closed' }` event, drop the listeners and the room, and return `{ ok: true }`, or `{ ok: false }` for a wrong token or an unknown room, with the same answer for both. WHEN a room is dropped by `sweep()` it SHALL be closed the same way, so that the server can end each stream (Requirement 4.4). THE hub SHALL hold no timer and no reference to a response or socket, and SHALL read time only through the injected `clock`. Listeners are plain functions. Ordering SHALL be deterministic: listeners of a room are served in the order they joined.

### Requirement 4: The relay server

**User story:** As a user, I want the phone relay to be there whenever I run the app, in development and in the Docker image, with nothing to install.

#### Acceptance criteria

1. `scripts/relay-plugin.ts` SHALL export `relayPlugin()`, a Vite plugin with `configureServer` and `configurePreviewServer`, and SHALL be added to `plugins` in `vite.config.ts`. It SHALL create one hub per server and register its handler before Vite's own middleware, so the paths below never fall through to the single-page fallback. It SHALL export `createRelayHandler(options)` so a test can run the handler on a plain Node HTTP server.
2. `GET /relay/info` SHALL return `200`, `Content-Type: application/json` and `{ "ok": true, "v": 1, "addresses": string[], "port": number, "listensBeyondLocalhost": boolean, "publicHost": string | null, "publicUrl": string | null }`. (Amended for hosting, Requirement 17: `publicUrl` is added, the value of `BANSHEE_PUBLIC_URL` when it is a valid origin, else `null`.) `addresses` SHALL be the IPv4 addresses of this computer's network interfaces, as `rankAddresses` orders them (Requirement 5). `port` SHALL be the port the server really listens on. `listensBeyondLocalhost` SHALL be true exactly when the server's bound address is not a loopback address (`isLoopback`, Requirement 5). `publicHost` SHALL be the environment variable `BANSHEE_PUBLIC_HOST` when it is a valid `host` or `host:port` (letters, digits, dots, hyphens, an optional port), else `null`.
3. (Amended by the security review.) `GET /relay/<room>/events?role=band|station&token=<token>` SHALL open a Server-Sent Events stream only when the room exists and `token` is the token of that role; otherwise it SHALL answer as in 4.6 (an unknown room and a wrong token get the same answer). On success: status `200`, `Content-Type: text/event-stream`, `Cache-Control: no-cache, no-transform`, `X-Accel-Buffering: no`. It SHALL send `retry: 2000` first, then the presence event of the join (`event: presence`, `data: {"station":n,"band":n}`). Each message from the hub SHALL be sent as `event: message` with the JSON of the message as `data`. A comment line `: ping` SHALL be sent every 15 seconds so that a dead connection is found and idle proxies keep the stream open.
4. WHEN the client closes the connection, or a write to it fails, or its write buffer grows over 64 KB (a client that does not read), THE handler SHALL leave the hub and end the response. No timer SHALL outlive its response. (Amended by the security review.) WHEN the hub closes or drops a room, it hands each listener `{ type: 'closed' }`, and the handler SHALL end that listener's stream, so no stream outlives its room.
5. (Amended by the security review.) `POST /relay/<room>?role=band|station&token=<token>` SHALL take a JSON body with `Content-Type: application/json`, validate it with `validateMessage`, check `allowedFrom(role, kind)`, publish it with `hub.publish` and the token, and answer `200` with `{ "ok": true }`. A valid POST SHALL always answer `{ "ok": true }`, with no delivery count, whether or not the room exists, the token is right, or anyone listens, so a caller learns nothing about rooms or listeners. A POST SHALL NOT create a room.
6. THE handler SHALL answer `400` with `{ "ok": false, "error": <code> }` and SHALL NOT crash, hang or leak a listener, for each of: a room that is not a valid id (`bad-room`), a missing or unknown `role` (`bad-role`), a content type other than `application/json` (`bad-content-type`), a body over `MAX_MESSAGE_BYTES` bytes, counted while reading and without buffering more than that (`too-large`), a body that is not JSON (`bad-json`), JSON that is not a valid message (`bad-message`), and a message that the role may not send (`wrong-sender`). A `join` refused by the hub because the room is full SHALL answer `429` with `room-full`, and an unknown room or a wrong token SHALL answer `404` with `{ "ok": false, "error": "not-found" }`, the same body for both. A request with `Accept: text/event-stream` (which `EventSource` always sends, and which cannot read a status code) SHALL get `200`, one `event: refused` with `data: {"error":"<code>"}` (`{"error":"not-found"}` for an unknown room or a wrong token) and the end of the stream. Another path under `/relay/` SHALL answer `404` and another method `405` with an `Allow` header. Every error body SHALL be JSON, with no stack trace and no echo of the input.
7. A thrown error inside the handler SHALL be caught, answered with `500` and `{ "ok": false, "error": "internal" }` if the response is still open, and SHALL NOT stop the server. A malformed request, an aborted request or a socket error SHALL NOT raise an unhandled exception.
8. THE relay SHALL read no file, write no file, make no outgoing request and log nothing to the console. It SHALL bind to nothing itself: it only adds paths to the server that Vite already runs, so `vite` listens where `server.host` says and `vite preview` where `preview.host` says.
9. `package.json` SHALL get the script `dev:phone`: `vite --host`, so the dev server listens on every network interface. `bun run dev` and the Docker image (`vite preview --host 0.0.0.0`) SHALL keep their behaviour apart from the relay.
10. (Added by the security review.) Only a station creates a room. `POST /relay/rooms` SHALL create one and answer `200` with `{ "ok": true, "room": <room>, "stationToken": <token>, "bandToken": <token> }`: a fresh 6-character room and two random 128-bit capability tokens in base64url (22 characters), one per role, all made on the server. A client SHALL NOT choose a room or a token. One client address SHALL hold at most `MAX_ROOMS_PER_CLIENT` (6) rooms (amended for hosting, Requirement 17: it was 4). `DELETE /relay/<room>?token=<station token>` SHALL close the room (Requirement 3.9) and answer `{ "ok": true }`; a wrong token and an unknown room SHALL get the same answer. The server SHALL call `hub.sweep()` on a timer so that a room whose station left is dropped after `ROOM_IDLE_MS` (30 s), and the timer SHALL NOT keep the process alive.

### Requirement 5: LAN addresses

**User story:** As a user, I want the QR code to hold an address my phone can reach, and I want to be told when none exists.

#### Acceptance criteria

1. `src/relay/addresses.ts` SHALL export `isLoopback(address)`: true for `127.x.x.x`, `::1`, `::ffff:127.x.x.x` and `localhost`, false for everything else including `0.0.0.0`, `::` and a LAN address. It SHALL never throw.
2. `rankAddresses(interfaces)` SHALL take the shape of `os.networkInterfaces()` and return IPv4 addresses only, as strings, without duplicates, leaving out internal (loopback) addresses and link-local `169.254.x.x`. It SHALL order them: `192.168.x.x` first, then `10.x.x.x`, then `172.16.x.x` to `172.31.x.x`, then the rest, each group in input order. It SHALL never throw, for any input.
3. (Amended by the security review.) `phoneUrl({ addresses, port, publicHost, publicUrl }, room, key, pageOrigin)` SHALL return `<origin>/phone.html?room=<room>&key=<key>`, where `key` is the band token and `<origin>` is given by `phoneOrigin` in this order: `publicUrl` (`BANSHEE_PUBLIC_URL`) when it is set; else `pageOrigin`, the page's own origin, when it is not loopback, so the protocol follows the page (an HTTPS page gives an HTTPS link); else `http://<host>`, with `<host>` the `publicHost` when it is set, else the first address with `:port`. (Amended for hosting, Requirement 17: it was `http://<host>/phone.html?room=<room>&key=<key>` with no `publicUrl` and no `pageOrigin`.) It SHALL return `null` when no origin exists or the room is not valid. THE host SHALL be an address or a hostname and never contain a path, query or `@`.
4. THE station SHALL treat `publicHost` as winning over the detected addresses, so a Docker user (whose container reports its bridge address) can set `BANSHEE_PUBLIC_HOST=<LAN-IP>:<published port>`.

### Requirement 6: The QR code

**User story:** As a user, I want to scan one code instead of typing an address.

#### Acceptance criteria

1. `src/relay/qr.ts` SHALL export `encodeQr(text)`, which returns `{ size, modules }` (`modules` a `boolean[][]`, `true` for dark) for a QR Code (ISO/IEC 18004) in byte mode, with error correction level M, in the smallest version from 1 to 6 that fits the UTF-8 bytes (14, 26, 42, 62, 84 and 106 bytes). It SHALL return `null` for text over 106 bytes, and SHALL NOT throw for any string.
2. THE encoder SHALL write the finder, separator, timing and alignment patterns, the dark module, the format information (with its BCH code), the data and Reed-Solomon error-correction codewords interleaved by block, and the mask of the lowest penalty among the 8 masks (the four penalty rules). It SHALL be deterministic: the same text gives the same modules.
3. `qrToSvg(qr, options?)` SHALL return one SVG string: a `viewBox` of the modules plus a quiet zone of 4 modules on each side, one `<path>` of the dark modules, `shape-rendering="crispEdges"`, and a background rectangle. The dark and light colours SHALL be passed in as CSS variables names or values (`currentColor` or `var(...)`), not hard-coded. The caller SHALL set `role="img"` and an `aria-label` on the SVG it inserts (Requirement 7.4).
4. THE test helper `tests/relay/helpers/qr-decode.ts` SHALL read a module matrix back to text, written independently of the encoder's placement code (it reads format bits, unmasks, walks the zigzag, de-interleaves, checks every block's Reed-Solomon syndromes and parses byte mode), so a round trip test can fail when the encoder is wrong.
5. THE QR code SHALL be drawn dark on a light plate in both themes, so a camera can read it in Night.

### Requirement 7: The Phone band card on the station

**User story:** As a user at the station, I want to see how to connect a phone and whether one is connected, in words.

#### Acceptance criteria

1. THE station page SHALL get a card with the heading "Phone band", built by `mountPhoneBand` in `src/station/phone-card.ts`, with the same card recipe as the other station cards. It SHALL sit on the page beside or below the Try a sound card, after the Listen and Try a sound cards in tab and reading order, and SHALL NOT push the ghost field below the fold at 1440 x 900 or 390 x 844 (checked in task 10).
2. ON mount THE card SHALL call `GET /relay/info` once. A response that is not a `200` JSON object of the shape of Requirement 4.2 (a `404`, an HTML page from a static host, a network error) SHALL count as "no relay". The card SHALL make no further relay request in that case.
3. THE status line SHALL be exactly one of these, in a polite live region (`role="status"`):
   - checking: "Looking for the phone relay…"
   - no relay: "This server has no phone relay (a static host cannot have one). Run the app with bun run dev:phone or the Docker image to use a phone as the band."
   - local only (`listensBeyondLocalhost` false): "This server listens on this computer only, so a phone cannot reach it. Run bun run dev:phone, or use the Docker image."
   - no address (listens beyond localhost, no URL): "No network address found. Connect this computer to the same Wi-Fi as the phone."
   - waiting (presence has 0 bands): "Waiting for a phone"
   - connected: "1 phone band connected", or "<n> phone bands connected" for 2 or more
   - stream lost: "Lost the phone relay. Reconnecting…"
   - room full (a `429` on join): "This room already has 8 devices. Press New room."
4. (Amended by the security review.) WHEN the room exists and a URL exists (`phoneUrl` not `null`) THE card SHALL show the QR code of that URL (`http://<host>/phone.html?room=<room>&key=<band token>`) as inline SVG with `role="img"` and an `aria-label` that names the address ("QR code. Scan it with the phone camera to open <url>"), and SHALL show the same URL as selectable text. Other detected addresses SHALL be listed as text under a `<details>` element named "Other addresses", each as its own URL, for a computer on more than one network. WHEN no room or no URL exists (before "Pair a phone" is pressed), there SHALL be no QR code and no URL text.
5. (Amended by the security review.) THE station SHALL create its room only when the user presses a "Pair a phone" pill in the Phone band card, and not on page load: until then the card makes no room and shows no QR code. The press SHALL call `POST /relay/rooms` (Requirement 4.10) and keep `{ room, stationToken, bandToken }` in `sessionStorage` under `banshee-band.relay-room.v2`. A stored value that is not of this shape, or storage that throws, SHALL count as no room (the pill shows), and a room made while storage throws SHALL be kept in memory for the page's life. A **New room** secondary pill SHALL close the old room (`DELETE /relay/<room>?token=<station token>`), make a new one, join it with the new station token and redraw the QR code and the URL.
6. THE card SHALL keep, as a second line, what the latest `hello` from a phone says: "Ready to vibrate" (`armed` and `vibrate`), "Waiting for the tap on the phone" (not armed), or "Screen only: this phone cannot vibrate" (not `vibrate`). The line SHALL disappear when presence shows 0 bands or a `bye` arrives. `phoneLineText(hello | null)` SHALL be a pure function with these three strings exactly.
7. (Amended by the security review.) THE station SHALL join the room as `station`, with its station token, through `src/relay/client.ts` as soon as the room is made (or found in `sessionStorage` after a reload), and SHALL reconnect after the stream drops (Requirement 11.5 rules). THE card SHALL send a `bye` when the page is hidden for good (`pagehide`) and SHALL leave the room.
8. THE card SHALL have no timer, animation or sound of its own. THE only interactive controls SHALL be the New room pill, the "Other addresses" disclosure and the selectable URL text. Targets SHALL be at least 44 px, with the 3 px focus ring.
9. `src/station/phone-card.css` SHALL use design tokens only. The QR plate SHALL use two tokens, `--bb-qr-bg` and `--bb-qr-fg`, that have the same light-plate and dark-module values in Day and in Night. They SHALL be added to `src/ui/tokens.css`, to the contrast table of `design/DESIGN.md` (at least 7:1) and to `tests/ui/tokens.test.ts` in the same change.

### Requirement 8: The phone-band output

**User story:** As a developer, I want the station to send alerts to the phone as one more output, so that the engine, the runner and the live loop do not change.

#### Acceptance criteria

1. `src/relay/phone-band-output.ts` SHALL export `createPhoneBandOutput(deps)`, with `deps` `{ post(message): void, urgencyOf(cls): Urgency, connected(): boolean }`. It SHALL return a `HapticOutput` of kind `'phone-band'`. The kind union of `src/band/types.ts` SHALL gain `'phone-band'`, and `outputName('phone-band')` in `src/station/format.ts` SHALL return "Phone band".
2. `available()` SHALL be `deps.connected()`: true while the room's presence shows one or more bands.
3. WHEN available and not every segment of the command has `left` and `right` equal to 0, `play(command)` SHALL call `deps.post` once with an alert message: `class` and `side` of the command, `urgency` from `deps.urgencyOf(class)`, `label` from `classLabel(class)`, and `vibrate` the command's `vibrate` array copied unchanged. WHEN every level is 0 (the user set the strength to 0), it SHALL post nothing, as the phone output of F-haptic-outputs does.
4. `stop()` SHALL call `deps.post` once with a `stop` message when available, and nothing otherwise.
5. WHEN `post` throws, `play` and `stop` SHALL catch it and SHALL NOT throw. THE output SHALL NOT modify the command, and SHALL NOT log.
6. THE station SHALL add this output to the outputs of every alert, after the outputs that `outputsFor` returns, whenever `available()` is true, whatever the Buzz on choice. A phone that someone connected on purpose therefore buzzes also when Buzz on says "Screen only"; Buzz on keeps its meaning for this device's own phone vibration and for the wristband. A class that is switched off, or a sound under its level, never reaches any output, so the phone band stays quiet then too. The Settings sheet SHALL NOT gain an option for it.
7. `client.ts` `postMessage(room, role, message)` SHALL send `POST /relay/<room>?role=<role>` with `Content-Type: application/json`, one request at a time, keeping only the newest waiting message, and SHALL swallow every failure. A `stop` SHALL NOT wait behind an older `alert` that has not been sent.
8. THE pipeline view's Band tile SHALL name "Phone band" for a played output of kind `'phone-band'`, together with the other outputs that played.

### Requirement 9: The phone vibration pattern

**User story:** As a user wearing the phone, I want the same class rhythm as the band, and some cue for the side, even though the phone has one motor.

#### Acceptance criteria

1. `src/relay/phone-pattern.ts` SHALL export `phoneVibration(side, rhythm)`, which returns a new array: for `left`, `[40, 160, ...rhythm]`; for `right`, `[40, 90, 40, 160, ...rhythm]`; for `centre` and `unknown`, a copy of `rhythm`. The constants SHALL be named: `TICK_MS` 40, `TICK_GAP_MS` 90, `CUE_GAP_MS` 160.
2. FOR the knock rhythm `[70, 100, 70]`, THE result SHALL be `[40, 160, 70, 100, 70]` for left, `[40, 90, 40, 160, 70, 100, 70]` for right and `[70, 100, 70]` for centre and unknown. Tests SHALL use these literals.
3. THE cue SHALL obey the pattern language limits (`.kiro/steering/pattern-language.md`): every tick is at least the minimum pulse (40 ms), every gap inside the cue is at least the minimum gap (80 ms), and the gap before the rhythm is longer than the gap between two ticks, so the rhythm is heard as one block. The result SHALL start and end with a pulse and have odd length, as the rhythm does.
4. THE cue SHALL NOT change the rhythm: the rhythm SHALL be the unchanged tail of the result for every side. A user with a phone and no sight of the screen therefore still tells the class by the rhythm after the cue, and the side by the tick count (none, one or two), and the README SHALL say that the side cue is a count and not a direction.
5. `phoneVibration` SHALL not throw for any array of numbers, and SHALL not modify its input.

### Requirement 10: The phone page, showing an alert

**User story:** As a user holding the phone, I want each alert to buzz and to show clearly what it was and where it came from.

#### Acceptance criteria

1. THE repository SHALL contain `phone.html` at the root, an input of the Vite build in `vite.config.ts`, so `bun run build` emits `dist/phone.html`. Its script is `src/ui/phone-page.ts`, its styles `src/ui/phone-page.css` (tokens only). THE page SHALL have one `<main>`, one `<h1>` with the text "Phone band", Night by default through the shared theme bootstrapping, and the Day and Night control. It SHALL fill the screen (`min-height: 100dvh`) and work at 390 x 844 and at 1440 x 900.
2. (Amended by the security review.) THE page SHALL read `room` and `key` (the band token) from the query string, `room` with `normaliseRoom`. WHEN `room` is missing or invalid, or `key` is missing or not a token, THE page SHALL say "This link has no valid room. Scan the code on the station again." and SHALL make no relay request.
3. BEFORE the first tap, WHEN `navigator.vibrate` is a function, THE page SHALL show one primary pill "Wear the band" and the line "Tap once so this phone is allowed to vibrate." A tap SHALL set the page to armed, replace the pill with the line "Wearing the band. Keep this screen on.", call `navigator.vibrate(1)` once so that the browser records the tap for vibration, and send a `hello` with `armed: true`. THE page SHALL NOT vibrate before the tap, and SHALL show an alert that arrives before the tap with the line "Tap Wear the band to feel alerts." under it.
4. WHEN an `alert` message arrives, THE page SHALL, in this order, inside one task:
   - (a) WHEN armed and `navigator.vibrate` is a function, call `navigator.vibrate(phoneVibration(side, vibrate))` once, as a method of `navigator` (a detached call throws in browsers). A throw SHALL be caught.
   - (b) replace the view with: the ghost of the class (the glyph of `src/ghosts`, large, with the urgency glow as the ghost renderer draws it), a big arrow that points to the side, the class word, the side word and the urgency word.
   - (c) flash the screen edge on the side of the sound.
5. THE arrow SHALL be a large inline SVG with `aria-hidden="true"` and `data-arrow` set to `left`, `right`, `centre` or `unknown`. `left` points left, `right` points right and `centre` points up. FOR `unknown` there SHALL be no arrow: a large dashed ring with a question mark SHALL stand in its place. The words carry the meaning: the side word SHALL be "Left", "Right", "Centre" or "Side unknown", the class word the class label ("Knock"), and the urgency word "Low", "Medium" or "Urgent" with the label "Urgency" (amended after the build: the word for the high urgency was "High"; the phone now shows the station's urgency words). The side word for centre SHALL NOT be "Ahead": two microphones tell left from right and not front from back (README, "How it works").
6. THE edge flash SHALL be an element at the left, the right or both edges (for centre) of the screen, set with `data-edge` (`left`, `right`, `both` or `none`; `none` for unknown). It SHALL be at least 16 px wide, SHALL show for 800 ms with one fade out and SHALL then return to `none`. It SHALL occur once per alert. Under `prefers-reduced-motion: reduce` it SHALL show for the same time with no fade, as a static change. NO animation SHALL repeat or flash faster than 3 times a second.
7. THE latest alert SHALL stay on screen until a newer alert arrives. A `stop` message SHALL call `navigator.vibrate(0)` (when armed and available) and SHALL NOT clear the view.
8. A polite live region (`aria-live="polite"`) SHALL announce each alert once, as "Knock, from the left, medium urgency" (side words: "from the left", "from the right", "from the centre", "side unknown"). It SHALL be set by `phoneView(alert).announcement`, a pure function with these exact forms (amended after the build: the urgency word of a high alert is "urgent", so the announcement reads "Knock, from the left, urgent", and "Knock, from the left, low urgency" or "..., medium urgency" for the other two). Nothing on the page SHALL be `assertive` or `role="alert"`.
9. WHEN `navigator.vibrate` is not a function, THE page SHALL show one line: "This phone cannot vibrate from a web page (iPhone Safari cannot). You will still see each alert here." It SHALL show no Wear the band pill, SHALL still show the ghost, the arrow and the words, and SHALL send a `hello` with `vibrate: false`.
10. WHEN available (`navigator.wakeLock` exists) THE page SHALL ask for a screen wake lock after the tap and ask again when the page becomes visible. A refusal or a missing API SHALL be ignored without a message (the plain-HTTP LAN page has no wake lock, because the API needs a secure context).
11. THE page SHALL render every value from the message with `textContent` and SHALL never use `innerHTML` with message data.

### Requirement 11: The phone page, connection

**User story:** As a user, I want the phone to find the station again after a drop, and to tell me clearly when no station is there.

#### Acceptance criteria

1. (Amended by the security review.) THE page SHALL open `GET /relay/<room>/events?role=band&token=<band token>` on load, before the tap, through `src/relay/client.ts` (`EventSource`), the token being the `key` of the page URL, and SHALL show a status pill with a word, a glyph and a tint for each state: "Connecting…", "Station connected" (presence has 1 or more stations), "Station not found" (the stream is open, presence has 0 stations) and "Reconnecting…" (the stream dropped). The glyph is inline SVG with `aria-hidden="true"` and the pill's state is also in `data-state` (`connecting`, `connected`, `no-station`, `reconnecting`). The state SHALL be in words and shape, never in colour alone.
2. WHEN presence shows 0 stations, THE page SHALL show beside the pill: "Station not found. Open Banshee Band on the computer, then scan its code again." A room that nobody opened therefore says "Station not found" and keeps listening. WHEN a station joins, THE page SHALL change to "Station connected" without a reload.
3. WHEN the stream drops (an `error` with a closed or reconnecting stream, a server restart, a locked phone waking up), THE client SHALL reconnect: it SHALL accept the browser's own reconnect and, when the stream is closed, open a new one after 1 s, then 2 s, then 4 s, then every 5 s, resetting the delay after a successful open. IT SHALL send `hello` again after each reconnect. A reconnect SHALL NOT replay old alerts: a missed alert is lost, and the page SHALL NOT queue stale alerts. `reconnectDelayMs(attempt)` SHALL be a pure function with the delays above and SHALL be tested.
4. A `429` (room full) SHALL be shown as "This room already has 8 devices. Ask for a new code on the station." and SHALL NOT be retried.
5. THE station client SHALL reconnect by the same rules, and its card SHALL say "Lost the phone relay. Reconnecting…" while it does.
6. WHEN the page is hidden for good (`pagehide`), THE page SHALL send a `bye` once and close the stream. A message sent while the stream is down SHALL be dropped without an error message.
7. A malformed message on the stream (not valid JSON, or not a message that `validateMessage` accepts, or a kind that the band role may not receive) SHALL be ignored, SHALL NOT throw and SHALL NOT change the view. THE page SHALL accept only `alert`, `stop` and `bye` from the station; a `bye` SHALL change nothing but the "last phone" line of the station (the phone ignores it).
8. THE page SHALL log nothing to the console and SHALL make no request except to `/relay/` of its own origin and to its own files.
9. (Added by the security review.) WHEN the relay answers the join with the `{"error":"not-found"}` refusal (the room is gone, or the key is wrong: the relay does not say which), or ends the stream with a `closed` event, THE page SHALL show "This code no longer works: the station made a new one, or the server restarted. Scan the code on the station again." and SHALL NOT retry.

### Requirement 12: Build, service worker and wiring

**User story:** As a maintainer, I want the new page and the relay to work in the production build and not break offline mode.

#### Acceptance criteria

1. `vite.config.ts` SHALL add `phone: resolve(root, 'phone.html')` to the build inputs, and `relayPlugin()` to `plugins`. `routeFor` in `src/pwa/routes.ts` SHALL list `/phone.html` as a page, and SHALL return `ignore` for every request whose path is `/relay` or starts with `/relay/`, so the service worker never caches `/relay/info` or an event stream and never answers them from the cache. `tests/pwa/routes.test.ts` SHALL cover both.
2. THE precache SHALL contain `/phone.html` and its assets, and SHALL stay under the 40 MB limit. `tests/pwa/build.test.ts` SHALL be updated for the new page.
3. THE existing e2e checks that fail on an unexpected request SHALL allow the same-origin `/relay/` paths of this feature and nothing else, and the offline test SHALL still pass: offline, the station finds no relay, shows "no relay" in the card and raises no console error.
4. `bun run dev`, `bun run dev:phone`, `bunx vite preview` and the Docker image SHALL all serve `/relay/info`.

### Requirement 13: Accessibility and wording

**User story:** As a Deaf or hard-of-hearing user, I want the phone alert to work without sound and without colour alone.

#### Acceptance criteria

1. EVERY alert on the phone page SHALL have three forms that do not depend on each other: the vibration, the visual (ghost, arrow, flashing edge) and the text (words and the live region). The page SHALL use no sound.
2. THE class, the side and the urgency SHALL each be told by a word. Colour, glow and arrow SHALL add to the words and never replace them. The unknown side SHALL differ from centre by its dashed ring, its question-mark glyph and its own words.
3. THE page SHALL be operable by keyboard: the Wear the band pill, the theme control and the visible links are real buttons or links, with a visible focus ring (`--bb-color-focus`, 3 px, 2 px offset), a 44 px target and a logical tab order. Contrast SHALL meet WCAG AA in Day and in Night, including the arrow, the ring and the edge flash (3:1) and the words (4.5:1).
4. UNDER `prefers-reduced-motion: reduce`, THE page SHALL run no animation or transition (Requirement 10.6). State SHALL show by static changes.
5. NO copy SHALL say that the phone keeps the user safe, that it replaces a smoke alarm or another certified device, or that a sound was "detected". THE footer of `phone.html` and of the Phone band card SHALL carry the aid sentence verbatim. THE copy SHALL say plainly which output plays and that this phone has one motor (the README does; the page says "One motor: the side is the number of ticks before the rhythm." in one line, shown after the first tap).
6. `e2e/a11y.spec.ts` SHALL gain `phone.html` in Day and in Night with an axe audit (`wcag2a`, `wcag2aa`, `wcag21aa`, no rule turned off), in the states: invalid room, before the tap, after the tap with an alert shown, and with `navigator.vibrate` missing. A violation SHALL fail the test.

### Requirement 14: Tests

**User story:** As a developer, I want tests that fail when a limit, a rule or the whole phone flow breaks.

#### Acceptance criteria

1. UNIT and property tests SHALL live in `tests/relay/` and `tests/station/` and mirror the source paths. They SHALL use Vitest and `fast-check` (fixed seed, at least 200 runs per property), and the pure ones SHALL need no browser, no DOM and no Node server.
2. `tests/relay/protocol.test.ts` and `protocol.property.test.ts` SHALL cover Requirement 2: the alphabet has 32 distinct characters with none of `I O 0 1`; valid and invalid room ids; `roomIdFromBytes` with literal bytes and its `RangeError`; each message kind valid and each invalid shape rejected (extra key, wrong `v`, empty or even-length `vibrate`, 65 numbers, a sum over 10000, `NaN`, a 41-character label, a control character); `allowedFrom` for all 8 role and kind pairs; `validateMessage` never throws for any generated JSON value, cyclic object and throwing getter; every accepted message encodes to at most 4096 bytes and decodes back to an equal message.
3. (Amended by the security review.) `tests/relay/hub.test.ts` and `hub.property.test.ts` SHALL cover Requirement 3 with a model-based property test, with a fake clock passed to `createHub({ clock })`: a generated sequence of `create`, `join` (right and wrong tokens), `leave`, `publish` (right and wrong tokens), `close` and `sweep` steps over a few rooms and both roles keeps these true after every step: no room has more than 8 listeners, there are at most the room cap of rooms and at most the per-client cap per owner (the caps are the options of `createHub`; the defaults are 256 and 6, Requirement 17.4); only `create` makes a room; a wrong token and an unknown room get the same answer from `join` and `close`; `publish` reaches exactly the listeners of the other role in that room, only with the right token, and no other; presence counts equal the model's counts; a room whose last listener left, or whose station left `ROOM_IDLE_MS` ago, is gone after `sweep()`; `close` and `sweep` hand each listener `{ type: 'closed' }` once; `leave` twice changes nothing; a `deliver` that throws never makes a call throw and removes only that listener; a refused call changes nothing.
4. `tests/relay/addresses.test.ts`, `phone-pattern.test.ts`, `phone-pattern.property.test.ts` and `phone-view.test.ts` SHALL cover Requirements 5, 9 and 10.8: `isLoopback` for the listed forms; `rankAddresses` for a literal interface table (loopback, link-local, IPv6, `10.`, `172.16.`, `192.168.` mixed); `phoneUrl` with and without `publicHost`; the three `phoneVibration` results of 9.2 with literals; for any generated rhythm (odd length, integers from 40 to 5000) and side, the rhythm is the tail, the length is odd, every cue gap is at least the minimum gap of `src/haptics/constants.ts`, the sum is the rhythm sum plus the cue sum, and the input is unchanged; `phoneView` words for each class, side and urgency, with literals for the announcements.
5. `tests/relay/qr.test.ts` and `qr.property.test.ts` SHALL cover Requirement 6: the size is 21, 25, 29, 33, 37 and 41 modules for versions 1 to 6; the capacity limits (14 bytes in version 1, 15 bytes in version 2, 106 in version 6, `null` at 107); the finder, timing and dark-module positions; the format information bits equal the table of the standard for level M and each mask (a table of the 8 literal 15-bit values); the Reed-Solomon generator polynomial of degree 10 against literal coefficients; the decode helper reads back every generated URL of `phoneUrl` shape (and random strings of 1 to 106 bytes, including multi-byte UTF-8) to the same text, with every block's syndromes zero; two calls give equal modules; `qrToSvg` has one `<path>` and the quiet zone.
6. `tests/relay/server.test.ts` SHALL run `createRelayHandler` on a real Node HTTP server on an ephemeral port and cover Requirement 4: `GET /relay/info` shape and `listensBeyondLocalhost`; an SSE stream gets `retry`, the presence event and the messages of a POST from the other role and not its own role's; two rooms do not mix; the `400`, `404`, `405` and `429` cases of 4.6, including a body of 4097 bytes sent in chunks (the server stops reading) and a JSON body with a wrong content type; `POST /relay/rooms` answers `{ ok, room, stationToken, bandToken }` with two different 22-character tokens, a fifth room from one address is refused (amended: a seventh, the per-client cap is 6), and `DELETE` with the station token closes the room; a join or POST with a wrong token and one for an unknown room get the same status and body; a valid POST always answers exactly `{ "ok": true }`; a room closed by `DELETE` or dropped by `sweep()` ends its open streams; the server answers a following valid request after each bad one; closing a stream removes its listener (`hub.size()`); 9 streams in one room give the 9th a `429`; a thrown error inside the hub gives `500` and the server keeps running; no response body contains the input.
7. `tests/relay/client.test.ts`, `phone-band-output.test.ts`, `tests/station/phone-card.test.ts` and `tests/relay/reconnect.test.ts` SHALL cover, with fakes for `fetch`, `EventSource`, `sessionStorage` and the scheduler: the posted request shape and its single-flight rule with the newest message kept; a failing post never throws; `reconnectDelayMs` 1, 2, 4, 5, 5 s and reset; the output posts the alert of 8.3 for each class with literal fields, posts nothing when all levels are 0 or when not connected, posts `stop`, and swallows a throwing `post`; the room and its tokens in storage (valid kept, invalid replaced, throwing storage); `phoneLineText` strings; the card's status text for every state of 7.3 as a pure function of its inputs.
8. A BOUNDARY test (`tests/relay/boundaries.test.ts`) SHALL enforce Requirements 1.1 to 1.3, and `tests/band/boundaries.test.ts` SHALL keep passing with the new `kind`.
9. PLAYWRIGHT `e2e/phone-band.spec.ts` SHALL open two browser contexts, a station and a phone, both at 390 x 844. The phone context SHALL stub `navigator.vibrate` in an init script, recording every call. THE test SHALL open the station, press "Pair a phone", read the room and the band token from `sessionStorage` (`banshee-band.relay-room.v2`), open `phone.html?room=<room>&key=<band token>` in the phone context, tap "Wear the band", wait for "Station connected", play the sample clip Knock from the left on the station (Try a sound), and assert: the phone's vibrate calls end with exactly `[40, 160, 70, 100, 70]` (the left cue then the knock rhythm), the phone shows the arrow with `data-arrow="left"`, the words "Knock", "Left" and "Medium", and the station card says "1 phone band connected". Further cases SHALL cover: right gives `[40, 90, 40, 160, 70, 100, 70]` and `data-arrow="right"`; centre gives `[70, 100, 70]` and `data-arrow="centre"`; unknown shows the dashed ring and no arrow; the edge flash is `left` and returns to `none` after 800 ms (`page.clock`); with `navigator.vibrate` removed the one-line notice shows and the ghost and arrow still show; a room nobody opened shows "Station not found"; a room that is gone (closed by New room, or a wrong key) shows "This code no longer works: the station made a new one, or the server restarted. Scan the code on the station again."; closing the station shows "Station not found" on the phone and reopening it shows "Station connected"; a dropped stream (the context goes offline then online) reconnects; no vibration before the tap; no console error or page error in either context; every request goes to the page's own origin.
10. `e2e/relay.spec.ts` SHALL call the relay over HTTP on the dev server (5287) and on the production build under `vite preview` (5288): `/relay/info`, a POST to each bad case giving `400` and a following good request still answered, and a `404` for another path. `e2e/station.spec.ts` or `e2e/phone-band.spec.ts` SHALL, with `/relay/info` intercepted to report a LAN address and `listensBeyondLocalhost: true`, check that the card shows the QR code, the URL text `http://192.168.1.23:5287/phone.html?room=<room>&key=<band token>` for the stored room (after "Pair a phone") and the status "Waiting for a phone", and that the other four statuses of 7.3 appear for their `info` answers.
11. SCREENSHOTS SHALL be saved to `e2e/screenshots/`: the station card at 1440 x 900 in Day and in Night (`phone-card-1440-day.png`, `phone-card-1440-night.png`), and the phone page after an alert at 390 x 844 in Day and Night (`phone-390-day.png`, `phone-390-night.png`).
12. THE tests SHALL follow `.kiro/steering/accessibility.md`: this feature changes UI, so it ships the keyboard and reduced-motion checks (Requirements 13.3 and 13.4) in the e2e specs.

### Requirement 15: Docs

**User story:** As a judge or a user, I want to know exactly how to try it and what it cannot do.

#### Acceptance criteria

1. `README.md` SHALL get a section "Use your phone as the band" that says how to try it: the computer and the phone are on the same Wi-Fi; run `bun run dev:phone` (or the Docker image, with `-e BANSHEE_PUBLIC_HOST=<computer's LAN address>:4173` when the card shows no usable address); open the station on the computer; press Pair a phone in the Phone band card and scan its QR code; tap Wear the band; play a sample sound in Try a sound.
2. THE section SHALL say honestly: a phone has one motor, so the side is a count of ticks before the rhythm (none for centre or unknown, one for left, two for right) and not a left or right motor; the screen must stay on, and a locked phone or a background tab may not buzz; iPhone Safari has no vibration API, so it shows the alert but does not buzz; the link is plain HTTP on the local network, with the keys in the link as its only protection (two random 128-bit capability tokens, one per role: the room code alone lets nobody join or post), so it is for a home or demo network; nothing leaves the local network and nothing is stored; and whether it has been tried on a real phone (which is false until someone does it, and the text SHALL be changed then).
3. THE README commands table SHALL list `bun run dev:phone`, and the "Built with Kiro" section SHALL list `phone-band` among the specs. `tests/readme.test.ts` and `tests/writeup.test.ts` SHALL pass with the new text.
4. `.kiro/steering/structure.md` SHALL list the new files and rules (task 12), and `design/DESIGN.md` SHALL describe the Phone band card, the phone page and the QR tokens.

### Requirement 16: Gates

**User story:** As a maintainer, I want the feature to leave the repository green and shippable.

#### Acceptance criteria

1. WHEN the feature is done, `bun run typecheck`, `bun run test`, `bun run e2e` and `bun run build` SHALL pass, and `bun run build` SHALL emit `dist/phone.html`.
2. THE feature SHALL add no run-time dependency and no dev dependency, and SHALL leave `src/haptics/`, `src/audio/`, `src/classify/`, `src/bearing/` and `src/events/` unchanged.
3. THE existing specs' tests SHALL keep passing, including `tests/band/boundaries.test.ts`, `tests/pwa/`, `tests/station/` and `tests/docker.test.ts`.

### Requirement 17: Hosting over HTTPS behind a proxy

**User story:** As a person who hosts the app on a public name behind a reverse proxy, I want the phone link to work over HTTPS from any network, and I want the relay not to trust a client's claim about its own address.

#### Acceptance criteria

1. (Added after the build.) `GET /relay/info` SHALL carry `publicUrl`: the environment variable `BANSHEE_PUBLIC_URL` when it is set to a valid origin, else `null`. `isRelayInfo` SHALL accept the new field and reject a value of another type.
2. `phoneOrigin` and `phoneUrl(info, room, key, pageOrigin)` SHALL follow Requirement 5.3: `BANSHEE_PUBLIC_URL`, else the page's own origin when it is not loopback (so the protocol follows the page), else `publicHost` or the first LAN address over HTTP. `tests/relay/addresses.test.ts` SHALL cover each branch, a loopback page origin, and the `null` result.
3. WHEN `publicUrl` is set (public mode), THE Phone band card SHALL drop the "same Wi-Fi" line and the "Other addresses" list, because the link works from any network. The "No network address found" status of Requirement 7.3 SHALL NOT show in public mode. `tests/station/phone-card.test.ts` SHALL cover it.
4. THE caps SHALL be 256 rooms in all (`MAX_ROOMS`), 6 rooms per client (`MAX_ROOMS_PER_CLIENT`) and 8 listeners per room. This amends Requirements 2.1, 3.3 and 4.10.
5. WITH `BANSHEE_TRUST_PROXY=1`, THE per-client cap SHALL count the last entry of the `X-Forwarded-For` header (the one the proxy added), but only for a request whose socket address is inside `BANSHEE_TRUSTED_PROXIES`: a comma-separated list of addresses and CIDR ranges, by default `10.0.0.0/8,172.16.0.0/12,192.168.0.0/16,127.0.0.1`. For a request from any other socket address, or with the variable off, THE cap SHALL count the socket address and ignore the header. `tests/relay/server.test.ts` SHALL cover a trusted proxy, an untrusted socket that sends the header, a header with several entries, and the variable off.
6. `vite preview` SHALL answer only for `localhost`, IP addresses and the host names of `BANSHEE_PUBLIC_URL` and `BANSHEE_PUBLIC_HOST` (`preview.allowedHosts`), so a request with another `Host` header is refused. The README says that a hosted name needs `BANSHEE_PUBLIC_URL`, and that the app's port must not be published directly while proxy trust is on.
7. THE relay SHALL send `X-Accel-Buffering: no` on the event stream (Requirement 4.3), and the README SHALL say that the proxy must not buffer `text/event-stream`.
8. (Phone page, amends Requirements 10.2, 10.5 and 10.8.) THE phone page SHALL show the station's urgency words: Low, Medium and Urgent, and the announcement of a high alert SHALL read "<Class>, <side words>, urgent". It SHALL keep clear of the edge flash, so the flash never covers text. WHEN the link is bad (Requirement 10.2), THE page SHALL show only its one sentence, with no status pill, no Wear the band pill and no alert area.
9. TESTS: `tests/relay/server.test.ts`, `tests/relay/addresses.test.ts`, `tests/station/phone-card.test.ts` and `e2e/phone-band.spec.ts` SHALL cover criteria 1 to 8.

### Requirement 18: Phone page layout and the urgent screen (fix round 2)

**User story:** As a person holding the phone, I want the alert to sit inside its card and to stay the same size from one alert to the next, and as a Deaf person I want an urgent sound (a smoke alarm, a crying baby) to take over the whole screen, so that I cannot miss it.

A juror looked at the page at 390 x 844 and found: the big right arrow pokes past the right edge of the alert card; the ghost sits about 17 px right of the card's centre (the visual was a grid of 80 + 176 + 80 px, 336 px, inside a card whose content is 302 px wide); the card grows by one row for a centre alert (the up arrow sits in a row above the ghost) and not for left or right; and an urgent alert looks like any other apart from a pink glow.

This requirement amends: 10.1 (the page fills the screen), 10.4(b) and 10.5 (the visual and the arrow's place), 10.7 (the alert stays until a newer one arrives), 13.3 (contrast) and 13.4 (reduced motion). Nothing else of Requirements 10, 11, 13 and 17 changes: the vibration, the announcement, the edge flash and the words stay as they are.

#### Acceptance criteria

1. (Amends 10.4(b) and 10.5: the visual fits the card.) AT viewport widths of 320, 375, 390 and 412 px, THE arrow of every side (`left`, `right`, `centre`) and the dashed ring of `unknown` SHALL lie wholly inside the alert card (`.bb-phone__stage`), with at least `--bb-space-2` between the arrow and every edge of the card. THE centre of the ghost SHALL be within 2 px of the horizontal centre of the card. THE page SHALL have no horizontal overflow. THE visual SHALL take its sizes from the width of the card (three columns in the ratio 1 : 2 : 1, the whole at most `--bb-space-8` x 5 wide), not from fixed widths that can exceed it.
2. (Amends 10.4(b): one height.) AT the same viewport, THE height of the alert card SHALL be the same, within 1 px, for the idle state (no alert yet) and for an alert from the left, the right, the centre and an unknown side. THE visual SHALL reserve the arrow's room in every state: a row above the ghost, as high as the arrow, in which the centre arrow and the unknown ring sit and which stays empty for left, right and idle. THE class word and the detail line SHALL each reserve their own line in every state (the idle line "Waiting for a sound" is set at a size that stays on one line at 320 px). THE line "Tap Wear the band to feel alerts." SHALL sit under the card, not in it, so that it never changes the card's height.
3. (View model.) `phoneView(alert)` SHALL return `urgent: true` when `alert.urgency` is `high` and `urgent: false` for `low` and `medium`, for every class and side. It stays a pure function.
4. (The urgent screen.) WHEN the shown alert is urgent, THE page SHALL become the urgent screen: it SHALL set the attribute `data-urgent` on the `<html>` element, and `<body>` (the whole viewport, full bleed, behind the top bar and the footer, which have no background of their own) SHALL take the new token `--bb-urgent-screen` as its background colour, with no background image. THE alert card SHALL be flat on it (no fill, no shadow). THE page SHALL still fill the viewport (`min-height: 100dvh`).
5. (The ghost.) ON the urgent screen THE ghost SHALL be about twice its normal size: its width SHALL be the full width of the visual instead of half of it (160 px becomes 320 px at most, 151 px becomes 302 px at 390 px), and the side arrows SHALL move to the reserved row above it, so nothing overlaps. THE ghost SHALL pulse in scale and glow, one cycle per `--bb-motion-pulse`, `ease-in-out`, repeating. UNDER `prefers-reduced-motion: reduce` it SHALL have no animation (`animation: none`) and SHALL stay large and still, with a still glow. THE pulse is one cycle per 2400 ms, far under three flashes a second.
6. (Colour and contrast.) EVERY text and control on the urgent screen (the brand, the theme control, the status pill, the title, the class and detail words, the notes, Wear the band, Got it, the footer) SHALL be drawn in `--bb-on-urgent` on `--bb-urgent-screen` or the reverse for a filled control, so that text has at least 4.5:1 and the arrow, the ring, the ghost, the controls and the edge flash at least 3:1, in Day and in Night. THE feature SHALL add the tokens `--bb-urgent-screen` (Day `#A3134A`, Night `#7A0F3A`) and `--bb-on-urgent` (`#FFFFFF` in both themes) to `src/ui/tokens.css` wherever it defines the theme colours (the Day `:root`, the Night attribute block and the Night `prefers-color-scheme` block; the file has no high-contrast or forced-colors block, and under forced colours the browser's own palette applies while the words and shapes stay), to the token table and the Colour table of `design/DESIGN.md`, and its pairs to the contrast table of `design/DESIGN.md` and to `tests/ui/contrast.test.ts`. THE phone page's CSS SHALL contain no hard-coded colour. THE urgent state SHALL never rest on colour: it also has the word "Urgent", the larger ghost, the arrow and the Got it button.
7. (Got it.) THE urgent screen SHALL show a button "Got it": a real `<button>`, shown only while the urgent screen is on, at least 44 px high and wide (`--bb-target-min`), with the 3 px focus ring (`--bb-color-focus`, which is `--bb-on-urgent` on this screen), reachable by keyboard in reading order after the status and the alert card.
8. (How it ends.) THE urgent screen SHALL stay until the person presses Got it, or a newer alert that is not urgent arrives. Pressing Got it SHALL return the page to the normal look with the same words (the class word, the side word, "Urgent", the ghost and the arrow of that alert). A newer urgent alert SHALL keep the urgent screen when it is on, and SHALL show it again when Got it had closed it. A `stop` message, a presence change and a reconnect SHALL change nothing. Pressing Got it SHALL move the focus to the alert card (focusable by script only), so the focus is not lost.
9. (Unchanged.) THE vibration, the polite announcement (`phoneView(alert).announcement`) and the edge flash SHALL be exactly what 10.4, 10.6 and 17.8 say, for urgent and other alerts. THE urgent screen SHALL add no sound, no `assertive` region, no `role="alert"`, no focus change except 18.8, and no request.
10. (Tests.) `tests/relay/phone-view.test.ts` SHALL cover 18.3; `tests/ui/tokens.test.ts` and `tests/ui/contrast.test.ts` SHALL cover the tokens and pairs of 18.6, and a scan of `phone-page.css` for hard-coded colours; `e2e/phone-layout.spec.ts` SHALL cover 18.1, 18.2 and 18.4 to 18.8 at the four widths, with axe (`wcag2a`, `wcag2aa`, `wcag21aa`) on the urgent screen in Day and in Night, no animation under reduced motion, and the screenshots `e2e/screenshots/phone-urgent-night.png` and `phone-urgent-day.png`.

## Out of scope

- Encryption or HTTPS for the relay: it is a plain-HTTP, local-network link, protected only by the capability tokens (the band token in the phone's link, the station token in the station tab). Anyone who can read the network traffic or the link can use them.
- Sound, text-to-speech or notifications on the phone, a native app or a push service.
- Sending audio, or anything but alert metadata, to the phone.
- Several stations in one room, a room list, or a stored phone name.
- A phone wake lock on plain HTTP (the API needs HTTPS) and keeping a locked phone awake.
- Replaying alerts that a phone missed while it was disconnected.
- Using the phone as a microphone.
- A real left and right buzz: that is the job of the ESP32 band.
