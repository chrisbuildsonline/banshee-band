import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// phone-band R1.1-R1.3: the pure relay files use no browser, Node, clock or randomness; the Node code lives in
// scripts/relay-plugin.ts only and nothing in src/ imports it.
const read = (p: string) => readFileSync(p, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
const PURE = ['protocol.ts', 'hub.ts', 'addresses.ts', 'qr.ts', 'phone-pattern.ts', 'phone-view.ts'];

describe('relay boundaries', () => {
  it('the pure files use no browser, Node, clock or randomness', () => {
    for (const f of PURE) {
      const code = read(`src/relay/${f}`);
      for (const banned of ['document', 'window', 'navigator', 'fetch(', 'EventSource', 'sessionStorage', 'localStorage', 'console.', 'Math.random', 'Date', 'process.', 'setTimeout', 'setInterval', "from 'node:"]) {
        expect(code.includes(banned), `${f}: ${banned}`).toBe(false);
      }
      for (const m of code.matchAll(/from '([^']+)'/g)) expect(['../events', '../haptics', '../events/constants.ts', '../haptics/constants.ts', './protocol', './protocol.ts'], `${f}: ${m[1]}`).toContain(m[1]);
    }
  });

  it('the client and the output log nothing and use no randomness; the output touches no browser API', () => {
    for (const f of ['client.ts', 'phone-band-output.ts']) {
      const code = read(`src/relay/${f}`);
      for (const banned of ['console.', 'Math.random', 'localStorage', 'bluetooth', '../station', '../ui']) expect(code.includes(banned), `${f}: ${banned}`).toBe(false);
    }
    const output = read('src/relay/phone-band-output.ts');
    for (const banned of ['fetch', 'EventSource', 'sessionStorage', 'navigator', 'setTimeout']) expect(output.includes(banned), banned).toBe(false);
  });

  it('only vite.config.ts uses the Node plugin; nothing in src/ imports it', () => {
    const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : e.name.endsWith('.ts') ? [`${dir}/${e.name}`] : []));
    for (const f of walk('src')) expect(read(f).includes('relay-plugin'), f).toBe(false);
    expect(readFileSync('vite.config.ts', 'utf8')).toMatch(/import \{ [^}]*relayPlugin[^}]* \} from '.\/scripts\/relay-plugin.ts'/);
  });
});
