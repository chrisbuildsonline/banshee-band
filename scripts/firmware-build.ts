// `bun run firmware:build`: compiles firmware/banshee-band for the ESP32 with arduino-cli and the
// arduino-esp32 core 3.x. No board is needed: this proves the sketch compiles; it does not flash anything.
//
// Uses arduino-cli from PATH, else downloads the release into ~/.cache/banshee-band/arduino-cli once. The
// core and its toolchain (about 1 GB) go to arduino-cli's own data folder. Writes firmware/BUILD.md with the
// tool versions and the sizes the compiler printed.
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const sketch = join(root, 'firmware/banshee-band');
const CLI_VERSION = '1.3.1';
const CORE = 'esp32:esp32@3.3.13';
const FQBN = 'esp32:esp32:esp32';
const INDEX = 'https://espressif.github.io/arduino-esp32/package_esp32_index.json';

function run(cmd: string, args: string[], quiet = false): string {
  const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const out = `${r.stdout ?? ''}${r.stderr ?? ''}`;
  if (!quiet || r.status !== 0) process.stdout.write(out);
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} exited with ${r.status}`);
  return out;
}

function findCli(): string {
  const onPath = spawnSync('arduino-cli', ['version'], { encoding: 'utf8' });
  if (onPath.status === 0) return 'arduino-cli';
  const dir = join(homedir(), '.cache/banshee-band/arduino-cli');
  const bin = join(dir, 'arduino-cli');
  if (existsSync(bin)) return bin;
  if (process.platform !== 'linux' || process.arch !== 'x64') {
    throw new Error('Install arduino-cli (https://arduino.github.io/arduino-cli/) and run this again.');
  }
  mkdirSync(dir, { recursive: true });
  const tar = join(dir, 'arduino-cli.tar.gz');
  console.log(`Downloading arduino-cli ${CLI_VERSION}`);
  run('curl', ['-fsSL', '-o', tar, `https://downloads.arduino.cc/arduino-cli/arduino-cli_${CLI_VERSION}_Linux_64bit.tar.gz`]);
  run('tar', ['-xzf', tar, '-C', dir, 'arduino-cli']);
  chmodSync(bin, 0o755);
  return bin;
}

const cli = findCli();
const cliVersion = run(cli, ['version'], true).trim();
console.log(cliVersion);
const extra = ['--additional-urls', INDEX];
run(cli, ['core', 'update-index', ...extra], true);
const installed = run(cli, ['core', 'list', ...extra], true);
if (!installed.includes(`esp32:esp32 ${CORE.split('@')[1]}`)) {
  console.log(`Installing ${CORE} (about 1 GB, once)`);
  run(cli, ['core', 'install', CORE, ...extra]);
}

const outDir = join(root, 'firmware/build');
const log = run(cli, ['compile', '--fqbn', FQBN, '--warnings', 'all', '--output-dir', outDir, sketch, ...extra]);
const sizes = log.split('\n').filter((l) => /^(Sketch uses|Global variables use)/.test(l.trim()));
if (sizes.length < 2) throw new Error('the compiler printed no size lines');

writeFileSync(
  join(root, 'firmware/BUILD.md'),
  [
    '# Firmware build',
    '',
    'Written by `bun run firmware:build` (scripts/firmware-build.ts). The sketch compiles for the ESP32; it has',
    'not been flashed to a board or tested on hardware.',
    '',
    `- Built: ${new Date().toISOString().slice(0, 10)}`,
    `- Tool: ${cliVersion}`,
    `- Core: ${CORE}, board ${FQBN} (ESP32 Dev Module)`,
    '- Result: compiled with no errors',
    ...sizes.map((l) => `- ${l.trim()}`),
    '',
  ].join('\n'),
);
console.log(`\nfirmware compiles: ${sizes.join(' ')}`);
