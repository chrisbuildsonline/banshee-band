# Design: Your phone is the band (F24)

Requirement numbers refer to `requirements.md`.

## Overview

The station already plays every alert on a list of `HapticOutput` objects. This feature adds one more output, of kind `'phone-band'`. It does not play anything itself: it posts the alert to a room on the app's own server, and a phone that joined the same room plays it.

```
 computer (station, index.html)                 app server (vite / vite preview / Docker)               phone (phone.html)
 -----------------------------                  -----------------------------------------               ------------------
 runSound / createLive -> decision
   -> outputs[]: simulator, phone, wristband
   -> + phone-band output ---- POST /relay/ROOM?role=station&token=ST  {alert}  --> hub.publish ---- SSE event: message ---> EventSource
                                                                              |                                      |
 station card <---- SSE presence / hello ---- GET /relay/ROOM/events?role=station&token=ST  <-- hub.join                       phoneVibration(side, rhythm)
   QR of http://LAN:port/phone.html?room=ROOM&key=BANDTOKEN   (after "Pair a phone": POST /relay/rooms)                                                                         navigator.vibrate(...)
   "1 phone band connected"                   GET /relay/info  -> LAN addresses, port, local-only?                    ghost + arrow + words + edge flash
```

Everything on the server is in memory. A room exists while it has a listener. Nothing is written, logged or sent outside the server's own network.

Why a relay inside the app server and not WebRTC or a hosted service: the station and the phone then need no signalling server, no STUN or TURN, no account and no internet. The server that serves the page is already reachable from the phone (that is how the phone got the page), so the relay needs no extra port or setup. The cost is that a static host cannot run it. The card says so (Requirement 7.3).

Why Server-Sent Events plus POST and not a WebSocket: Node has no built-in WebSocket server, and a dependency is not allowed (Requirement 1.4). SSE and POST are plain HTTP, work through Vite's `connect` middleware in dev and preview, and `EventSource` reconnects by itself.

## Security review: rooms and capability tokens

A security review found that the room code was the only protection: anyone on the network who guessed it could join as a station and send false alerts, and a POST told a caller whether a room existed. It changed the relay as below. Where an older section of this file says otherwise (the hub signature, the routing table, "Room id", "Direction", the first Risks point, Choice 6), this section wins.

- **Only a station creates a room.** `POST /relay/rooms` returns `{ ok, room, stationToken, bandToken }`: a room made on the server and two random 128-bit capability tokens in base64url (22 characters), one per role. A client never picks a room or a token. One client address may hold at most `MAX_ROOMS_PER_CLIENT` (4) rooms.
- **A token for every act.** Joining (`GET /relay/<room>/events?role=&token=`) and posting (`POST /relay/<room>?role=&token=`) need the token of that role. The room code alone lets nobody act. `DELETE /relay/<room>?token=<station token>` closes a room.
- **The station creates its room on a press, not on load.** The Phone band card has a "Pair a phone" pill. It calls `POST /relay/rooms` and keeps `{ room, stationToken, bandToken }` in `sessionStorage` under `banshee-band.relay-room.v2`. A **New room** pill closes the old room (`DELETE`) and makes a new one. Until the press there is no room and no QR code.
- **The phone URL carries the band token:** `http://<host>/phone.html?room=<room>&key=<band token>`, built by `phoneUrl(info, room, key)`. The phone page joins with that key. It never sees the station token.
- **No oracle.** A wrong token and an unknown room get the same answer: `404` `{ "ok": false, "error": "not-found" }`, or, for an event stream (`Accept: text/event-stream`), `200` and one `event: refused` with `{"error":"not-found"}`. A valid POST always answers `{ "ok": true }`, with no delivery count, whether or not the room exists, the token is right, or anyone listens.
- **Rooms do not linger.** A room is dropped when its last listener leaves, or `ROOM_IDLE_MS` (30 s) after its station left, a room that nobody joined included. The plugin calls `hub.sweep()` on a timer. When a room is closed or dropped, the hub hands every listener `{ type: 'closed' }` and the server ends that stream, so no stream outlives its room.
- **Hub API:** `create(room, tokens, owner)`, `join(room, role, token, deliver)`, `publish(room, from, token, message)`, `close(room, stationToken)`, `sweep()`, `counts(room)`, `size()`, with the clock passed in (`createHub({ clock })`), so the hub still holds no timer and reads no global time. `HubEvent` gains `{ type: 'closed' }`.
- **Phone page, room gone.** When its room is gone (the station made a new one, the server restarted, or the key is wrong: the relay does not say which) the page shows "This code no longer works: the station made a new one, or the server restarted. Scan the code on the station again." and does not retry.
- **Still true.** Plain HTTP on a local network: anyone who can read the traffic or the link can use the tokens. The tokens stop guessing and stray posts, not an eavesdropper.

## Hosting over HTTPS behind a proxy (amendment)

The app can run on a public host behind a reverse proxy (Coolify, Traefik, nginx), where the phone reaches it over HTTPS from any network. Requirement 17 states the rules. Where an older section says otherwise (the `/relay/info` shape, `phoneUrl`, the caps, "Docker address" in Risks), this section wins.

