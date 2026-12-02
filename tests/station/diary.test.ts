import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { SOUND_CLASSES, URGENCY_LEVELS } from '../../src/events';
import {
  DIARY_MAX,
  DIARY_SIDES,
  DIARY_STORAGE_KEY,
  addEntry,
  diaryCounts,
  entryText,
  loadDiary,
  parseEntries,
  saveDiary,
  startOfDay,
  timelineFraction,
  timelineRow,
  todays,
  type DiaryEntry,
  type DiaryStorage,
} from '../../src/station/diary';

const RUNS = { seed: 20261202, numRuns: 200 };
/** Local times on 2026-12-02 and its neighbours, so the tests hold in any time zone. */
const at = (day: number, h: number, m = 0) => new Date(2026, 11, day, h, m).getTime();
const entry = (over: Partial<DiaryEntry> = {}): DiaryEntry => ({ cls: 'knock', side: 'left', urgency: 'medium', at: at(2, 14, 32), ...over });

const entryArb = fc.record({
  cls: fc.constantFrom(...SOUND_CLASSES),
  side: fc.constantFrom(...DIARY_SIDES),
  urgency: fc.constantFrom(...URGENCY_LEVELS),
  at: fc.integer({ min: at(2, 0), max: at(2, 23, 59) }),
});

/** A storage over a map; `get` and `set` can be made to throw. */
function memory(initial?: string, opts: { get?: boolean; set?: boolean } = {}): DiaryStorage & { value: () => string | null } {
  let stored: string | null = initial ?? null;
  return {
    getItem: () => {
      if (opts.get) throw new Error('blocked');
      return stored;
    },
    setItem: (_k, v) => {
      if (opts.set) throw new Error('full');
      stored = v;
    },
    value: () => stored,
  };
}

describe('constants', () => {
  it('uses the v1 key, a cap of 500 and the four sides', () => {
    expect(DIARY_STORAGE_KEY).toBe('banshee-band.diary.v1');
    expect(DIARY_MAX).toBe(500);
    expect([...DIARY_SIDES]).toEqual(['left', 'centre', 'right', 'unknown']);
  });
});

describe('parseEntries (R1.3, R1.4)', () => {
  it('gives an empty list for missing, bad or non-array text', () => {
    for (const text of [null, '', 'not json', '{', '{"cls":"knock"}', '42', 'null', '"x"']) expect(parseEntries(text), String(text)).toEqual([]);
  });

  it('keeps valid entries and drops invalid ones', () => {
    const good = entry();
    const text = JSON.stringify([good, { ...good, cls: 'dog' }, { ...good, side: 'up' }, { ...good, urgency: 'huge' }, { ...good, at: 'noon' }, { ...good, at: -1 }, { ...good, at: null }, null, 7, 'x']);
    expect(parseEntries(text)).toEqual([good]);
  });

  it('copies only the four fields', () => {
    const text = JSON.stringify([{ ...entry(), confidence: 0.9, loudness: -20, label: 'Knock', id: 'x' }]);
    expect(Object.keys(parseEntries(text)[0]).sort()).toEqual(['at', 'cls', 'side', 'urgency']);
  });

  it('keeps the last 500 of a longer list', () => {
    const many = Array.from({ length: 520 }, (_, i) => entry({ at: at(2, 1) + i }));
    const parsed = parseEntries(JSON.stringify(many));
    expect(parsed).toHaveLength(500);
    expect(parsed[0].at).toBe(at(2, 1) + 20);
  });
});

describe('startOfDay and todays (R2.1, R2.2)', () => {
  it('is local midnight', () => {
    expect(startOfDay(at(2, 14, 32))).toBe(at(2, 0));
    expect(startOfDay(at(2, 0))).toBe(at(2, 0));
    expect(startOfDay(at(2, 23, 59))).toBe(at(2, 0));
  });

  it('keeps only the entries of the day of `now`', () => {
    const yesterday = entry({ at: at(1, 23, 59) });
    const today = entry({ at: at(2, 0) });
    const tomorrow = entry({ at: at(3, 0) });
    expect(todays([yesterday, today, tomorrow], at(2, 12))).toEqual([today]);
  });
});

