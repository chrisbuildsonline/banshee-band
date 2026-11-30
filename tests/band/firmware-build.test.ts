import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// `bun run firmware:build` compiles the sketch with arduino-cli and writes firmware/BUILD.md. The build needs
// about 1 GB of toolchain, so the unit suite checks the record it left, not the compiler.
const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { scripts: Record<string, string> };
const build = readFileSync('firmware/BUILD.md', 'utf8');
const guide = readFileSync('firmware/README.md', 'utf8');

describe('firmware build record', () => {
  it('has a firmware:build script that runs the compile script', () => {
    expect(pkg.scripts['firmware:build']).toBe('bun scripts/firmware-build.ts');
  });

  it('records a clean compile for the ESP32 with the sizes, and says it was not flashed', () => {
    expect(build).toMatch(/compiled with no errors/);
    expect(build).toMatch(/esp32:esp32@3\.\d+\.\d+/);
    expect(build).toMatch(/Sketch uses \d+ bytes/);
    expect(build).toMatch(/Global variables use \d+ bytes/);
    expect(build).toMatch(/not been flashed/);
  });

  it('the firmware guide says how to compile it and links the record', () => {
    expect(guide).toContain('bun run firmware:build');
    expect(guide).toContain('BUILD.md');
  });
});