- **`/relay/info` gains `publicUrl`**: the value of `BANSHEE_PUBLIC_URL` when it is a valid origin, else `null`. `RelayInfo` and `isRelayInfo` carry it.
- **The phone URL's origin** comes from `phoneOrigin`, in this order: `BANSHEE_PUBLIC_URL`; else the page's own origin when it is not loopback, so the protocol follows the page (HTTPS page, HTTPS phone link); else `publicHost`, or the first LAN address with the port, over plain HTTP. The signature is `phoneUrl(info, room, key, pageOrigin)`, and it still returns `null` when no origin exists or the room is not valid.
- **Public mode** is on when `publicUrl` is set. The card then drops the "same Wi-Fi" line and the "Other addresses" list, because the link works from any network.
- **Caps** are 256 rooms in all, 6 rooms per client and 8 listeners per room (`MAX_ROOMS`, `MAX_ROOMS_PER_CLIENT`, `MAX_LISTENERS_PER_ROOM`).
- **Client address behind a proxy.** The per-client cap counts the socket address. With `BANSHEE_TRUST_PROXY=1` it counts the last `X-Forwarded-For` entry, the one the proxy itself added, but only for a request whose socket address is inside `BANSHEE_TRUSTED_PROXIES` (default `10.0.0.0/8,172.16.0.0/12,192.168.0.0/16,127.0.0.1`, which fits Docker and Coolify behind Traefik). From any other address the header is ignored and the socket address counts, so a client that reaches the port directly cannot choose its own address. The README warns not to publish the port directly while trust is on.
- **Allowed hosts.** `vite preview` answers only for `localhost`, IP addresses and the host names of `BANSHEE_PUBLIC_URL` and `BANSHEE_PUBLIC_HOST` (`preview.allowedHosts`), so DNS rebinding to the relay is refused. A hosted name therefore needs `BANSHEE_PUBLIC_URL` set.
- **Phone page.** It shows the station's urgency words, Low, Medium and Urgent (the old "High" is gone), and the announcement reads "Knock, from the left, urgent". The page keeps its content clear of the edge flash (padding of at least the flash width), and a bad link shows only its one sentence, with no status pill or other controls.
- **Proxy buffering.** The stream is Server-Sent Events, so the proxy must not buffer `text/event-stream`. The relay already sends `X-Accel-Buffering: no`.

Tests: `tests/relay/server.test.ts` (info `publicUrl`, caps, the trusted-proxy rule, allowed hosts), `tests/relay/addresses.test.ts` (`phoneOrigin`, `phoneUrl` with a page origin), `tests/station/phone-card.test.ts` (public mode text) and `e2e/phone-band.spec.ts` (urgency words, edge flash clearance, the bad-link page).

## Files

```
src/relay/
  protocol.ts          ROOM_ALPHABET, ROOM_LENGTH, MAX_*; isRoomId, normaliseRoom, roomIdFromBytes;
                       RelayMessage types; validateMessage, encodeMessage, allowedFrom                  pure
  hub.ts               createHub: join, publish, counts, size                                            pure
  addresses.ts         isLoopback, rankAddresses, phoneUrl, RelayInfo type and isRelayInfo               pure
  qr.ts                encodeQr (version 1-6, level M, byte mode), qrToSvg                               pure
  phone-pattern.ts     phoneVibration, TICK_MS, TICK_GAP_MS, CUE_GAP_MS                                   pure
  phone-view.ts        phoneView (class, side, urgency words, arrow, edge, announcement),
                       phoneLineText, stationStatusText, reconnectDelayMs                                pure
  client.ts            fetchInfo, joinRoom (EventSource + reconnect), postMessage (single flight),
                       loadRoom / newRoom (sessionStorage); the only file with fetch and EventSource     browser
  phone-band-output.ts createPhoneBandOutput                                                             pure with injected deps
  index.ts             public exports and the module comment
scripts/relay-plugin.ts  createRelayHandler, relayPlugin: the Node HTTP side                              Node
src/station/
  phone-card.ts        mountPhoneBand: the Phone band card
  phone-card.css       card styles, tokens only
  format.ts            outputName gains 'phone-band' (edit)
  station.ts           mounts the card, adds the phone-band output to every alert (edit)
src/band/types.ts      kind: ... | 'phone-band' (edit)
src/ui/
  phone-page.ts        the phone page script
  phone-page.css       phone page styles, tokens only
  tokens.css           --bb-qr-bg, --bb-qr-fg (edit)
phone.html             page shell
vite.config.ts         relayPlugin(), phone.html input (edit)
src/pwa/routes.ts      /phone.html page, /relay ignored (edit)
package.json           script dev:phone (edit)
tests/relay/           boundaries, protocol (+property), hub (+property), addresses, phone-pattern (+property),
                       phone-view, qr (+property), reconnect, client, phone-band-output, server, helpers/qr-decode.ts
tests/station/phone-card.test.ts, tests/pwa/routes.test.ts, tests/pwa/build.test.ts, tests/ui/tokens.test.ts   (new or edited)
e2e/                   phone-band.spec.ts, relay.spec.ts (new); a11y.spec.ts, offline.spec.ts, station.spec.ts (edit)
```

The dependency flow of `structure.md` holds: `src/relay` sits beside `band` (it imports `events`, `haptics` types and constants, and the label and type files of `band`). `src/station` and `src/ui` import it. Nothing in `src/` imports `scripts/`. `scripts/relay-plugin.ts` is the only Node file of the feature and imports the pure hub, so the hub is tested with no server and the handler with a real but local one.

## Protocol (`protocol.ts`)

```ts
export const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 characters, no I O 0 1
export const ROOM_LENGTH = 6;
export const MAX_MESSAGE_BYTES = 4096;
export const MAX_LISTENERS_PER_ROOM = 8;
export const MAX_ROOMS = 32;

export type RelayRole = 'station' | 'band';
export type RelayMessage =
  | { v: 1; kind: 'hello'; vibrate: boolean; armed: boolean }
  | { v: 1; kind: 'alert'; class: HapticClass; side: Side; urgency: Urgency; label: string; vibrate: number[] }
  | { v: 1; kind: 'stop' }
  | { v: 1; kind: 'bye' };
export type MessageResult = { ok: true; message: RelayMessage } | { ok: false; error: 'bad-message' };

export function isRoomId(x: unknown): x is string;
export function normaliseRoom(x: unknown): string | null;
export function roomIdFromBytes(bytes: ArrayLike<number>): string;     // RangeError unless length is 6
export function validateMessage(input: unknown): MessageResult;         // never throws
export function encodeMessage(m: RelayMessage): string;
export function allowedFrom(role: RelayRole, kind: RelayMessage['kind']): boolean;
```

