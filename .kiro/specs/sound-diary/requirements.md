# Requirements: Sound diary

## Introduction

The station shows each alert and then lets it fade. A person who wants to know "what did I miss today?" has nothing to look at. The Sound diary is a card below the first view that keeps today's alerts on this device, counts them per sound and per side, and lays them out on a timeline of the day.

The diary stores class, side, urgency and time of each alert, and nothing else: never audio, never a confidence, loudness or label. It lives in this browser's `localStorage` and goes nowhere. The station stays an aid and not a safety device.

Read before this spec: `.kiro/steering/privacy.md`, `accessibility.md` and `structure.md`, `.kiro/specs/listening-station/requirements.md` and `.kiro/specs/station-polish/requirements.md`.

Terms:

- **Entry**: one alert as stored: `cls` (one of the seven sound classes), `side` (`left`, `centre`, `right` or `unknown`, the value `sideOf` gave), `urgency` and `at` (epoch ms).
- **Today**: the local calendar day of the current time. A new day starts at local midnight.
- **Diary card**: the card `[data-card="diary"]` titled "Sound diary".

## Requirements

### Requirement 1: The diary keeps entries on this device only

**User story:** As a user, I want my day's alerts remembered after a reload, without anything leaving my device.

#### Acceptance criteria

1. THE diary SHALL store its entries as a JSON array under the `localStorage` key `banshee-band.diary.v1`, and nowhere else.
2. EACH stored entry SHALL hold exactly `cls`, `side`, `urgency` and `at`. THE diary SHALL NOT store audio, a confidence, a loudness, a label or an event id.
3. WHEN the page loads, THE diary SHALL read the stored entries, drop any that are not valid entries, and keep those of today.
4. WHEN the stored text is missing, is not JSON, is not an array, or storage throws or is blocked, THE diary SHALL start empty and SHALL NOT throw.
5. WHEN storage cannot be written, THE diary SHALL keep working for the open page.

### Requirement 2: Today only, at most 500 entries

#### Acceptance criteria

1. WHEN an entry is added, THE diary SHALL keep only the entries of the entry's local day, so an entry of yesterday never counts today.
2. WHEN the local clock passes midnight, THE next alert SHALL start a new day: the earlier entries are dropped.
3. THE diary SHALL hold at most 500 entries. WHEN a 501st is added, THE oldest entry SHALL be dropped.
4. THE diary SHALL keep entries in the order they were added.

### Requirement 3: Counts per sound and per side

#### Acceptance criteria

1. THE Diary card SHALL list, for each sound class that has at least one entry today, its glyph, its name (as `CLASS_NAMES`) and its number, in the order of the seven classes.
2. THE Diary card SHALL list, for each side that has at least one entry today, its name (Left, Centre, Right or Side unknown) and its number, in that order.
3. THE sum of the sound counts and the sum of the side counts SHALL both equal the number of entries of today.

### Requirement 4: A timeline of the day

#### Acceptance criteria

1. THE Diary card SHALL show a timeline with one row for each of Left, Centre and Right. AN entry with side `unknown` SHALL be on the Centre row, drawn with a dashed outline.
2. EACH entry SHALL be a small ghost glyph of its class and urgency, placed along its row by its time, from the first alert of today (at the start) to now (at the end). WHEN the first alert is the only one, or now is not later than the first alert, it SHALL be at the start.
3. AN urgent entry SHALL use the urgent glyph (the urgent colour, the larger size and the heavier outline of `createGlyph`), so urgency is never told by colour alone.
4. EACH entry SHALL have a text equivalent for screen readers in a list, in the form "Knock, left, medium, 14:32" (class, side, urgency, local time as 24-hour HH:MM). THE glyph itself SHALL be hidden from screen readers.
5. THE card SHALL show the time of the first alert and the time of now as text under the rows.

### Requirement 5: Empty state and Clear diary

#### Acceptance criteria

1. WHILE the diary has no entries today, THE Diary card SHALL show the text "Today's sounds will collect here." and no counts, no timeline and no Clear diary button.
2. WHILE it has entries, THE card SHALL show a "Clear diary" button, a secondary pill, a real `<button type="button">` of at least 44 px.
3. WHEN Clear diary is pressed, THE diary SHALL empty at once, with no confirmation, SHALL write the empty list to storage, and SHALL move the keyboard focus to the card's heading so it is not lost.

### Requirement 6: Every shown alert is added

#### Acceptance criteria

1. EVERY alert the station shows, from Play the demo, from Try a sound and from listening, SHALL be added to the diary with the side from `sideOf` and the urgency of the event.
2. A run the settings muted, which shows no alert, SHALL NOT be added.
3. AFTER Play the demo on an empty diary, THE diary SHALL count Knock 1, Doorbell 1, Baby 1 and Left 1, Right 1, Centre 1.

### Requirement 7: Place, look and access

#### Acceptance criteria

1. FROM 720 px, THE Diary card SHALL span the full width of the page grid, directly above the Pipeline card. Below 720 px it SHALL be one card in the column, above the Pipeline card.
2. THE Diary card's styles SHALL use design tokens only: no colour, size or time literal, and no animation or transition.
3. THE card SHALL be a section named by its heading "Sound diary". THE counts and each timeline row SHALL be lists with an accessible name. THE only Tab stop in the card SHALL be the Clear diary button (the heading takes focus by script only, with `tabindex="-1"`).
4. THE card SHALL pass the axe audit (WCAG 2.0 A and AA, 2.1 AA) in Night, and SHALL NOT make the page scroll sideways at 390 px.
5. THE diary SHALL make no network request.
