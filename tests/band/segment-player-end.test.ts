import { describe, expect, it } from 'vitest';
import { createSegmentPlayer, type Scheduler } from '../../src/band/segment-player';
import type { HapticCommand } from '../../src/haptics';

/** A scheduler that runs its timers in time order when the test advances the clock. */
function fakeScheduler() {
  let now = 0;
  let next = 0;
  const timers = new Map<number, { at: number; fn: () => void }>();
  const scheduler: Scheduler = {
    setTimeout(fn, ms) {
      const id = next++;
      timers.set(id, { at: now + ms, fn });
      return id;
    },
    clearTimeout(handle) {
      timers.delete(handle as number);
    },
  };
  return {
    scheduler,
    advance(ms: number) {
      const to = now + ms;
      for (;;) {
        const due = [...timers.entries()].filter(([, t]) => t.at <= to).sort((a, b) => a[1].at - b[1].at || a[0] - b[0])[0];
        if (!due) break;
        timers.delete(due[0]);
        now = due[1].at;
        due[1].fn();
      }
      now = to;
    },
  };
}

const command = (segments: { ms: number; left: number; right: number }[]) =>
  ({ segments, totalMs: segments.reduce((n, s) => n + s.ms, 0) }) as unknown as HapticCommand;
const KNOCK = command([
  { ms: 70, left: 0.8, right: 0.24 },
  { ms: 100, left: 0, right: 0 },
  { ms: 70, left: 0.8, right: 0.24 },
]);

describe('createSegmentPlayer onEnd (station-polish R4.7)', () => {
  it('is called once, after the final 0/0, when the command runs to its end', () => {
    const clock = fakeScheduler();
    const log: string[] = [];
    const player = createSegmentPlayer((l) => log.push(`${l.left}/${l.right}`), clock.scheduler, () => log.push('end'));
    player.play(KNOCK);
    clock.advance(239);
    expect(log).toEqual(['0.8/0.24', '0/0', '0.8/0.24']);
    clock.advance(1);
    expect(log).toEqual(['0.8/0.24', '0/0', '0.8/0.24', '0/0', 'end']);
    clock.advance(1000);
    expect(log.filter((x) => x === 'end')).toHaveLength(1);
  });

  it('is called after a stop() that cancelled a playing command, once', () => {
    const clock = fakeScheduler();
    const log: string[] = [];
    const player = createSegmentPlayer((l) => log.push(`${l.left}/${l.right}`), clock.scheduler, () => log.push('end'));
    player.play(KNOCK);
    clock.advance(50);
    player.stop();
    expect(log).toEqual(['0.8/0.24', '0/0', 'end']);
    player.stop();
    clock.advance(1000);
    expect(log).toEqual(['0.8/0.24', '0/0', 'end']);
  });

  it('is not called for a stop() when nothing plays, nor after the command ended', () => {
    const clock = fakeScheduler();
    let ends = 0;
    const player = createSegmentPlayer(() => {}, clock.scheduler, () => ends++);
    player.stop();
    expect(ends).toBe(0);
    player.play(KNOCK);
    clock.advance(240);
    expect(ends).toBe(1);
    player.stop();
    expect(ends).toBe(1);
  });

  it('is not called for a command that another play replaced, only for the last one', () => {
    const clock = fakeScheduler();
    const log: string[] = [];
    const player = createSegmentPlayer((l) => log.push(`${l.left}/${l.right}`), clock.scheduler, () => log.push('end'));
    player.play(KNOCK);
    clock.advance(100);
    player.play(command([{ ms: 40, left: 0.5, right: 0.5 }]));
    expect(log).toEqual(['0.8/0.24', '0/0', '0.5/0.5']);
    clock.advance(1000);
    expect(log).toEqual(['0.8/0.24', '0/0', '0.5/0.5', '0/0', 'end']);
  });

  it('is called after the 0/0 of an empty command', () => {
    const clock = fakeScheduler();
    const log: string[] = [];
    const player = createSegmentPlayer((l) => log.push(`${l.left}/${l.right}`), clock.scheduler, () => log.push('end'));
    player.play(command([]));
    expect(log).toEqual(['0/0', 'end']);
  });

  it('ignores a throwing onEnd, and works without one', () => {
    const clock = fakeScheduler();
    const throwing = createSegmentPlayer(() => {}, clock.scheduler, () => {
      throw new Error('ui bug');
    });
    throwing.play(KNOCK);
    expect(() => clock.advance(240)).not.toThrow();
    const plain = createSegmentPlayer(() => {}, clock.scheduler);
    plain.play(KNOCK);
    expect(() => clock.advance(240)).not.toThrow();
  });
});
