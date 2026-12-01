// `bun run kiro:run <name> <prompt file> [trusted tools]`: runs one kiro-cli chat in this repo, non-interactive,
// and saves the whole run unedited to docs/kiro-runs/<name>.txt: a header (date, command, kiro-cli version,
// git commit, exit code), the prompt, then kiro-cli's raw stdout and stderr. Tool calls show on stderr.
// Trusted tools default to fs_read,fs_write; pass e.g. "fs_read,@banshee-log" to let an MCP server answer, or
// "agent:<name>" to run as a custom agent from .kiro/agents/ (its own allowed tools then apply).
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const [name, promptFile, tools = 'fs_read,fs_write'] = process.argv.slice(2);
if (!name || !/^[a-z0-9-]+$/.test(name) || !promptFile) {
  console.error('usage: bun run kiro:run <name: a-z 0-9 -> <prompt file> [trusted tools]');
  process.exit(2);
}

const prompt = readFileSync(promptFile, 'utf8').trim();
const agent = tools.startsWith('agent:') ? tools.slice('agent:'.length) : null;
const args = agent ? ['chat', '--no-interactive', '--agent', agent, prompt] : ['chat', '--no-interactive', `--trust-tools=${tools}`, prompt];
const text = (cmd: string, a: string[]) => spawnSync(cmd, a, { cwd: root, encoding: 'utf8' }).stdout?.trim() ?? '';
const version = text('kiro-cli', ['--version']);
const commit = text('git', ['rev-parse', '--short', 'HEAD']);
const started = new Date();
const r = spawnSync('kiro-cli', args, { cwd: root, encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' }, maxBuffer: 64 * 1024 * 1024 });
const seconds = ((Date.now() - started.getTime()) / 1000).toFixed(1);

const out = [
  `# kiro-cli run: ${name}`,
  `# date: ${started.toISOString()}`,
  agent ? `# command: kiro-cli chat --no-interactive --agent ${agent} "<prompt below>"` : `# command: kiro-cli chat --no-interactive --trust-tools=${tools} "<prompt below>"`,
  `# version: ${version}`,
  `# repo commit before the run: ${commit}`,
  `# exit code: ${r.status}  duration: ${seconds} s`,
  '',
  '## prompt',
  prompt,
  '',
  '## stdout',
  r.stdout ?? '',
  '## stderr',
  r.stderr ?? '',
].join('\n');

const dir = join(root, 'docs/kiro-runs');
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, `${name}.txt`), out);
console.log(`saved docs/kiro-runs/${name}.txt (exit ${r.status}, ${seconds} s)`);
process.exit(r.status ?? 1);
