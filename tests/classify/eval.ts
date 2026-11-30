// `bun run classify:eval`: the held-out evaluation set. Runs every clip of eval/clips/ (37 CC0 and public-domain
// recordings, none of them the six demo clips) through the real YAMNet model on the CPU backend, decides each
// clip the way the station does (summariseClassifications over its frames), and writes the confusion matrix to
// docs/evaluation.md, the raw results to tests/classify/eval-results.json, and the matrix block in README.md.
import '../../mcp/vite-shim';
import * as tf from '@tensorflow/tfjs';
import { readFileSync, writeFileSync } from 'node:fs';
import { createFramer } from '../../src/audio/framer';
import { createClassifier, type Classification } from '../../src/classify';
import { DEFAULT_THRESHOLD } from '../../src/classify/constants';
import { createFsFetch, TEST_ORIGIN } from './fs-fetch';
import { readPcm16k } from './wav';

// Loaded after the shim, which lets Bun read src/audio's worklet import.
const { summariseClassifications } = await import('../../src/station/summary');

type Entry = { file: string; class: string; title: string; source: string; license: string; author: string; durationSec: number };
const CLASSES = ['knock', 'doorbell', 'alarm', 'baby', 'vehicle', 'voice'] as const;
const COLUMNS = [...CLASSES, 'other'] as const;
const NAMES: Record<string, string> = { knock: 'Knock', doorbell: 'Doorbell', alarm: 'Alarm', baby: 'Baby', vehicle: 'Vehicle', voice: 'Voice', other: 'Other' };

await tf.setBackend('cpu');
const classifier = await createClassifier({
  modelUrl: `${TEST_ORIGIN}/models/yamnet/model.json`,
  classMapUrl: `${TEST_ORIGIN}/models/yamnet/yamnet_class_map.csv`,
  fetchFunc: createFsFetch().fetchFunc,
});
const manifest = JSON.parse(readFileSync('eval/clips/manifest.json', 'utf8')) as Entry[];

/**
 * The live rule: listening, the station alerts on every window that hears one of the six classes, so a clip is
 * heard as the most frequent class among its non-"other" frames (first on a tie), and "other" only when no frame
 * hears a class at all.
 */
function liveRule(results: Classification[]): string {
  const heard = results.map((r) => r.class).filter((c) => c !== 'other');
  if (heard.length === 0) return 'other';
  const counts = new Map<string, number>();
  for (const c of heard) counts.set(c, (counts.get(c) ?? 0) + 1);
  const max = Math.max(...counts.values());
  return heard.find((c) => counts.get(c) === max)!;
}

const rows: { file: string; expected: string; got: string; live: string; label: string; confidence: number; frames: number }[] = [];
for (const e of manifest) {
  const pcm = readPcm16k(new Uint8Array(readFileSync(`eval/clips/${e.file}`)), e.file);
  const results: Classification[] = [];
  for (const frame of createFramer().push(pcm)) results.push(await classifier.classify(frame.samples));
  const s = summariseClassifications(results);
  const live = liveRule(results);
  rows.push({ file: e.file, expected: e.class, got: s?.class ?? 'other', live, label: s?.label ?? '', confidence: Math.round((s?.confidence ?? 0) * 1000) / 1000, frames: results.length });
  console.log(`${live === e.class ? 'ok  ' : 'MISS'} ${e.file.padEnd(16)} -> live ${live}, clip ${s?.class ?? 'other'} (${s?.label ?? ''})`);
}
classifier.dispose();

const pct = (n: number, d: number) => `${Math.round((n / d) * 1000) / 10}%`;

