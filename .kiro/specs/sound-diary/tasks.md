# Tasks: Sound diary

Write the test first, see it fail for the right reason (a missing module, a missing rule), then implement. Run `bun run test`, `bun run typecheck` and `bun run hooks:spec-tests` at every gate, one at a time. The reviewer runs `bun run e2e` and `bun run build`. Requirement numbers refer to `requirements.md`. Before task 1 read the steering files, `src/station/station.ts`, `list.ts`, `station.css`, `src/ghosts/text.ts` and `glyph.ts`, and the tests in `tests/station/`.

- [x] 1. The model tests first
  - [x] 1.1 `tests/station/diary.test.ts`: `parseEntries` (missing, bad JSON, not an array, invalid items dropped, extra fields dropped), `startOfDay`, `todays`, `addEntry` (new day, 500 cap, order), `diaryCounts`, `timelineRow`, `timelineFraction`, `entryText`, `loadDiary` and `saveDiary` with a working, a throwing and a null storage; fast-check properties for the cap, the counts sums and the round trip.
    - `tests/station/diary.test.ts`
    - _Requirements: 1.1-1.5, 2.1-2.4, 3.3, 4.1, 4.2, 4.4_
  - **Gate:** the tests fail because `src/station/diary.ts` does not exist.

- [x] 2. The model
  - [x] 2.1 `src/station/diary.ts`. Make task 1 pass.
    - `tests/station/diary.test.ts`
    - _Requirements: 1.1-1.5, 2.1-2.4, 3.3, 4.1, 4.2, 4.4_
  - **Gate:** `tests/station/diary.test.ts` and `tests/station/boundaries.test.ts` pass; `typecheck` passes.

- [x] 3. Styles and the e2e spec, then the view
  - [x] 3.1 `tests/station/diary-styles.test.ts`: tokens only, no animation or transition, the card is full width in row 6 from 720 px and the Pipeline card is in row 7, the unknown side is dashed, `station.ts` mounts the diary before the Pipeline card and adds in `show()`.
    - `tests/station/diary-styles.test.ts`
    - _Requirements: 6.1, 6.2, 7.1, 7.2_
  - [x] 3.2 `e2e/sound-diary.spec.ts`: empty state; after Play the demo the counts Knock 1, Doorbell 1, Baby 1 and Left 1, Right 1, Centre 1; the timeline texts; a reload keeps them; Clear diary empties it and stores the empty list; stored data holds only the four fields; axe clean in Night; screenshots `diary-1440-night.png` and `diary-390-night.png`; no sideways scroll at 390 px.
    - `e2e/sound-diary.spec.ts`
    - _Requirements: 3.1, 3.2, 4.3, 4.5, 5.1-5.3, 6.1, 6.3, 7.3-7.5_
  - [x] 3.3 `src/station/diary-view.ts`, `diary.css`, and the wiring in `station.ts` and `station.css`. Make task 3.1 pass and typecheck the e2e spec.
    - `tests/station/diary-styles.test.ts`
    - _Requirements: 3.1, 3.2, 4.3-4.5, 5.1-5.3, 6.1, 6.2, 7.1-7.3_
  - [x] 3.4 `tests/station/fast-hero-styles.test.ts`: the Pipeline card is now in grid row 7.
    - `tests/station/fast-hero-styles.test.ts`
    - _Requirements: 7.1_

- **Gate:** `bun run test`, `bun run typecheck` and `bun run hooks:spec-tests` pass, one at a time. The reviewer runs `bun run e2e` (including `e2e/sound-diary.spec.ts`) and `bun run build`.