describe('addEntry (R2.1 to R2.4)', () => {
  it('appends in order', () => {
    const a = entry({ at: at(2, 9) });
    const b = entry({ cls: 'doorbell', at: at(2, 10) });
    expect(addEntry(addEntry([], a), b)).toEqual([a, b]);
  });

  it('starts a new day after midnight', () => {
    const late = entry({ at: at(2, 23, 59) });
    const next = entry({ at: at(3, 0, 1) });
    expect(addEntry([late], next)).toEqual([next]);
  });

  it('drops the oldest at the 501st', () => {
    let list: DiaryEntry[] = [];
    for (let i = 0; i < 501; i++) list = addEntry(list, entry({ at: at(2, 1) + i }));
    expect(list).toHaveLength(500);
    expect(list[0].at).toBe(at(2, 1) + 1);
    expect(list[499].at).toBe(at(2, 1) + 500);
  });

  it('does not change the list it was given', () => {
    const list = [entry()];
    addEntry(list, entry({ at: at(2, 15) }));
    expect(list).toHaveLength(1);
  });
});

describe('diaryCounts (R3.3)', () => {
  it('has every key, zero when none', () => {
    const c = diaryCounts([]);
    expect(Object.keys(c.byClass).sort()).toEqual([...SOUND_CLASSES].sort());
    expect(Object.keys(c.bySide).sort()).toEqual([...DIARY_SIDES].sort());
    expect([...Object.values(c.byClass), ...Object.values(c.bySide)].every((n) => n === 0)).toBe(true);
  });

  it('counts the demo: knock left, doorbell right, baby centre', () => {
    const c = diaryCounts([entry(), entry({ cls: 'doorbell', side: 'right' }), entry({ cls: 'baby', side: 'centre', urgency: 'high' })]);
    expect([c.byClass.knock, c.byClass.doorbell, c.byClass.baby, c.byClass.alarm]).toEqual([1, 1, 1, 0]);
    expect([c.bySide.left, c.bySide.right, c.bySide.centre, c.bySide.unknown]).toEqual([1, 1, 1, 0]);
  });
});

describe('timelineRow (R4.1)', () => {
  it('puts unknown on the centre row', () => {
    expect(timelineRow(entry({ side: 'left' }))).toBe('left');
    expect(timelineRow(entry({ side: 'right' }))).toBe('right');
    expect(timelineRow(entry({ side: 'centre' }))).toBe('centre');
    expect(timelineRow(entry({ side: 'unknown' }))).toBe('centre');
  });
});

describe('timelineFraction (R4.2)', () => {
  it('runs from 0 at the first alert to 1 at now', () => {
    expect(timelineFraction(100, 100, 300)).toBe(0);
    expect(timelineFraction(200, 100, 300)).toBe(0.5);
    expect(timelineFraction(300, 100, 300)).toBe(1);
  });

  it('is 0 when there is no span or a value is not finite', () => {
    expect(timelineFraction(100, 100, 100)).toBe(0);
    expect(timelineFraction(100, 100, 50)).toBe(0);
    expect(timelineFraction(NaN, 100, 300)).toBe(0);
    expect(timelineFraction(200, 100, Infinity)).toBe(0);
  });

  it('is clamped to 0..1', () => {
    expect(timelineFraction(50, 100, 300)).toBe(0);
    expect(timelineFraction(400, 100, 300)).toBe(1);
  });
});

describe('entryText (R4.4)', () => {
  it('reads class, side, urgency and local time', () => {
    expect(entryText(entry())).toBe('Knock, left, medium, 14:32');
    expect(entryText(entry({ cls: 'baby', side: 'unknown', urgency: 'high', at: at(2, 9, 5) }))).toBe('Baby, side unknown, urgent, 09:05');
    expect(entryText(entry({ cls: 'voice', side: 'centre', urgency: 'low', at: at(2, 0, 0) }))).toBe('Voice, centre, low, 00:00');
  });
});