- **Room id.** 32 characters and 6 positions give 2^30 (about 1.07 billion) ids. A byte `& 31` picks a character with no bias because 32 divides 256. The alphabet drops `I`, `O`, `0` and `1`, so a room read off a screen or typed by hand is not confused. The id is not a strong secret. It stops two people on one network from landing in each other's room by accident, and it makes a guess by a stranger a 1-in-a-billion try that the room cap (32) makes slow to repeat. This is acceptable for a home or demo network and is said in the README.
- **Validation** is hand-written, not a schema library. Each kind has an exact key list. The validator reads each property once inside a `try`, so a throwing getter or a cyclic object ends as `bad-message`. It builds a new frozen object from the checked values and never returns the input object, so extra data and prototype tricks do not pass through.
- **`vibrate`** is the rhythm. The limits (1 to 64 integers, odd length, each 1 to 65535, sum at most 10000) are looser than the patterns (the alarm has 23 numbers and 3800 ms) and tight enough that a hostile message cannot hold a phone's motor for more than 10 s or fill the 4 KB limit. A largest valid alert is 64 numbers of 5 digits, about 450 bytes.
- **`label`** is for display. It is the class label ("Knock"), is 1 to 40 characters and has no control character (`\u0000-\u001f`, `\u007f`). The phone writes it with `textContent`.
- **Direction.** `allowedFrom` says the station sends `alert`, `stop` and `bye`, and a phone sends `hello` and `bye`. The server rejects a pair that does not fit (`wrong-sender`), so a phone cannot inject an alert into the station's own room by a POST with `role=band`, and the delivered message always matches the sender's role. The role is a claim of the client, not an identity: someone who knows the room can claim `station`. See Risks.
- **Presence** is not a client message. It is a hub event, sent by the server as `event: presence`, so a client cannot fake it.

## Hub (`hub.ts`)

```ts
export type HubEvent =
  | { type: 'message'; message: RelayMessage }
  | { type: 'presence'; station: number; band: number }
  | { type: 'closed' };                                   // security review: the room ended
export type JoinResult =
  | { ok: true; leave(): void }
  | { ok: false; error: 'bad-room' | 'bad-role' | 'not-found' | 'room-full' };   // wrong token and unknown room are both 'not-found'

// security review: the clock is passed in; only create() makes a room; every join and publish needs the role's token
export function createHub(options?: { clock?: () => number; maxListeners?: number; maxRooms?: number }): {
  create(room: string, tokens: { station: string; band: string }, owner: string): { ok: boolean; error?: string };
  join(room: string, role: RelayRole, token: string, deliver: (e: HubEvent) => void): JoinResult;
  publish(room: string, from: RelayRole, token: string, message: RelayMessage): { delivered: number };
  close(room: string, stationToken: string): { ok: boolean };
  sweep(): void;                                          // drops rooms idle for ROOM_IDLE_MS after their station left
  counts(room: string): { station: number; band: number };
  size(): { rooms: number; listeners: number };
};
```

- State is `Map<room, Map<id, { role, deliver }>>` with an increasing integer id per listener, so iteration order is the join order (Map keeps insertion order).
- `join` checks room and role with `isRoomId` and the two role strings, then the limits, then adds the listener, then sends presence to the room. A refused join returns before any change.
- `leave` removes the listener if it is still there, drops the room when it is empty, and sends presence to the rest. A second call does nothing.
- `publish` takes a snapshot of the listeners of the room with the other role, calls each `deliver` inside `try`, removes the ones that throw (running the same code as `leave`, so presence follows), and counts only the successful calls. It never creates a room. It does not validate: the caller did.
- No timer, clock, response or socket is referenced. A listener is a function, so the hub is tested with plain arrays.

Leaving during `publish` or `presence` (a `deliver` that calls `leave`) is safe because both iterate over a snapshot.

## Server (`scripts/relay-plugin.ts`)

```ts
export interface RelayHandlerOptions {
  hub: Hub;
  info(): { addresses: string[]; port: number; listensBeyondLocalhost: boolean; publicHost: string | null };
  heartbeatMs?: number;                     // default 15000, short in tests
}
export function createRelayHandler(o: RelayHandlerOptions): (req: IncomingMessage, res: ServerResponse, next: () => void) => void;
export function relayPlugin(): Plugin;      // configureServer + configurePreviewServer
```

`relayPlugin` creates one hub per call and one handler. In both hooks it calls `server.middlewares.use(handler)`. Because `configureServer` and `configurePreviewServer` run before Vite adds its own middleware (the function does not return a post hook), `/relay/...` is answered before the HTML fallback. The handler passes every path outside `/relay` to `next()` at once and touches nothing else.

`info()` reads the live server each time: the port and the bound address come from `server.httpServer.address()` (`{ address, port }`), so `--port`, `--host`, a port that Vite moved and `strictPort` are all reported as they are. `listensBeyondLocalhost` is `!isLoopback(address)`. The addresses come from `rankAddresses(os.networkInterfaces())`. `publicHost` comes from `process.env.BANSHEE_PUBLIC_HOST`, accepted only when it matches `^[A-Za-z0-9.-]+(:[0-9]{1,5})?$`.

### Routing

| Request | Result |
|---|---|
| `GET /relay/info` | `200` JSON of Requirement 4.2 |
| `POST /relay/rooms` | `200 { ok, room, stationToken, bandToken }` (security review), or a refusal when the client already holds 4 rooms |
| `DELETE /relay/<room>?token=<station token>` | closes the room, `{ ok: true }`; a wrong token and an unknown room get the same answer |
| `GET /relay/<room>/events?role=…&token=…` | SSE stream (4.3), or `400` bad-room / bad-role, `429` room-full, `404 not-found` (an `event: refused` for an event stream) for a wrong token or an unknown room |
| `POST /relay/<room>?role=…&token=…` | `{ ok: true }` for a valid message, always, or a `400` code of 4.6 |
| other path under `/relay/` | `404` `{ ok: false, error: 'not-found' }` |
| right path, other method | `405` with `Allow` |
| path outside `/relay` | `next()` |

