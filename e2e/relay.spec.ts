import { expect, test } from './fixtures';

// The relay over HTTP on the dev server (5287) and the production build under vite preview (5288), the server the
// Docker image runs (phone-band R4, R12.4).
for (const base of ['http://localhost:5287', 'http://localhost:5288']) {
  test(`${base}: /relay/info, a room, bad requests answered 400 and the next good one still served`, async ({ request }) => {
    const info = await (await request.get(`${base}/relay/info`)).json();
    expect(info).toMatchObject({ ok: true, v: 1, listensBeyondLocalhost: false, publicHost: null });
    expect(Array.isArray(info.addresses)).toBe(true);
    expect(info.port).toBe(Number(new URL(base).port));

    const made = await (await request.post(`${base}/relay/rooms`)).json();
    expect(made.room).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    const bad = await request.post(`${base}/relay/${made.room}?role=station&token=${made.stationToken}`, { data: Buffer.from('{nope'), headers: { 'Content-Type': 'application/json' } });
    expect(bad.status()).toBe(400);
    expect(await bad.json()).toEqual({ ok: false, error: 'bad-json' });
    const good = await request.post(`${base}/relay/${made.room}?role=station&token=${made.stationToken}`, { data: { v: 1, kind: 'stop' } });
    expect(await good.json()).toEqual({ ok: true });
    expect((await request.get(`${base}/relay/elsewhere/x/y`)).status()).toBe(404);
    expect((await request.delete(`${base}/relay/${made.room}?token=${made.stationToken}`)).status()).toBe(200);
  });
}