describe('loadDiary and saveDiary (R1.1 to R1.5)', () => {
  it('round trips today and drops yesterday', () => {
    const store = memory();
    const list = [entry({ at: at(1, 12) }), entry({ at: at(2, 9) })];
    expect(saveDiary(store, list)).toBe(true);
    expect(JSON.parse(store.value()!)).toEqual(list);
    expect(loadDiary(store, at(2, 12))).toEqual([list[1]]);
  });

  it('writes only the four fields', () => {
    const store = memory();
    saveDiary(store, [{ ...entry(), confidence: 0.9 } as DiaryEntry]);
    expect(Object.keys(JSON.parse(store.value()!)[0]).sort()).toEqual(['at', 'cls', 'side', 'urgency']);
  });

  it('falls back to empty for corrupt text, a throwing read or no storage', () => {
    expect(loadDiary(memory('{{{'), at(2, 12))).toEqual([]);
    expect(loadDiary(memory('[1,2]'), at(2, 12))).toEqual([]);
    expect(loadDiary(memory(JSON.stringify([entry()]), { get: true }), at(2, 12))).toEqual([]);
    expect(loadDiary(null, at(2, 12))).toEqual([]);
  });

  it('does not throw when the write is blocked or there is no storage', () => {
    expect(saveDiary(memory(undefined, { set: true }), [entry()])).toBe(false);
    expect(saveDiary(null, [entry()])).toBe(false);
  });
});

describe('properties', () => {
  it('the list never passes 500 and stays on one day, however many are added', () => {
    fc.assert(
      fc.property(fc.array(entryArb, { maxLength: 40 }), (items) => {
        let list: DiaryEntry[] = [];
        for (const e of items) list = addEntry(list, e);
        expect(list.length).toBeLessThanOrEqual(DIARY_MAX);
        expect(new Set(list.map((e) => startOfDay(e.at))).size).toBeLessThanOrEqual(1);
      }),
      RUNS,
    );
  });

  it('the cap holds for a long run', () => {
    fc.assert(
      fc.property(fc.integer({ min: 480, max: 560 }), (n) => {
        let list: DiaryEntry[] = [];
        for (let i = 0; i < n; i++) list = addEntry(list, entry({ at: at(2, 1) + i }));
        expect(list).toHaveLength(Math.min(n, DIARY_MAX));
        expect(list[list.length - 1].at).toBe(at(2, 1) + n - 1);
      }),
      { seed: 20261202, numRuns: 20 },
    );
  });

  it('both count sums equal the number of entries', () => {
    fc.assert(
      fc.property(fc.array(entryArb, { maxLength: 60 }), (list) => {
        const c = diaryCounts(list);
        expect(Object.values(c.byClass).reduce((a, b) => a + b, 0)).toBe(list.length);
        expect(Object.values(c.bySide).reduce((a, b) => a + b, 0)).toBe(list.length);
      }),
      RUNS,
    );
  });

  it('save then load gives the same list', () => {
    fc.assert(
      fc.property(fc.array(entryArb, { maxLength: 60 }), (list) => {
        const store = memory();
        saveDiary(store, list);
        expect(loadDiary(store, at(2, 12))).toEqual(list);
      }),
      RUNS,
    );
  });

  it('parseEntries never throws and only returns valid entries', () => {
    fc.assert(
      fc.property(fc.string({ unit: 'binary' }), (text) => {
        const out = parseEntries(text);
        expect(out.length).toBeLessThanOrEqual(DIARY_MAX);
        for (const e of out) {
          expect(SOUND_CLASSES).toContain(e.cls);
          expect(DIARY_SIDES).toContain(e.side);
          expect(URGENCY_LEVELS).toContain(e.urgency);
          expect(Number.isFinite(e.at)).toBe(true);
        }
      }),
      RUNS,
    );
  });

  it('timelineFraction is always in 0..1', () => {
    fc.assert(
      fc.property(fc.double({ noNaN: false }), fc.double({ noNaN: false }), fc.double({ noNaN: false }), (a, f, n) => {
        const x = timelineFraction(a, f, n);
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(1);
      }),
      RUNS,
    );
  });
});