Path matching splits `url.pathname` on `/` and uses exact segments. A `..` or encoded slash cannot reach another branch, because a room is accepted only when `isRoomId` says so.

### The POST body

The handler checks the content type first (`application/json`, with an optional charset). It then reads the body from the stream, counts bytes while reading, and stops at `MAX_MESSAGE_BYTES`: it removes its `data` listener, answers `400 too-large` and calls `req.destroy()` after the response is flushed (`res.end(body, () => req.destroy())`), so a client that keeps sending cannot hold memory. It does not trust `Content-Length`; it uses it only to answer early when it is already over the limit. The bytes are decoded as UTF-8 with `TextDecoder('utf-8', { fatal: true })` (a bad sequence is `bad-json`), parsed with `JSON.parse` inside `try`, and handed to `validateMessage`. The `delivered` count is the result of `hub.publish`.

### The stream

```
HTTP/1.1 200 OK
Content-Type: text/event-stream
Cache-Control: no-cache, no-transform
Connection: keep-alive
X-Accel-Buffering: no

retry: 2000

event: presence
data: {"station":1,"band":0}

event: message
data: {"v":1,"kind":"alert","class":"knock","side":"left","urgency":"medium","label":"Knock","vibrate":[70,100,70]}

: ping
```

- The handler calls `res.flushHeaders()` and writes the `retry` line, then joins the hub. The join sends the first presence. The listener's `deliver` writes `event:` and `data:` lines. JSON has no raw newline, so a `data:` line is always one line.
- A `setInterval` of `heartbeatMs` (unref'd) writes `: ping`. The interval, the hub listener and the response listeners are removed together by one `cleanup()` that is idempotent and runs on `close`, `error` and `finish` of the response and `aborted` of the request.
- Slow readers: before each write the handler checks `res.writableLength`. Over 64 KB it runs `cleanup()` and `res.destroy()`. A write that returns `false` is allowed (Node buffers it), but the length check stops the growth.
- Messages are small and rare (one per alert, at most one per class per 3 s per the engine's rate limit), so a simple write per event is enough.

### Error handling

Every branch ends in a response or `next()`. The whole handler body is in `try/catch`; the catch answers `500 internal` if headers are not sent, and otherwise ends the response. `req.on('error')` and `res.on('error')` are attached to every request that is read, and they call `cleanup()`. Error bodies come from a fixed table of codes (`{ ok: false, error }`), never from the input or an exception message. The plugin logs nothing: a failure that happens in the relay shows as a status code to the client, and the card states the reason in words.

### What the relay does on a static host or behind another server

Nothing: on a static host the `GET /relay/info` request returns a `404` or the app's `index.html`. The station treats both as "no relay" (`isRelayInfo` is false for HTML), and makes no more relay calls.

## LAN addresses (`addresses.ts`)

```ts
export function isLoopback(address: string): boolean;
export function rankAddresses(interfaces: Record<string, readonly { address: string; family: string | number; internal: boolean }[] | undefined>): string[];
export interface RelayInfo { ok: true; v: 1; addresses: string[]; port: number; listensBeyondLocalhost: boolean; publicHost: string | null }
export function isRelayInfo(x: unknown): x is RelayInfo;
export function phoneUrl(info: Pick<RelayInfo, 'addresses' | 'port' | 'publicHost'>, room: string, key: string): string | null;   // security review: key is the band token
```

`family` is `'IPv4'` in older Node and `4` in newer; `rankAddresses` accepts both. Ranking is by the first match of `192.168.`, `10.`, `172.16.`–`172.31.`, else last, stable inside a group. `isRelayInfo` checks every field's type and range (`port` an integer from 1 to 65535, addresses strings that match an IPv4 pattern), so a page that answers with something else is "no relay".

**Docker.** In a container the interfaces are the bridge network (`172.17.x.x`), which a phone cannot reach, and a published port can differ from the container's port. The host's LAN address cannot be found from inside. `BANSHEE_PUBLIC_HOST` is the fix, set by the user at `docker run`. The README says so, and the card's "Other addresses" list shows the detected ones for a computer that is on several networks. The default Docker command (`-p 4173:4173`) binds the published port on every host interface, so the phone can reach it once the URL has the host's LAN address.

## QR code (`qr.ts`)

Only what this feature needs is built: byte mode, error correction level M, versions 1 to 6 (21 to 41 modules). A URL of the form `http://192.168.100.100:5173/phone.html?room=ABCDEF` is 51 bytes, so version 4 (62 bytes). The longest accepted text is 106 bytes, so a `publicHost` of up to about 77 characters still fits, and anything longer gives `null` (the card shows the URL as text and no QR code).

```
data bits:   0100 (byte mode) | length (8 bits) | bytes | 0000 terminator | pad to byte | pad bytes EC 11 EC 11 ...
blocks (level M), data codewords x blocks and EC codewords per block:
             v1 16x1,10   v2 28x1,16   v3 44x1,26   v4 32x2,18   v5 43x2,24   v6 27x4,16     (ISO/IEC 18004 table 9)
interleave:  data codewords column by column over the blocks, then the EC codewords the same way
place:       finder x3 + separators, timing row and column, alignment patterns (v2 and up), dark module, format areas, then data in the zigzag
mask:        all 8, penalty rules 1-4, lowest total wins (first on a tie)
format:      level M (00) + mask (3 bits), BCH(15,5) with generator 0x537, xor 0x5412
```

- GF(256) uses the polynomial `0x11D`. The tables (`exp`, `log`) are built once at module load by a loop. The Reed-Solomon generator polynomial of degree `n` is the product of `(x - 2^i)` for `i` in `0..n-1`. The remainder of the data polynomial divided by it gives the EC codewords.
- The block table is data, with the source named in a comment (ISO/IEC 18004:2015, table 9, level M). The builder checks the totals: data plus EC codewords equal the total codewords of the version (26, 44, 70, 100, 134 and 172).
- Alignment pattern centres for versions 2 to 6 are `[6,18]`, `[6,22]`, `[6,26]`, `[6,30]` and `[6,34]`: the pattern is drawn at each pair except where it would touch a finder. Versions 1 to 6 need no version-information blocks (those start at version 7), which is the reason for the cap.
- The encoder returns `null` for text over 106 bytes. It never throws: `TextEncoder` handles any string, lone surrogates included (they become U+FFFD).
- `qrToSvg(qr, { dark, light })` builds `<svg xmlns viewBox="0 0 N N" shape-rendering="crispEdges"><rect width="N" height="N" fill="L"/><path fill="D" d="M x y h1 v1 h-1 z …"/></svg>` with `N = size + 8`. Horizontal runs of dark modules are merged into one `h` of the run's length, so the path stays short. `dark` and `light` are strings the caller passes (`var(--bb-qr-fg)` and `var(--bb-qr-bg)`), so the file has no colour of its own and no hex value.
- The plate: `--bb-qr-bg` is a light colour and `--bb-qr-fg` a near-black, the same in both themes. The card draws the SVG with a 4-module quiet zone from `qrToSvg` and no extra border. This is the one place that does not follow the theme, on purpose, because a QR code needs a dark-on-light contrast to scan. The design file says so.

**How the QR code is checked without a library.** `tests/relay/helpers/qr-decode.ts` is a small decoder written for the tests: it finds the size, reads and corrects nothing, reads the 15 format bits (and checks them against the table of 8 literals), unmasks, walks the data modules in the standard zigzag skipping function patterns (computed again by its own function, from the standard, not copied from the encoder), de-interleaves with the block table, checks that each block's remainder is zero, and parses the byte-mode header. A round trip then fails if the encoder places, masks, interleaves or protects the data wrongly. The decoder shares the block table and GF tables with the encoder's data, so an error in a table is not caught by it; the literal checks of the generator polynomial and of the format table cover that, and task 4 checks the screenshot with a real decoder (`zbarimg`, or OpenCV through `python3`) if one is installed. If none is, the builder states in the commit summary that no third-party scanner read the code.

## Station card (`phone-card.ts`)

```
+-------------------------------------------------------------+
| Phone band                                       [New room] |
| Use a phone on the same Wi-Fi as a vibrating band.          |
|  +----------+   http://192.168.1.23:5173/phone.html?room=K7M2XQ |
|  |  QR      |   Waiting for a phone                          |
|  |  code    |   Ready to vibrate                             |
|  +----------+   > Other addresses                            |
| Banshee Band is an aid, not a safety device. ...             |
+-------------------------------------------------------------+
```

- `mountPhoneBand(container, deps)` returns `{ output, destroy }`. `deps` carries the relay client functions, the settings and the storage, so the card is tested with fakes. `output` is the `phone-band` output (Requirement 8), created with `connected: () => presence.band > 0`.
- State is one object `{ phase, info, room, presence, hello }` and a pure function `stationStatusText(state)` returns the line of 7.3. The card re-renders only text and the QR SVG on a state change. QR is re-encoded only when the URL changes.
- Status words: one line in a `role="status"` region. A change of count ("Waiting for a phone" to "1 phone band connected") is a polite announcement. The state is in words, never colour alone. A small glyph (phone outline, filled when a phone is connected, dashed when not) supports the words and is `aria-hidden`.
- The room is created in `client.ts` (`loadRoom(storage, randomBytes)`), kept in `sessionStorage`, and passed to the card. **New room** calls `newRoom`, closes the stream, joins the new room and clears the "last phone" line.
- `pagehide` posts `bye` and closes the stream. This is best effort: the server also notices the closed connection.
- Layout: below Try a sound on desktop, in the same column as the Listen card, and in the dock's scroll area on a phone. Its position is decided by the screenshots (task 10). At 390 px the QR code is at least 176 px wide so a second phone camera can read it from the screen.

The station adds the output in `station.ts`:

```ts
const outputsNow = () => [...outputsFor(effective(), { simulator, phone, band: band.output }), ...(phoneBand.output.available() ? [phoneBand.output] : [])];
```

`apply()` stops outputs no longer in the list as it does today. `urgencyOf` is `(c) => URGENCY_BY_CLASS[c]` from `src/station/pipeline.ts`, injected so `src/relay` does not import `station`.

**Intensity 0 and settings.** `createPhoneBandOutput` posts nothing when every level is 0, as the phone output does, so strength 0 stays silent on the phone band too. The class on/off switch and the loudness level work before the outputs, so they apply to the phone band with no code. Buzz on does not apply (Requirement 8.6): a connected phone is an explicit act. This is listed under "Choices" below.

## Phone band output (`phone-band-output.ts`)

```ts
export interface PhoneBandDeps { post(m: RelayMessage): void; urgencyOf(c: HapticClass): Urgency; connected(): boolean }
export function createPhoneBandOutput(d: PhoneBandDeps): HapticOutput {
  return {
    kind: 'phone-band',
    available: () => d.connected(),
    play(c) {
      if (!d.connected() || c.segments.every((s) => s.left === 0 && s.right === 0)) return;
      try { d.post({ v: 1, kind: 'alert', class: c.class, side: c.side, urgency: d.urgencyOf(c.class), label: classLabel(c.class), vibrate: [...c.vibrate] }); } catch { /* ignore */ }
    },
    stop() { if (!d.connected()) return; try { d.post({ v: 1, kind: 'stop' }); } catch { /* ignore */ } },
  };
}
```

`label` is `classLabel(class)` and not the event's AudioSet `label`: the output sees only the command, and the plain label is what the phone shows. The AudioSet name never leaves the station (consistent with the haptic-outputs rule that outputs do not show the event label).

`client.postMessage` is the `post` of the real card. It keeps `{ inFlight, pending }` like the wristband link: one request at a time, the newest waiting message wins, a `stop` replaces a waiting `alert`, a failure is swallowed. Posting is `fetch('/relay/ROOM?role=station', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: encodeMessage(m), keepalive: false })`.

## The phone vibration pattern (`phone-pattern.ts`)

```ts
export const TICK_MS = 40;       // one tick: the shortest pulse of the pattern language
export const TICK_GAP_MS = 90;   // gap between the two ticks of "right" (above the 80 ms minimum)
export const CUE_GAP_MS = 160;   // gap between the cue and the rhythm
export function phoneVibration(side: Side, rhythm: readonly number[]): number[] {
  if (side === 'left') return [TICK_MS, CUE_GAP_MS, ...rhythm];
  if (side === 'right') return [TICK_MS, TICK_GAP_MS, TICK_MS, CUE_GAP_MS, ...rhythm];
  return [...rhythm];
}
```

```
left    ▮ ·· [rhythm]            40, 160, ...rhythm
right   ▮ · ▮ ·· [rhythm]        40, 90, 40, 160, ...rhythm
centre  [rhythm]                 unchanged
```

- The arrays alternate on and off, starting with on, as `navigator.vibrate` reads them. A rhythm starts and ends with a pulse, so the cue (even length) leaves the result starting and ending with a pulse and odd in length.
- A tick of 40 ms is the shortest pulse the pattern language allows, so it stays above what a phone motor produces. Many phone motors need 30 ms or more to start; a tick could feel weak on cheap phones. This is a limit of the hardware and is in the README as "ticks may be faint on some phones".
- Pattern language fit (`.kiro/steering/pattern-language.md`): rhythm is unchanged (it is the tail), intensity is not used (the phone cannot set one), the side is encoded by the cue only, and the minimum gap (80 ms) holds in the cue. The steering text says "the rhythm stays the same across sides", which is true here for the rhythm that follows the cue. The steering file also says the phone fallback has no side control: this feature adds a count cue for the phone-band path only. The `PATTERN_CLASSES` distinctiveness test does not see the cue, because it is added after the engine. The steering file should get one sentence about it; this spec does not edit steering (task 12 does).
- The longest result is the alarm with the right cue: 3800 + 330 = 4130 ms.
- Why a tick count and not tick length or position: a count is the easiest thing to tell apart on a wrist or in a pocket, and zero ticks for centre and unknown keeps the plain rhythm (a phone that cannot tell the side behaves as the existing phone output).

## The phone page (`phone.html`, `phone-page.ts`)

State machine, one object, one `render()`:

```
page:      invalid-room | ready
stream:    connecting -> open -> (error) reconnecting -> open ...        'full' on 429
presence:  { station, band }
armed:     false -> true (the first tap)
canVibrate: typeof navigator.vibrate === 'function'
last:      the last alert or null
```

Layout at 390 x 844 (a column that fills the screen, `min-height: 100dvh`):

```
+------------------------------+
| Phone band      [Day | Night]|   h1 and the theme control
| (● Station connected)        |   status pill: glyph + word + tint
|                              |
|  Tap once so this phone is   |   before the tap
|  allowed to vibrate.         |
|  [   Wear the band   ]       |   primary pill, 56 px
|                              |
|          ( ghost )           |   after an alert: the class ghost, large
|            <==               |   arrow, 96 px
|   Knock                      |   class word, display size
|   Left · Medium urgency      |
|                              |
| One motor: the side is the   |   shown after the tap
| number of ticks before ...   |
| Banshee Band is an aid ...   |
+------------------------------+
 | edge flash (left) 16 px wide, 800 ms
```

- **Tap and vibrate.** Browsers allow `navigator.vibrate` only after the frame has had a user activation (Chromium: sticky activation, so one tap is enough for later calls from an `EventSource` handler). The page calls `navigator.vibrate(1)` in the tap handler. A 1 ms vibration is imperceptible and records that vibration is allowed. Where a browser refuses a later call, `vibrate` returns `false` and the page ignores it: the visual and text forms still show.
- **No vibration.** `canVibrate` false (iPhone Safari): no pill, one line (10.9), `hello` with `vibrate: false`, all else as normal.
- **Alert handler** (called from the stream's `message` event): `validateMessage(JSON.parse(data))`, accept only kinds `alert`, `stop`, `bye` (the band role may receive these), then for an alert:
  1. `navigator.vibrate(phoneVibration(side, vibrate))` when armed (as a method call, in `try`).
  2. `last = alert`, `render()`: the ghost is `createGlyph(class, urgency)` from `src/ghosts` scaled by CSS to about 160 px, the arrow is an inline SVG chosen by `phoneView(alert).arrow`, the words come from `phoneView`.
  3. Set `data-edge` and start an 800 ms timer that sets `none` (a newer alert restarts it).
  4. Set the live region to `announcement` (cleared first and set in a microtask so a repeated identical alert is read again, as the simulator does).
- **`phoneView(alert)`** returns `{ classWord, sideWord, urgencyWord, arrow, edge, announcement }`:

  | side | sideWord | arrow | edge | announcement tail |
  |---|---|---|---|---|
  | left | Left | left | left | from the left |
  | right | Right | right | right | from the right |
  | centre | Centre | centre (up) | both | from the centre |
  | unknown | Side unknown | unknown (dashed ring and `?`) | none | side unknown |

  Announcement: `${classWord}, ${tail}, ${urgency} urgency` in lower case for urgency, for example "Knock, from the left, medium urgency".
- **Why "Centre" and not "Ahead".** A centred sound means the two microphones heard it equally. It does not mean in front (the README says two microphones cannot tell front from back). The arrow points up because an upward arrow is the neutral "both" mark; the word says "Centre". Choice listed below.
- **Edge flash.** Two fixed, `pointer-events: none` elements, `.bb-phone__edge--left` and `--right`, 16 px wide on the viewport edge, filled with `--bb-color-accent`. `data-edge` on the root shows one, both or none. A fade-out uses `opacity` over `--bb-motion-fast` normally and `transition: none` under reduced motion, as the simulator bars do. The flash is a single event per alert, so the 3 Hz limit holds because the engine's rate limit is one alert per class and side per 3 s, and the page does not re-flash on its own.
- **Wake lock.** After the tap, `navigator.wakeLock?.request('screen')` in `try`, and again on `visibilitychange` when visible. It only exists on HTTPS or localhost, so on the plain-HTTP LAN page it is usually absent; that is fine and said in the README.
- **Status pill states:**

  | State | Word | Glyph | Tint |
  |---|---|---|---|
  | `connecting` | Connecting… | open circle | neutral |
  | `connected` | Station connected | filled dot | accent |
  | `no-station` | Station not found | dashed ring | neutral |
  | `reconnecting` | Reconnecting… | open triangle | neutral |

  (Glyphs reuse the shapes of the status-pill table in `design/DESIGN.md`; the builder picks the matching existing ones.)
- **Reconnect.** `joinRoom` in `client.ts` wraps `EventSource`:

  ```ts
  export function reconnectDelayMs(attempt: number): number { return [1000, 2000, 4000][attempt] ?? 5000; }
  ```

  On `error`, if `source.readyState === EventSource.CLOSED` the client closes it and opens a new one after `reconnectDelayMs(attempt++)`. If it is `CONNECTING` the browser is already retrying (with the server's `retry: 2000`) and the client only reports `reconnecting`. On the first presence after an open, `attempt` is reset to 0 and the page sends `hello`. A browser does not expose the status of a failed `EventSource` (it reports only an `error`), so a full room needs another signal. The handler decides by header: a request with `Accept: text/event-stream` (which `EventSource` always sends) for a refused join gets `200`, one `event: refused` with `data: {"error":"room-full"}` (or `too-many-rooms`), and the stream ends. The client reads `refused`, stops retrying and reports `full`. Any other request (curl, a test) gets the `429` JSON of 4.6. See "Choices".
- **Invalid room.** `normaliseRoom` fails: the line of 10.2, no relay call, the theme control and the footer still work.
- **Theme.** The page uses the shared theme control and bootstrapping (as `band.html`). The builder reads `band.html` and `src/ui/band-page.ts` first and reuses the control.
- **Contrast.** Arrow and ring use `--bb-color-accent` on the card surface (3:1 pairs of the contrast table). The edge flash uses the accent against the page canvas; the builder adds any missing pair to the table and to `tests/ui/contrast.test.ts`. Words use `--bb-color-text`.

## Error handling

| Where | Problem | What happens |
|---|---|---|
| server | bad room, role, type, JSON, message, sender, size | `400` + code, nothing stored, server keeps running |
| server | room full or too many rooms | `429` JSON, or an SSE `refused` event for `EventSource` |
| server | thrown error | `500 internal`, listeners cleaned up |
| server | client reads too slowly | listener removed, connection destroyed |
| station | `/relay/info` fails or is not JSON | card says "no relay", no more relay calls |
| station | stream drops | "Lost the phone relay. Reconnecting…", reconnect by `reconnectDelayMs` |
| station | `post` fails | swallowed; the alert still plays on the other outputs |
| phone | `navigator.vibrate` throws or returns `false` | ignored; visual and text forms show |
| phone | no vibration API | one-line notice, no pill |
| phone | bad message on the stream | ignored |
| phone | no station in the room | "Station not found", keeps listening |

An alert never depends on the relay: the engine, the simulator, the phone vibration and the wristband run first and unchanged. A relay failure only means the phone band does not buzz, and the card's status says so.

## Testing strategy (Requirement 14)

| Layer | What | Where |
|---|---|---|
| Boundaries | pure files use no DOM, Node or clock; `fetch` and `EventSource` only in `client.ts`; Node only in the plugin | `tests/relay/boundaries.test.ts` |
| Unit: protocol | alphabet, room ids, each message kind and each rejection, `allowedFrom` table, size bound | `tests/relay/protocol.test.ts` |
| Property: protocol | `validateMessage` never throws on any generated JSON, cyclic or getter-throwing input; accepted messages round trip and are at most 4096 bytes; `roomIdFromBytes` gives valid ids for any 6 bytes and `bytes[i] & 31` indexes | `tests/relay/protocol.property.test.ts` |
| Unit: hub | joins, limits, presence, publish to the other role, throwing `deliver` | `tests/relay/hub.test.ts` |
| Property: hub (model-based) | random join, leave and publish sequences keep the invariants of 14.3 against a simple array model | `tests/relay/hub.property.test.ts` |
| Unit: addresses, view, pattern | literal tables and strings | `addresses.test.ts`, `phone-view.test.ts`, `phone-pattern.test.ts` |
| Property: pattern | tail is the rhythm, odd length, gaps at least 80 ms, sums, input unchanged | `phone-pattern.property.test.ts` |
| Unit and property: QR | sizes, capacity, patterns, format table, generator polynomial, round trip through the independent decoder, determinism | `qr.test.ts`, `qr.property.test.ts`, `helpers/qr-decode.ts` |
| Integration: server | the real handler on an ephemeral port: info, SSE, two rooms, every 400 and 429 case, oversize chunked body, closed streams, 9th listener | `tests/relay/server.test.ts` |
| Unit: client and output | fake `fetch`, `EventSource`, storage and scheduler | `client.test.ts`, `reconnect.test.ts`, `phone-band-output.test.ts` |
| Unit: station | status text for each state, `phoneLineText`, `outputName` | `tests/station/phone-card.test.ts`, existing format tests |
| PWA | `/phone.html` is a page, `/relay/*` is ignored, `dist/phone.html` is in the precache | `tests/pwa/routes.test.ts`, `build.test.ts` |
| e2e | two contexts at 390 x 844 (the main test), the HTTP relay on dev and preview, the card with a faked info, a11y in both themes, screenshots | `e2e/phone-band.spec.ts`, `relay.spec.ts`, `a11y.spec.ts` |

Property test highlights:

- **Hub model.** A model of `rooms: Map<room, {role, id}[]>` is updated beside the real hub for each generated step (`join(room, role)`, `leave(index)`, `publish(room, from)`). After each step the test compares `counts`, `size`, the `delivered` number against the model, and checks that each recorded delivery went to a listener of the other role in the same room, once. Steps use 3 rooms and a limit of 3 listeners and 2 rooms in half the runs, so the limits are hit often. A fake `deliver` that throws on a flag is mixed in.
- **Message fuzz.** `fc.anything()` and `fc.object()` plus targeted mutations of a valid message (drop a key, add a key, change a type, push a number out of range) must give `ok: false` for every mutation that breaks a rule, and `ok: true` only when a reference check written plainly in the test agrees.
- **QR round trip.** `fc.string()` filtered to at most 106 UTF-8 bytes, and URLs built from `phoneUrl` with random addresses, ports and rooms.
- **Pattern.** Rhythms are generated as odd-length arrays of integers 40 to 5000 and sides from the four.

The two-context Playwright test needs the real relay, so it runs against the dev server on 5287 (`bun run dev --port 5287`, loopback only). The relay works there: only the "listens beyond localhost" flag is false, so the QR code is checked in a separate test with `/relay/info` faked through `page.route`. The preview server on 5288 is covered by `e2e/relay.spec.ts` over plain HTTP requests (a preview build runs the same plugin).

## Risks and open points

- **The room code is no longer the protection (amended by the security review).** Joining and posting need a 128-bit capability token per role, and only a station creates a room (see "Security review" above). Remaining risk: the link and the traffic are plain HTTP on the local network, so anyone who can read them can use the tokens, and anyone holding the band token can read the alerts of that room. A guess of a token is not feasible, a wrong token and an unknown room look the same, and a room is dropped 30 s after its station left. This is acceptable for a home or demo network and is said in the README; it is not for a public Wi-Fi.
- **Alert metadata is derived data.** `privacy.md` says no remote logging of derived features. The relay sends class, side, urgency and rhythm over the local network to a device the user opened on purpose, keeps nothing and never logs. This differs from "never leaves the device" and is stated in the README ("nothing leaves the local network").
- **Plain HTTP.** The phone page is served over `http://<LAN>:<port>`, an insecure context. `navigator.vibrate` and `EventSource` work there in Chromium (vibration needs only a user activation). Wake Lock and the service worker do not, so the page can sleep, and the install and offline features do not apply to the phone page. A locked phone or a background tab may not buzz.
- **Android power saving** can throttle timers and stop vibration in a hidden tab. Nothing to do in the page; the README says to keep the screen on.
- **Phone motors.** A 40 ms tick may be faint or missing on a phone with a slow motor. The rhythm after it still shows the class.
- **iPhone.** Safari has no `navigator.vibrate`. The page shows the alert only, and says so.
- **Proxy buffering.** Behind a reverse proxy that buffers responses, SSE messages arrive late. `X-Accel-Buffering: no` handles nginx. Not a concern on a home network.
- **Docker address.** The container cannot know the host's LAN address (Requirement 5.4). Setting `BANSHEE_PUBLIC_HOST` is manual. Testing it needs a Docker daemon; the e2e does not run Docker. The unit tests cover the URL logic, and the builder runs one manual check if Docker is available and writes the result in the commit summary.
- **QR scanning.** Verified by the independent test decoder and, where installed, a real decoder on the screenshot. Not verified with a phone camera.
- **Real phone.** The two-context test stubs `navigator.vibrate`. A real motor has not been felt. The README says so until it has been.
- **Steering text.** `pattern-language.md` says the phone has no side control. The new cue is a counted prefix on this path. Task 12 adds one sentence to that file so steering matches the code.
- **Service worker.** The existing cache-first rule would cache `/relay/info` and break the stream. Requirement 12.1 and its test prevent it. This is the one change to existing code behaviour that a mistake would hurt most, so it comes with its own test before the plugin task.

## Choices (listed for a yes or no)

1. **"Centre" and not "Ahead".** The arrow for a centred sound points up, and the word is "Centre", because the README says two microphones cannot tell front from back. The request asked for "ahead"; this changes the word only.
2. **`label` is the class label** ("Knock"), not the AudioSet name from the model. The output sees only the command, and the plain label is what the phone needs.
3. **The phone band ignores Buzz on.** A connected phone buzzes whatever Buzz on says; the class switches, the loudness levels and the strength setting still apply. The alternative, a fourth Buzz on choice, would add an option to the Settings sheet and to the intro.
4. **`hello` and `bye` carry the phone's state** (`armed`, `vibrate`) for one extra line on the card ("Ready to vibrate", "Screen only: …"). Presence, not these messages, gives the count.
5. **Presence and `refused` are server events** and not message kinds, so a client cannot fake them. The four message kinds are as requested.
6. **A `429` for a full room** (the request said "at most 8 listeners" and "bad input gets a 400", and a full room is not bad input). `EventSource` clients get the same fact as an `event: refused`, because a browser does not expose the status of a failed `EventSource`. After the security review the same holds for `not-found` (a wrong token or an unknown room).
7. **Versions 1 to 6 of the QR code**, level M. This avoids the version-information blocks of version 7 and up, and fits any URL of up to 106 bytes.
8. **New tokens** `--bb-qr-bg` and `--bb-qr-fg`, the same in Day and Night, for the scan plate.