/** The confusion matrix of one rule, as a Markdown table, and its counts. */
function evaluate(pick: (r: (typeof rows)[number]) => string) {
  const matrix = Object.fromEntries(CLASSES.map((r) => [r, Object.fromEntries(COLUMNS.map((c) => [c, 0]))])) as Record<string, Record<string, number>>;
  for (const r of rows) matrix[r.expected][pick(r)]++;
  const correct = rows.filter((r) => pick(r) === r.expected).length;
  const missed = rows.filter((r) => pick(r) === 'other').length;
  const wrong = rows.length - correct - missed;
  const table = [
    `| Actual \\ Heard as | ${COLUMNS.map((c) => NAMES[c]).join(' | ')} | Recall |`,
    `|---|${COLUMNS.map(() => '---:').join('|')}|---:|`,
    ...CLASSES.map((r) => {
      const n = Object.values(matrix[r]).reduce((a, b) => a + b, 0);
      return `| **${NAMES[r]}** (${n}) | ${COLUMNS.map((c) => (matrix[r][c] === 0 ? '·' : c === r ? `**${matrix[r][c]}**` : String(matrix[r][c]))).join(' | ')} | ${pct(matrix[r][r], n)} |`;
    }),
  ].join('\n');
  return { matrix, correct, missed, wrong, table };
}

const live = evaluate((r) => r.live);
const clip = evaluate((r) => r.got);
const summary =
  `**Live rule** (what listening does: an alert for every window that hears a class): ${live.correct} of ${rows.length} clips heard as the right class (${pct(live.correct, rows.length)}), ${live.missed} missed, ${live.wrong} heard as a wrong class. ` +
  `**Whole-clip rule** (Try a sound: the most frequent class of all frames, silence included): ${clip.correct} of ${rows.length} (${pct(clip.correct, rows.length)}).`;
const block = `<!-- eval:start -->\n${summary}\n\n${live.table}\n<!-- eval:end -->`;

writeFileSync(
  'tests/classify/eval-results.json',
  JSON.stringify({ generatedBy: 'classify:eval', backend: tf.getBackend(), threshold: DEFAULT_THRESHOLD, clips: rows.length, live: { correct: live.correct, missed: live.missed, wrong: live.wrong, matrix: live.matrix }, wholeClip: { correct: clip.correct, missed: clip.missed, wrong: clip.wrong, matrix: clip.matrix }, rows }, null, 2) + '\n',
);

const licences = manifest.map((e) => `| ${e.file} | ${NAMES[e.class]} | [${e.title.replace(/\|/g, '/')}](${e.source}) | ${e.author.replace(/\|/g, '/')} | ${e.license} |`).join('\n');
const perClip = rows.map((r) => `| ${r.file} | ${NAMES[r.expected]} | ${NAMES[r.live]} | ${NAMES[r.got]} | ${r.label || '(nothing over the threshold)'} | ${r.frames} |`).join('\n');
writeFileSync(
  'docs/evaluation.md',
  `# Classifier evaluation\n\nWritten by \`bun run classify:eval\` (tests/classify/eval.ts). A held-out set of ${rows.length} real recordings, none of them the six demo clips, all CC0 or public domain (listed below). Each clip runs through the same YAMNet model (TF.js, CPU backend in Node, threshold ${DEFAULT_THRESHOLD}) and is decided the way the station decides a clip: \`summariseClassifications\` over its 0.975 s frames.\n\nWhat it is not: a measurement in a real room with the app's microphone, or with Deaf and hard-of-hearing users. The clips are short web recordings trimmed to the sound; some are lossy previews.\n\n## Result\n\n${block}\n\n"Other" means YAMNet heard nothing it maps to one of the six classes above the threshold, so the station would show no alert: a miss, not a false alarm.\n\nThe whole-clip rule (Try a sound) counts silent frames too, so a short knock or horn in a longer recording loses to "other":\n\n${clip.table}\n\n## Every clip\n\n| Clip | Actual | Live rule | Whole clip | Top label (whole clip) | Frames |\n|---|---|---|---|---|---:|\n${perClip}\n\n## Sources and licences\n\nThe files are in \`eval/clips/\`, 16 kHz mono WAV, trimmed to the sound. \`eval/clips/manifest.json\` has the trim window of each.\n\n| Clip | Class | Source | Author | Licence |\n|---|---|---|---|---|\n${licences}\n`,
);

const readme = readFileSync('README.md', 'utf8');
if (readme.includes('<!-- eval:start -->')) writeFileSync('README.md', readme.replace(/<!-- eval:start -->[\s\S]*?<!-- eval:end -->/, block));
console.log(`\n${summary}\n\n${live.table}\n\n${clip.table}`);
