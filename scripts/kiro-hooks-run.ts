// `bun run kiro:hooks`: runs, by hand and unchanged, the command each Kiro agent hook in .kiro/hooks/ is set to run
// on save, and saves the whole run to docs/kiro-runs/hooks.txt: each hook's name, trigger, command, exit code and
// raw output. The Kiro IDE fires these on save; this shows what they check without the IDE.
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const dir = join(root, '.kiro/hooks');
type Hook = { name: string; when: { type: string; patterns?: string[] }; then: { type: string; command?: string } };

const parts = [`# Kiro agent hooks, run by hand: ${new Date().toISOString()}`, `# repo commit: ${spawnSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: root, encoding: 'utf8' }).stdout.trim()}`, ''];
let failed = 0;
for (const file of readdirSync(dir).filter((f) => f.endsWith('.kiro.hook')).sort()) {
  const hook = JSON.parse(readFileSync(join(dir, file), 'utf8')) as Hook;
  parts.push(`## ${file}: ${hook.name}`, `# when: ${hook.when.type} ${(hook.when.patterns ?? []).join(', ')}`);
  if (hook.then.type !== 'runCommand' || !hook.then.command) {
    parts.push(`# then: ${hook.then.type} (not a command; skipped)`, '');
    continue;
  }
  const started = Date.now();
  const r = spawnSync('sh', ['-c', hook.then.command], { cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  if (r.status !== 0) failed++;
  parts.push(`# command: ${hook.then.command}`, `# exit code: ${r.status}  duration: ${((Date.now() - started) / 1000).toFixed(1)} s`, '', (r.stdout ?? '') + (r.stderr ?? ''), '');
}
writeFileSync(join(root, 'docs/kiro-runs/hooks.txt'), parts.join('\n'));
console.log(`saved docs/kiro-runs/hooks.txt (${failed} hook command(s) failed)`);
process.exit(failed > 0 ? 1 : 0);
