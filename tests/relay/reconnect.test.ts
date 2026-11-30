import { describe, expect, it } from 'vitest';
import { joinRoom, type EventSourceLike, type RelayEnv, type RoomState } from '../../src/relay/client';

/** A fake EventSource the test drives by hand. */
class FakeSource implements EventSourceLike {
  static all: FakeSource[] = [];
  readyState = 0;
  closed = false;
  listeners = new Map<string, ((e: { data?: string }) => void)[]>();
  constructor(public url: string) {
    FakeSource.all.push(this);
  }
  addEventListener(type: string, fn: (e: { data?: string }) => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), fn]);
  }
  close() {
    this.closed = true;
    this.readyState = 2;
  }
  emit(type: string, data?: unknown) {
    for (const fn of this.listeners.get(type) ?? []) fn({ data: data === undefined ? undefined : typeof data === 'string' ? data : JSON.stringify(data) });
  }
}

function harness() {
  FakeSource.all = [];
  const timers: { fn: () => void; ms: number }[] = [];
  const env: RelayEnv = { fetch: (() => {}) as never, EventSource: FakeSource, setTimeout: (fn, ms) => timers.push({ fn, ms }), clearTimeout: () => undefined };
  const states: RoomState[] = [];
  const messages: unknown[] = [];
  let opens = 0;
  const leave = joinRoom(env, 'K7QX2M', 'band', 'b'.repeat(22), {
    onState: (s) => states.push(s),
    onPresence: () => undefined,
    onMessage: (m) => messages.push(m),
    onOpen: () => opens++,
  });
  return { timers, states, messages, leave, opens: () => opens };
}

describe('joinRoom reconnects (phone-band R11.3, R11.7)', () => {
  it('joins with the key, says hello on each open, and backs off 1, 2, 4 s on closed drops', () => {
    const h = harness();
    expect(FakeSource.all[0].url).toBe(`/relay/K7QX2M/events?role=band&token=${'b'.repeat(22)}`);
    FakeSource.all[0].emit('presence', { station: 1, band: 1 });
    expect(h.opens()).toBe(1);
    expect(h.states).toEqual(['connecting', 'open']);
    // The browser retries a stream that is still connecting: no timer of our own.
    FakeSource.all[0].emit('error');
    expect(h.timers).toHaveLength(0);
    expect(h.states.at(-1)).toBe('reconnecting');
    for (const ms of [1000, 2000, 4000]) {
      const s = FakeSource.all.at(-1)!;
      s.readyState = 2;
      s.emit('error');
      expect(h.timers.at(-1)!.ms).toBe(ms);
      h.timers.at(-1)!.fn();
    }
    FakeSource.all.at(-1)!.emit('presence', { station: 1, band: 1 });
    expect(h.opens()).toBe(2);
    const s = FakeSource.all.at(-1)!;
    s.readyState = 2;
    s.emit('error');
    expect(h.timers.at(-1)!.ms).toBe(1000);
  });

  it('ignores malformed messages, passes valid ones, and stops for good when refused', () => {
    const h = harness();
    const s = FakeSource.all[0];
    s.emit('message', 'not json');
    s.emit('message', { v: 1, kind: 'alert', class: 'knock' });
    s.emit('message', { v: 1, kind: 'stop' });
    expect(h.messages).toEqual([{ v: 1, kind: 'stop' }]);
    s.emit('refused', { error: 'not-found' });
    expect(h.states.at(-1)).toBe('gone');
    expect(s.closed).toBe(true);
    s.emit('error');
    expect(h.timers).toHaveLength(0);
    const h2 = harness();
    FakeSource.all[0].emit('refused', { error: 'room-full' });
    expect(h2.states.at(-1)).toBe('full');
  });
});
