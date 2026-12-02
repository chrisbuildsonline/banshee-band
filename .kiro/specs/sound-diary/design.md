# Design: Sound diary

## Files

- `src/station/diary.ts` (model, no DOM): `DIARY_STORAGE_KEY`, `DIARY_MAX` (500), `DiaryEntry`, `DiaryStorage`, `startOfDay`, `parseEntries`, `todays`, `addEntry`, `diaryCounts`, `timelineFraction`, `timelineRow`, `entryText`, `loadDiary`, `saveDiary`. It uses `Date` only to find local midnight, takes the clock and the storage as arguments, and imports only `../events`, `../haptics` (types), `../ghosts` (`listItemText`) and `./format` (`formatClock`).
- `src/station/diary-view.ts`: `mountDiary(card, { storage, now })` builds the card inside `card` and returns `{ add, clear, entries }`.
- `src/station/diary.css`: card styles, tokens only. Imported by `diary-view.ts`.
- `src/station/station.ts`: creates the card (`data-card="diary"`, class `bb-card bb-station-diary`) before the Pipeline card, mounts it with `browserStorage()` and calls `diary.add` in `show()` after the alert is shown.
- `src/station/station.css`: from 720 px the card is `grid-column: 1 / -1; grid-row: 6`, and the Pipeline card moves to row 7.

## Model

- Storage value: `JSON.stringify(entries)`, an array of `{ cls, side, urgency, at }`.
- `parseEntries(text)`: `null`, bad JSON or a non-array give `[]`; each item is kept only if `cls`, `side` and `urgency` are known values and `at` is a finite number of at least 0. Only those four fields are copied, so extra fields in storage are dropped. At most the last 500 are kept.
- `startOfDay(at)`: `new Date(at)` with `setHours(0, 0, 0, 0)`, in local time.
- `todays(entries, now)`: entries whose `startOfDay` equals `startOfDay(now)`.
- `addEntry(entries, entry, now?)`: `[...todays(entries, entry.at), entry]`, then the last 500. The day is the new entry's day, so an alert after midnight drops yesterday.
- `diaryCounts(entries)`: `{ byClass, bySide }`, every key present, zero when none.
- `timelineRow(entry)`: `left`, `right` or `centre`; `unknown` is `centre`.
- `timelineFraction(at, first, now)`: `(at - first) / (now - first)` clamped to 0..1; 0 when `now <= first` or a value is not finite.
- `entryText(entry)`: `listItemText(cls, side, urgency)` plus `, HH:MM`: "Knock, left, medium, 14:32".
- `loadDiary(storage, now)`: `todays(parseEntries(read), now)`; a throwing `getItem` or a `null` storage gives `[]`.
- `saveDiary(storage, entries)`: `setItem`, in a `try`; returns whether it was written.

## Card

```
section.bb-card.bb-station-diary[data-card="diary"][aria-labelledby="diary-title"]
  header: h2#diary-title.bb-heading[tabindex=-1] "Sound diary" + button.bb-pill.bb-pill--secondary "Clear diary"
  p.bb-diary__empty "Today's sounds will collect here."          (shown while empty)
  div.bb-diary__body                                              (shown with entries)
    div.bb-diary__counts
      h3 "Sounds"   ul[aria-label="Sounds today"]   li: glyph, name, number
      h3 "Sides"    ul[aria-label="Sides today"]    li: name, number
    h3 "Timeline"
    div.bb-diary__rows
      div.bb-diary__row[data-side]  h4 "Left" + ul[aria-label="Left alerts"]  li[data-class][data-side][data-urgency][style=--bb-diary-at]: glyph + .bb-station-sr text
      ... Centre, Right
    p.bb-diary__axis: <time>first</time> ... <time>now</time>
```

- Placement: `left: calc(var(--bb-diary-at) * (100% - var(--bb-space-7)))` on an absolutely placed item in a relative track of `var(--bb-space-7)` height, so a 40 px urgent glyph never leaves the track. The track is a list, so the text equivalents stay in time order.
- Unknown side: the item has `data-side="unknown"`; its stroke path gets a `stroke-dasharray` (unit-less, in the glyph's 24-unit box).
- The view renders everything again after each `add` and `clear` (at most 500 items). `now` is read at render time, so the axis end time is the time of the last render.
- No animation or transition, so reduced motion needs nothing extra.

## Station wiring

`show(result)` calls `diary.add({ cls, side: sideOf(event, bearingConfidence), urgency, at: result.at })` after `list.add`, the same values the Recent row gets. A muted run returns before that, so it is not added.

## Privacy

Event metadata only, as `privacy.md` allows. Clear diary is the user's way to delete it. The model and view make no network call and log nothing.

## Tests

Unit and property: `tests/station/diary.test.ts`. Styles and wiring: `tests/station/diary-styles.test.ts`. View with a DOM-less check is left to the e2e spec: `e2e/sound-diary.spec.ts`.
