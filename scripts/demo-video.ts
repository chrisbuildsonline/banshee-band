// Records the Devpost demo video (2 to 3 min) in the story-cards look, narrated by Chris's American voice clone over an
// original music bed. Every product shot is the live site (or BANSHEE_URL), driven by Playwright inside a browser
// window on the demo-styles stage (1080p, moving cursor, zoom onto what the voice is about), in a fresh profile:
// Play the demo (a knock on the left, a doorbell on the right, the urgent baby), then a phone paired through the relay.
// The phone is a second Playwright page (its own browser context, 390 x 844), joined with the link from the station's
// code; its screen is mirrored next to the station live (a CDP screencast into the stage) and every navigator.vibrate
// call it makes is drawn as a buzz. The room is closed on the relay when the scene ends. Then the phone preview.
// The Kiro scene is a terminal slide built from what is in the repo: .kiro/, docs/kiro-runs transcripts, the
// banshee-builder agent's allow and deny lists, docs/kiro-runs/hook-log.txt and the MCP server, read at render time;
// the script stops if the counts the narration says disagree with the repo.
// Needs bun, the voice-clone venv, ffmpeg/ffprobe and Playwright's chromium. Run from the repo root:
// bun run demo:video -> out/banshee-demo.mp4 (plus out/demo-narration.txt with the timings; docs/demo-narration.txt
// keeps the words)
// --voice-only: speak and level the lines, nothing else
// --slides: a still of each slide in out/slides
// --remix: new music and a new edit from what is already in out/stems, no filming
// The edit is made in Concat (the user's editor) when it is installed: picture, voice and music on their own lanes.
import { chromium, type Browser, type BrowserContext, type Frame as PwFrame, type Locator, type Page } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { concatEdit } from '../../../demo-styles/concat.mjs';
import { writeBed } from '../../../demo-styles/music.mjs';
import { loadPack, resolveStyles, slideHtml } from '../../../demo-styles/render.mjs';
import { stageHtml, startScreencast, writeConcat, type Frame } from '../../../demo-styles/stage.mjs';

const ROOT = join(import.meta.dirname, '..');
const TMP = mkdtempSync(join(tmpdir(), 'banshee-demo-'));
const OUT = join(ROOT, 'out');
const VOICE_DIR = join(OUT, 'voice'); // cache: the same line is not cloned twice
const SPEAK = join(homedir(), '.venvs/voice-clone/bin/python');
// the first speak.py that exists is used (or SPEAK_SCRIPT)
const SPEAK_SCRIPT = [process.env.SPEAK_SCRIPT, '/home/chris/projects/cjintheloop/material/data/voice-clone/scripts/speak.py', '/home/chris/projects/AI Influencer/voice-clone/scripts/speak.py']
  .find((p) => p && existsSync(p)) ?? '/home/chris/projects/cjintheloop/material/data/voice-clone/scripts/speak.py';
const BASE = (process.env.BANSHEE_URL || 'https://banshee-band.onrender.com/').replace(/\/?$/, '/');
const SHOWN = BASE.replace(/^https?:\/\//, '').replace(/\/$/, '');
const WAIT = { timeout: 60_000 };
const MIN_SECS = 120;
const MAX_SECS = 175;
const VOICE_LUFS = -16; // every line is levelled to this before the mix
const SFX_LUFS = -23; // the app's own knock in the opening, under the voice
const BED_UNDER = Number(process.env.DEMO_MUSIC_UNDER_DB || 14); // the music sits this many dB (LUFS) under the voice, steady
const ZOOM_MS = 1150; // the stage's zoom transition, plus a frame
const REMIX = process.argv.includes('--remix');
const STEMS = join(OUT, 'stems');
const out = join(OUT, 'banshee-demo.mp4');
type Clip = { file: string; ms: number };
/** Runs a command to the end; stderr goes to the terminal with `inherit`. */
function sh(cmd: string[], inherit = false) {
  const r = spawnSync(cmd[0]!, cmd.slice(1), { stdio: ['ignore', 'pipe', inherit ? 'inherit' : 'pipe'], maxBuffer: 1 << 28 });
  return { exitCode: r.status ?? 1, stdout: r.stdout?.toString() ?? '', stderr: r.stderr?.toString() ?? '' };
}

const durationMs = (file: string) =>
  Math.round(Number(sh(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]).stdout.toString()) * 1000);
/** Integrated loudness (LUFS) of a file after an optional filter chain. */
function lufs(file: string, pre = '') {
  const err = sh(['ffmpeg', '-hide_banner', '-nostats', '-i', file, '-af', `${pre}${pre ? ',' : ''}loudnorm=print_format=json`, '-f', 'null', '-']).stderr.toString();
  const i = Number(err.match(/"input_i"\s*:\s*"(-?[\d.]+)"/)?.[1]);
  if (!Number.isFinite(i)) throw new Error(`could not measure the loudness of ${file}`);
  return i;
}

// ---- the end of every run: music, the edit and the file, from what filming left in out/stems ----
// out/stems: capture.mp4 (the whole take, no sound), voice/NN-<line>.wav (each line, levelled), voice.wav (the lines laid
// out), edit.json (the cut spans and where each line starts) and music.wav (made here, a steady BED_UNDER dB under the
// voice). Without Concat, ffmpeg makes the same cut. `--remix` runs only this.
type Edit = { seconds: number; cuts: { from: number; to: number }[]; lines: { line: string; file: string; at: number }[] };
async function finish() {
  const capture = join(STEMS, 'capture.mp4');
  const voice = join(STEMS, 'voice.wav');
  const music = join(STEMS, 'music.wav');
  if (!existsSync(capture) || !existsSync(join(STEMS, 'edit.json'))) throw new Error('nothing filmed in out/stems yet: run bun run demo:video first');
  const edit = JSON.parse(readFileSync(join(STEMS, 'edit.json'), 'utf8')) as Edit;
  // the edit ends 1.5 s after the last word: whatever the take ran on past that is cut off the end
  const lastWord = Math.max(...edit.lines.map((l) => l.at + durationMs(join(STEMS, l.file)) / 1000));
  const end = Math.round((lastWord + 1.5) * 30) / 30;
  if (end < edit.seconds) {
    const cutTotal = edit.cuts.reduce((s, c) => s + (c.to - c.from), 0);
    edit.cuts = [...edit.cuts, { from: end + cutTotal, to: durationMs(capture) / 1000 }];
    edit.seconds = end;
  }
  const bed = writeBed(join(TMP, 'bed.wav'), edit.seconds);
  const gain = lufs(voice) - BED_UNDER - lufs(bed);
  const mu = sh(['ffmpeg', '-y', '-v', 'error', '-i', bed, '-af', `volume=${gain.toFixed(2)}dB`, '-c:a', 'pcm_f32le', music], true);
  if (mu.exitCode) throw new Error('ffmpeg could not level the music');

  const cut = join(TMP, 'edit.mp4');
  const d = new Date();
  const stamp = `${d.toLocaleDateString('sv-SE')} ${d.toTimeString().slice(0, 5).replace(':', '')}`; // local time, as the user reads it
  let project = '';
  if (!process.env.DEMO_NO_CONCAT) {
    try {
      const r = await concatEdit({
        name: `Banshee Band demo ${stamp}`, capture, cuts: edit.cuts, music, output: cut,
        lines: edit.lines.map((l) => ({ file: join(STEMS, l.file), at: l.at })),
        onProgress: (st) => console.log(`Concat export: ${st.state} ${Math.round((st.fraction ?? 0) * 100)}%`),
      });
      project = r?.project ?? '';
    } catch (e) {
      console.log(`Concat edit failed, cutting with ffmpeg instead: ${(e as Error).message}`);
    }
  }
  if (!project) {
    const keep = edit.cuts.length ? `select='not(${edit.cuts.map((c) => `between(t,${c.from},${c.to})`).join('+')})',setpts=N/30/TB,` : '';
    const ff = sh(['ffmpeg', '-y', '-v', 'error', '-i', capture, '-i', voice, '-i', music, '-filter_complex', `[0:v]${keep}format=yuv420p[v];[1:a][2:a]amix=inputs=2:normalize=0[a]`,
      '-map', '[v]', '-map', '[a]', '-t', edit.seconds.toFixed(3), '-c:v', 'libx264', '-crf', '17', '-preset', 'slow', '-c:a', 'pcm_f32le', '-f', 'mov', cut], true);
    if (ff.exitCode) throw new Error('ffmpeg could not cut the video');
  }
  // the finished file: the edit's sound to -15 LUFS (YouTube plays it at about that), peaks under -1 dBFS, picture untouched
  const ff = sh(['ffmpeg', '-y', '-v', 'error', '-i', cut, '-map', '0:v', '-map', '0:a',
    '-af', `volume=${(-15 - lufs(cut)).toFixed(2)}dB,alimiter=limit=0.89:attack=5:release=60:level=false`,
    '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', out], true);
  if (ff.exitCode) throw new Error('ffmpeg could not write the video');

  const probe = JSON.parse(sh(['ffprobe', '-v', 'error', '-print_format', 'json', '-show_streams', '-show_format', out]).stdout.toString());
  const v = probe.streams.find((s: { codec_type: string }) => s.codec_type === 'video');
  const a = probe.streams.find((s: { codec_type: string }) => s.codec_type === 'audio');
  const dur = Number(probe.format.duration);
  const failures = [
    v?.width !== 1920 && `width ${v?.width}`,
    v?.height !== 1080 && `height ${v?.height}`,
    v?.codec_name !== 'h264' && `video codec ${v?.codec_name}`,
    !a && 'no audio stream',
    a?.channels !== 2 && `audio channels ${a?.channels}`,
    Math.abs(dur - edit.seconds) > 0.5 && `duration ${dur.toFixed(2)} s, the edit is ${edit.seconds.toFixed(2)} s`,
    !(dur >= MIN_SECS && dur <= MAX_SECS) && `duration ${dur.toFixed(1)} s, wanted ${MIN_SECS} to ${MAX_SECS}`,
  ].filter(Boolean);
  if (failures.length) { console.error(`demo video failed: ${failures.join('; ')}`); process.exit(1); }
  console.log(`demo video: ${out} (${v.width}x${v.height} ${v.codec_name}, ${a.codec_name} audio, ${dur.toFixed(1)} s, ${lufs(out).toFixed(1)} LUFS)`);
  console.log(project ? `edited in Concat: ${project} (music on its own lane, ${BED_UNDER} dB under the voice)` : `cut with ffmpeg; tracks in ${STEMS}`);
}
if (REMIX) {
  await finish();
  process.exit(0);
}

// ---- 1. the words. `say` is what the voice reads (spelled for the ear); `cap` is the short lower-third line ----
const LINES = {
  hook: {
    say: 'Someone is knocking at your door. You never hear it.',
  },
  title: {
    say: 'This is Banshee Band. It hears a knock, an alarm or a baby. It shows each sound as a ghost on the side it came from, and sends a buzz to your phone or a wrist band.',
  },
  demo: {
    say: 'This is the live station. Three sample sounds will run through the real sound model, in the browser. I press Play the demo. A knock lands in the left lane, a doorbell on the right, then a baby in the centre.',
    cap: 'Play the demo: three sample sounds through the real model',
    step: '01 Ghost field',
  },
  baby: {
    say: 'The baby is urgent, so its ghost is big and pink, and it pulses slowly. Every ghost has words under it, so color is never the only signal.',
    cap: 'Urgent is big and pink. Every ghost is also words.',
    step: '01 Ghost field',
  },
  side: {
    say: 'One honest note. In this demo the side is simulated, as the card says. The real side comes from two microphones.',
    cap: 'The demo simulates the side. Two microphones measure it.',
    step: '01 Ghost field',
  },
  pair: {
    say: 'No wristband? A phone can be the band. I press Pair a phone, and a code opens. On the right is a second browser, sized like a phone. It opens the link in the code and joins through a small relay. I tap Wear the band.',
    cap: 'Pair a phone: scan the code. No app, no account.',
    step: '02 Your phone is the band',
  },
  knock: {
    say: 'Now a knock from the left. The phone buzzes: one tick for left, then the knock rhythm. Its left edge flashes, and the arrow points left.',
    cap: 'Knock, left: a buzz, the left edge flashes, the arrow points left',
    step: '02 Your phone is the band',
  },
  urgent: {
    say: 'An urgent sound takes the whole screen. The baby turns the phone pink until you tap Got it.',
    cap: 'Urgent: the whole phone screen, until you tap Got it',
    step: '02 Your phone is the band',
  },
  preview: {
    say: 'No phone at hand? Preview the phone band shows the same page, playing example alerts.',
    cap: 'No phone? Preview the phone band',
    step: '03 Preview',
  },
  how: {
    say: 'Here is the path. The microphones listen. Google\'s yam net model names the sound, in the browser. A direction finder compares the two channels to pick the side. A small relay sends only the alert to the phone. The audio never leaves the device.',
  },
  kiro: {
    say: 'Kiro wrote the plan: twenty two specs and seven steering files. Then Kiro built five features end to end, spec first and test first. Four ran as our custom agent, banshee builder. It may run three commands, and write only code, tests and specs. Its deny list blocks git, the servers and its own rules. Its hooks fired on prompts, tool calls and stops, and wrote two hundred eighty one lines to a log. And Kiro called our M C P server to read the sound log.',
  },
  outro: {
    say: 'Banshee Band. Sounds you cannot hear, felt and seen. It is open source, and it needs no account. It is an aid, not a safety device, so keep your smoke alarms.',
  },
} satisfies Record<string, { say: string; cap?: string; step?: string }>;
type Key = keyof typeof LINES;
/** Where a phrase starts in a line, as a share of the line (for steps timed to the words). */
const shareOf = (key: Key, phrase: string) => {
  const say = LINES[key].say;
  const at = say.indexOf(phrase);
  if (at < 0) throw new Error(`"${phrase}" is not in the ${key} line`);
  return at / say.length;
};
writeFileSync(join(ROOT, 'docs/demo-narration.txt'), `# Banshee Band demo video: the narration, in order (spoken by scripts/demo-video.ts)\n\n${(Object.keys(LINES) as Key[]).map((k) => `[${k}]\n${LINES[k].say}`).join('\n\n')}\n`);

// ---- 2. the slides ----
const pack = loadPack(resolveStyles()[0]!);
const slide = (s: Parameters<typeof slideHtml>[1]) => slideHtml(pack, s);
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const HOOK = slide({
  kind: 'statement',
  eyebrow: 'Knock, knock',
  title: 'Someone knocks. You never hear it.',
  accent: 'You never hear it.',
  lead: 'A knock, an alarm, a baby crying. For Deaf and hard-of-hearing people, the sounds that matter pass by unnoticed.',
});
// the opening names the product next to the real station (the README shot, cut to 16:9)
const hero = join(TMP, 'hero.png');
if (sh(['ffmpeg', '-y', '-v', 'error', '-i', join(ROOT, 'docs/screenshots/station-1440-night.png'), '-vf', 'crop=1440:810:0:45', hero]).exitCode) throw new Error('could not crop the station screenshot');
const TITLE = slide({
  kind: 'title',
  eyebrow: 'Kiroween 2026 · Frankenstein',
  title: 'Banshee Band',
  lead: 'Sounds you cannot hear, felt and seen. A ghost on the side the sound came from, and a buzz on your phone or wrist.',
  chips: ['A knock, an alarm, a baby', 'A ghost on the side it came from', 'A buzz on your phone or wrist'],
  image: `data:image/png;base64,${readFileSync(hero).toString('base64')}`,
});
const HOW = slide({
  kind: 'flow',
  eyebrow: 'How it works',
  title: 'From a sound to your wrist.',
  lead: 'All in the browser. Only the alert travels, never the audio.',
  steps: [
    { title: 'Microphones', body: 'Two channels in the browser. The demo copies a clip to both.' },
    { title: 'Sound model', body: 'Google YAMNet on WebAssembly names one of seven classes.' },
    { title: 'Side finder', body: 'GCC-PHAT delay between the two mics, loudness as a fallback.' },
    { title: 'Relay', body: 'A small relay sends only the alert to the paired phone.' },
    { title: 'Phone or wrist', body: 'Buzz, arrow and edge flash. The ESP32 band compiles, not yet flashed.' },
  ],
});
const OUTRO = slide({
  eyebrow: 'Try it',
  title: 'Banshee Band',
  lead: 'Sounds you cannot hear, felt and seen. An aid, not a safety device: keep your smoke alarms.',
  cards: [
    { kicker: 'Live demo', title: 'Play the demo', body: 'A knock, a doorbell and a baby through the real model. No account, no microphone needed.' },
    { kicker: 'No wristband', title: 'Your phone', body: 'Scan the code: a buzz, an arrow and a flash on the side of the sound.' },
    { kicker: 'Built with Kiro', title: 'Spec first', body: '22 specs, 7 steering files and the banshee-builder agent.' },
  ],
  links: [`Live: ${SHOWN}`, 'Code: github.com/chrisbuildsonline/banshee-band'],
});

// the Kiro scene: what is in the repo, read now. Left: the .kiro tree; right: a terminal with six panes, one per claim
// the voice makes (a spec, the five feature runs, a run scrolling, the agent's lists, the hook log, the MCP server).
// window.step(n, secs) drives it. Every count the narration says is checked here first.
const FEATURES = [
  { name: 'loudness side', runs: ['loudness-side-build'] },
  { name: 'phone layout', runs: ['phone-layout-build'] },
  { name: 'left-right lanes', runs: ['ghost-axis-build'] },
  { name: 'fast start', runs: ['fast-hero-build'] },
  { name: 'station polish', runs: ['polish-a-build', 'polish-b-build'] },
];
function kiroSlide(): string {
  const kiro = join(ROOT, '.kiro');
  const runsDir = join(ROOT, 'docs/kiro-runs');
  const ls = (d: string) => readdirSync(join(kiro, d)).sort();
  const specs = ls('specs');
  const steering = ls('steering');
  if (specs.length !== 22 || steering.length !== 7) throw new Error(`the narration counts 22 specs and 7 steering files: the repo has ${specs.length} and ${steering.length}`);
  const runs = readdirSync(runsDir).filter((f) => f.endsWith('.txt') && readFileSync(join(runsDir, f), 'utf8').startsWith('# kiro-cli run:'));
  const head = (name: string) => {
    const txt = readFileSync(join(runsDir, `${name}.txt`), 'utf8');
    const cmd = txt.match(/^# command: (.*)$/m)?.[1] ?? '';
    const exit = txt.match(/^# exit code: (\d+)\s+duration: ([\d.]+) s/m);
    if (!exit || exit[1] !== '0') throw new Error(`${name}.txt is not a finished kiro-cli run`);
    return { agent: cmd.includes('--agent banshee-builder'), secs: Math.round(Number(exit[2])) };
  };
  const feats = FEATURES.map((f) => ({ ...f, heads: f.runs.map(head) }));
  const byAgent = feats.filter((f) => f.heads.every((h) => h.agent)).length;
  if (feats.length !== 5 || byAgent !== 4) throw new Error(`the narration says five features, four by the agent: the runs say ${feats.length} and ${byAgent}`);
  const agent = JSON.parse(readFileSync(join(kiro, 'agents/banshee-builder.json'), 'utf8')) as {
    name: string; tools: string[]; allowedTools: string[];
    toolsSettings: { shell: { allowedCommands: string[]; deniedCommands: string[] }; write: { allowedPaths: string[]; deniedPaths: string[] } };
  };
  const { allowedCommands, deniedCommands } = agent.toolsSettings.shell;
  const { allowedPaths, deniedPaths } = agent.toolsSettings.write;
  if (allowedCommands.length !== 3) throw new Error('the narration says the agent may run three commands');
  if (!deniedCommands.includes('git .*') || !deniedCommands.some((c) => c.includes('dev|preview')) || !['.kiro/agents/**', '.kiro/steering/**', '.kiro/hooks/**'].every((p) => deniedPaths.includes(p))) {
    throw new Error('the narration says the deny list blocks git, the servers and the agent\'s own rules');
  }
  if (allowedPaths.some((p) => !/^(src|tests|e2e|\.kiro\/specs|design|public)\/\*\*$/.test(p))) throw new Error('the narration says the agent writes only code, tests and specs');
  const hookLog = readFileSync(join(runsDir, 'hook-log.txt'), 'utf8').split('\n').filter(Boolean);
  const events = (e: string) => hookLog.filter((l) => l.split(' ')[1] === e).length;
  if (hookLog.length !== 281 || !events('userPromptSubmit') || !events('postToolUse') || !events('stop')) throw new Error(`the narration says the hooks wrote 281 lines on prompts, tool calls and stops: the log has ${hookLog.length}`);
  const mcp = JSON.parse(readFileSync(join(kiro, 'settings/mcp.json'), 'utf8')) as { mcpServers: Record<string, { command: string; args: string[]; autoApprove?: string[] }> };
  const server = mcp.mcpServers['banshee-log'];
  if (!server) throw new Error('the narration says Kiro called our MCP server: .kiro/settings/mcp.json does not register banshee-log');
  const mcpRun = readFileSync(join(runsDir, 'mcp-banshee-log.txt'), 'utf8').split('\n');
  const mcpCalls = mcpRun.slice(mcpRun.indexOf('## stderr') + 1).filter((l) => l.includes('@banshee-log/'));
  if (!mcpCalls.length) throw new Error('mcp-banshee-log.txt shows no call to the banshee-log server');
  const mcpHeader = mcpRun.filter((l) => /^# (command|version|exit code)/.test(l));
  const mcpOut = mcpRun.slice(mcpRun.indexOf('## stdout') + 1).filter((l) => l.trim()).slice(0, 4);

  const group = (d: string) => (d === 'specs' || d === 'steering' ? 'g1' : d === 'agents' ? 'g3' : d === 'settings' ? 'g6' : '');
  const tree = [
    `<div class="t d">.kiro/</div>`,
    `<div class="t d g1">  specs/ (${specs.length})</div>`,
    `<div class="cols g1">${specs.map((s) => `<div class="t f g1">${esc(s)}</div>`).join('')}</div>`,
    ...(['steering', 'hooks', 'agents', 'settings'] as const).flatMap((d) => [
      `<div class="t d ${group(d)}">  ${d}/</div>`,
      ...ls(d).map((s) => `<div class="t f ${group(d)}">    ${esc(s)}</div>`),
    ]),
    `<div class="t d g2 g4">docs/kiro-runs/</div>`,
    `<div class="t f g2 g4">    ${runs.length} kiro-cli runs, unedited</div>`,
    `<div class="t f g5">    hook-log.txt (${hookLog.length} lines)</div>`,
  ].join('');

  // pane 1: a spec Kiro wrote (WHEN/SHALL criteria)
  const specLines = readFileSync(join(kiro, 'specs/ghost-axis/requirements.md'), 'utf8').split('\n');
  const reqs = specLines.slice(specLines.indexOf('## Requirements')).filter((l) => l.trim()).slice(0, 16);
  const md = (l: string) => esc(l.replace(/\*\*/g, '').replace(/`/g, '')).replace(/\b(SHALL( NOT)?|WHEN|THE)\b/g, '<b class="ok">$1</b>');
  // pane 2: the five features, from the run headers
  const featRows = feats.map((f) => `<div class="row"><span class="fn">${esc(f.name)}</span><span>${f.runs.map((r) => `${r}.txt`).join(' + ')}</span><span class="${f.heads[0]!.agent ? 'ok' : 'tick'}">${f.heads[0]!.agent ? '--agent banshee-builder' : 'kiro-cli chat'}</span><span>exit 0 · ${f.heads.map((h) => h.secs).join(' + ')} s</span></div>`).join('');
  // pane 3: a build run scrolling, every tool call
  const runFile = 'ghost-axis-build.txt';
  const run = readFileSync(join(runsDir, runFile), 'utf8').split('\n');
  const runHead = run.slice(0, run.indexOf('## prompt')).filter((l) => /^# (command|version|exit code)/.test(l));
  const tools = run.slice(run.indexOf('## stderr') + 1).filter((l) => l.trim() && !l.includes('status: Completed'));
  if (!tools.some((l) => l.includes('Running: bun run test')) || !tools.some((l) => l.includes('Running: bun run hooks:spec-tests'))) throw new Error(`${runFile} no longer shows the test gates`);
  const cls = (l: string) => (l.includes('Failed') ? 'bad' : l.includes('Running: bun run') ? 'ok' : /Creating|Editing/.test(l) ? 'tick' : '');
  // pane 4: the agent's lists
  const q = (s: string) => `"${esc(s)}"`;
  const json = [
    `{ "name": ${q(agent.name)},`,
    `  "allowedTools": [${agent.allowedTools.map(q).join(', ')}],`,
    `  "shell": {`,
    `    "allowedCommands": [${allowedCommands.map((c) => `<b class="ok">${q(c)}</b>`).join(', ')}],`,
    `    "deniedCommands": [`,
    ...deniedCommands.map((c, i) => `      <b class="bad">${q(c)}</b>${i < deniedCommands.length - 1 ? ',' : ''}`),
    `    ] },`,
    `  "write": {`,
    `    "allowedPaths": [${allowedPaths.map(q).join(', ')}],`,
    `    "deniedPaths": [${deniedPaths.slice(0, 4).map(q).join(', ')},`,
    `      ${deniedPaths.filter((p) => p.startsWith('.kiro/') || p.startsWith('docs/')).map((p) => `<b class="bad">${q(p)}</b>`).join(', ')}, ...]`,
    `  } }`,
  ].join('\n');
  // pane 5: the hook log
  const tail = hookLog.slice(-20).map((l) => {
    const [ts, ev, ...rest] = l.split(' ');
    return `<div><span class="ts">${esc(ts ?? '')}</span> <b class="${ev === 'postToolUse' ? 'ok' : 'tick'}">${esc(ev ?? '')}</b> ${esc(rest.join(' ').trim())}</div>`;
  }).join('');
  const counts = ['userPromptSubmit', 'postToolUse', 'stop'].map((e) => `${events(e)} ${e}`).join(' · ');
  // pane 6: the MCP server and Kiro's calls to it
  const mcpJson = `"banshee-log": {\n  "command": ${q(server.command)},\n  "args": [${server.args.map(q).join(', ')}],\n  "autoApprove": [${(server.autoApprove ?? []).map(q).join(', ')}]\n}`;

  const t = pack.theme;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
*{box-sizing:border-box}
html,body{margin:0;width:1280px;height:720px;overflow:hidden;background:radial-gradient(800px 560px at 88% 8%,#6236E055,transparent 62%),#15121C;color:#F4F1FA;font:16px/1.4 ${t.sansFont}}
@keyframes pop{from{opacity:0;transform:translateY(10px) scale(.96)}to{opacity:1;transform:none}}
.ribbon{position:absolute;top:28px;left:36px;background:#F4F1FA;color:#15121C;font:700 12px/1 ${t.sansFont};letter-spacing:.16em;text-transform:uppercase;padding:8px 12px;border-radius:999px;animation:pop .4s cubic-bezier(.16,1,.3,1) both}
h1{position:absolute;left:36px;top:62px;margin:0;font:400 46px/1 ${t.displayFont};animation:pop .6s cubic-bezier(.16,1,.3,1) .1s both}
h1 em{color:#B79CFF}
.tree{position:absolute;left:36px;top:132px;width:340px;height:562px;padding:14px 16px;border-radius:16px;background:#1E1A27;box-shadow:0 0 0 1px rgba(255,255,255,.06);font:500 12.5px/17px ${t.monoFont};animation:pop .5s cubic-bezier(.16,1,.3,1) .2s both}
.tree .t{white-space:pre;overflow:hidden;text-overflow:ellipsis;color:#8C85A0;transition:color .4s,background .4s;border-radius:4px}
.tree .d{color:#C8C0DA;font-weight:700}
.tree .cols{display:grid;grid-template-columns:1fr 1fr;padding-left:30px;column-gap:6px}
body[data-step="1"] .tree .g1,body[data-step="2"] .tree .g2,body[data-step="3"] .tree .g2,body[data-step="4"] .tree .g3,body[data-step="5"] .tree .g5,body[data-step="6"] .tree .g6{color:#F4F1FA;background:rgba(183,156,255,.16)}
.term{position:absolute;left:396px;top:132px;right:36px;height:562px;border-radius:16px;overflow:hidden;background:#0E0C13;box-shadow:0 0 0 1px rgba(255,255,255,.08),0 30px 60px rgba(0,0,0,.45);animation:pop .5s cubic-bezier(.16,1,.3,1) .3s both}
.bar{height:38px;display:flex;align-items:center;gap:8px;padding:0 14px;background:#1A1722;border-bottom:1px solid #2A2535;font:600 13px/1 ${t.monoFont};color:#A49DB6}
.bar i{width:11px;height:11px;border-radius:50%}
.bar span{margin-left:10px}
.pane{position:absolute;left:0;right:0;top:38px;bottom:0;overflow:hidden;padding:48px 20px 16px;font:500 13.5px/20px ${t.monoFont};opacity:0;transition:opacity .45s;color:#9A93AC}
body[data-step="1"] .p1,body[data-step="2"] .p2,body[data-step="3"] .p3,body[data-step="4"] .p4,body[data-step="5"] .p5,body[data-step="6"] .p6{opacity:1}
.pane div{white-space:pre;overflow:hidden;text-overflow:ellipsis}
.p1 div{white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;margin-bottom:6px}
.p1 .h{color:#E9D8FF;font-weight:700}
.p2 .row{display:grid;grid-template-columns:130px 290px 190px 1fr;gap:10px;padding:12px 0;border-bottom:1px solid #221E2C;white-space:normal}
.p2 .row span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.p2 .fn{color:#F4F1FA;font-weight:700}
.p2 .lead{color:#C8C0DA;font:600 15px/1.4 ${t.sansFont};margin-bottom:8px;white-space:normal}
.p3 .hd{color:#E9D8FF;position:relative;z-index:1;background:#0E0C13}
.p3 .clip{position:absolute;left:20px;right:20px;top:118px;bottom:0;overflow:hidden}
.p3 .scroll{will-change:transform}
.ok{color:#7FE0B0!important;font-weight:700}.bad{color:#FF8FA8!important;font-weight:700}.tick{color:#E9C98F!important}
.ts{color:#6F6884}
pre{margin:0;font:inherit;color:#C8C0DA;white-space:pre-wrap}
.lab{position:absolute;right:20px;top:14px;background:rgba(183,156,255,.16);color:#D9C8FF;font:700 11px/1 ${t.sansFont};letter-spacing:.12em;text-transform:uppercase;padding:7px 10px;border-radius:999px;z-index:2}
.p5 .count{position:absolute;right:20px;bottom:16px;padding:10px 14px;border-radius:12px;background:rgba(127,224,176,.1);box-shadow:0 0 0 1px rgba(127,224,176,.3);color:#CFF5E2;font:700 13px/1 ${t.monoFont}}
.p6 .box{margin-top:16px;padding:12px 14px;border-radius:12px;background:#17141F;box-shadow:0 0 0 1px #2A2535}
.p6 .box p{margin:0 0 8px;color:#A49DB6;font:700 11px/1 ${t.sansFont};letter-spacing:.12em;text-transform:uppercase}
.p6 .box div{white-space:normal}
</style></head><body data-step="1">
<div class="ribbon">Built with Kiro</div>
<h1>Specs, five features, an agent and <em>its hooks</em>.</h1>
<div class="tree">${tree}</div>
<div class="term"><div class="bar"><i style="background:#FF5F57"></i><i style="background:#FEBC2E"></i><i style="background:#28C840"></i><span id="file">.kiro/specs/ghost-axis/requirements.md</span></div>
<div class="pane p1"><div class="lab">a spec Kiro wrote</div>${reqs.map((l) => `<div class="${l.startsWith('#') ? 'h' : ''}">${md(l)}</div>`).join('')}</div>
<div class="pane p2"><div class="lab">five features, end to end</div><div class="lead">Built by kiro-cli 2.33.0: spec, failing tests, then code. Headers of the saved runs:</div>${featRows}</div>
<div class="pane p3"><div class="lab">stderr: every tool call</div>${runHead.map((l) => `<div class="hd">${esc(l)}</div>`).join('')}<div class="clip"><div class="scroll">${tools.map((l) => `<div class="${cls(l)}">${esc(l)}</div>`).join('')}</div></div></div>
<div class="pane p4"><div class="lab">the custom agent</div><pre>${json}</pre></div>
<div class="pane p5"><div class="lab">agent hooks: tail of the log</div>${tail}<div class="count">${hookLog.length} lines · ${counts}</div></div>
<div class="pane p6"><div class="lab">our MCP server</div><pre>${esc(mcpJson)}</pre>
<div class="box"><p>Kiro's calls, in mcp-banshee-log.txt</p>${mcpHeader.map((l) => `<div class="hd">${esc(l)}</div>`).join('')}${mcpCalls.map((l) => `<div class="ok">${esc(l)}</div>`).join('')}</div>
<div class="box"><p>What Kiro answered</p>${mcpOut.map((l) => `<div>${esc(l.replace(/`/g, ''))}</div>`).join('')}</div></div>
</div>
<script>
const FILES = {1: '.kiro/specs/ghost-axis/requirements.md', 2: 'docs/kiro-runs/*-build.txt', 3: 'docs/kiro-runs/${runFile}', 4: '.kiro/agents/banshee-builder.json', 5: 'docs/kiro-runs/hook-log.txt', 6: '.kiro/settings/mcp.json + docs/kiro-runs/mcp-banshee-log.txt'};
window.step = (n, secs) => {
  document.body.dataset.step = String(n);
  document.getElementById('file').textContent = FILES[n];
  if (n === 3) {
    const s = document.querySelector('.p3 .scroll'), box = document.querySelector('.p3 .clip');
    const far = s.scrollHeight - box.clientHeight + 16;
    s.style.transition = 'transform ' + secs + 's cubic-bezier(.45,0,.55,1)';
    requestAnimationFrame(() => { s.style.transform = 'translateY(' + (-far) + 'px)'; });
  }
};
</script></body></html>`;
}
const KIRO = kiroSlide();

// --slides: a still of each slide (the Kiro one at each step) in out/slides, to check the layout without filming
if (process.argv.includes('--slides')) {
  const dir = join(OUT, 'slides');
  mkdirSync(dir, { recursive: true });
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  for (const [n, html] of Object.entries({ HOOK, TITLE, HOW, OUTRO, KIRO })) {
    await p.setContent(html, { waitUntil: 'load' });
    await p.waitForTimeout(3500);
    await p.screenshot({ path: join(dir, `${n}.png`) });
    if (n === 'KIRO') {
      for (const step of [2, 3, 4, 5, 6]) {
        await p.evaluate(([n]) => (window as unknown as { step: (n: number, s: number) => void }).step(n!, 1.5), [step]);
        await p.waitForTimeout(step === 3 ? 600 : 1000);
        await p.screenshot({ path: join(dir, `KIRO-${step}.png`) });
        if (step === 3) { await p.waitForTimeout(1500); await p.screenshot({ path: join(dir, 'KIRO-3b.png') }); }
      }
    }
  }
  await b.close();
  console.log(`slides: ${dir}`);
  process.exit(0);
}

// ---- 3. the voice: Chris's American clone (speak.py), one model load for every missing line, cached by text ----
async function speakAll(): Promise<Record<Key, Clip>> {
  mkdirSync(VOICE_DIR, { recursive: true });
  const jobs = (Object.keys(LINES) as Key[]).map((key) => {
    const text = LINES[key].say;
    const hash = createHash('sha1').update(`american|sentence|seam2|${text}`).digest('hex').slice(0, 16);
    return { key, text, out: join(VOICE_DIR, `${key}-${hash}.wav`) };
  });
  const missing = jobs.filter((j) => !existsSync(j.out));
  if (missing.length) {
    console.log(`voice clone: ${missing.length} line(s) to speak`);
    const list = join(TMP, 'lines.json');
    writeFileSync(list, JSON.stringify(missing.map(({ text, out }) => ({ text, out }))));
    const p = spawnSync(SPEAK, [SPEAK_SCRIPT, '--profile', 'american', '--chunk', 'sentence', '--batch', list], { stdio: 'inherit' });
    if (p.status !== 0) throw new Error('the American voice clone (speak.py) failed');
  }
  const clips = {} as Record<Key, Clip>;
  const log: string[] = [];
  for (const job of jobs) {
    if (!existsSync(job.out)) throw new Error(`speak.py wrote no ${job.out}`);
    // paced a little brisker, rumble cut, and levelled so no line jumps out or sinks under the music
    const ready = join(TMP, `${job.key}-voice.wav`);
    const pace = 'highpass=f=70,atempo=1.1';
    const gain = (VOICE_LUFS - lufs(job.out, pace)).toFixed(2);
    const done = sh(['ffmpeg', '-y', '-v', 'error', '-i', job.out, '-af', `${pace},volume=${gain}dB,aresample=48000`, '-c:a', 'pcm_f32le', ready]);
    if (done.exitCode) throw new Error(`could not level ${job.key}: ${done.stderr.toString()}`);
    clips[job.key] = { file: ready, ms: durationMs(ready) };
    log.push(`[${job.key}] ${(clips[job.key].ms / 1000).toFixed(1)} s  ${gain} dB  speak.py --profile american -> ${job.out}\n  "${job.text}"`);
  }
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, 'demo-narration.txt'), `${log.join('\n\n')}\n`);
  return clips;
}
const N = await speakAll();
console.log(`narration: ${(Object.values(N).reduce((s, c) => s + c.ms, 0) / 1000).toFixed(1)} s of voice (see out/demo-narration.txt)`);
if (process.argv.includes('--voice-only')) process.exit(0);

// the app's own knock (public/clips/knock-01.wav, CC0) for the opening: the first two knocks, under the voice
const KNOCK = join(TMP, 'knock.wav');
{
  const trim = 'atrim=0.3:3.1,asetpts=PTS-STARTPTS,afade=t=out:st=2.5:d=0.3';
  const gain = (SFX_LUFS - lufs(join(ROOT, 'public/clips/knock-01.wav'), trim)).toFixed(2);
  const k = sh(['ffmpeg', '-y', '-v', 'error', '-i', join(ROOT, 'public/clips/knock-01.wav'), '-af', `${trim},volume=${gain}dB,aresample=48000`, '-c:a', 'pcm_f32le', KNOCK]);
  if (k.exitCode) throw new Error('could not cut the knock');
}

// ---- 4. filming, on the 1920x1080 stage: the live site runs in the browser window's iframe, the phone beside it ----
// The phone mirror: the second page's screen, its label, and the buzz drawn around it (one soft fade per buzz, no
// flicker), plus the pattern it vibrated. Slides fade over it.
const PHONE = { x: 1460, y: 122, w: 390, h: 844, s: 0.92, pad: 12 }; // x, y: where the screen sits on the stage; s: its scale
const SHOWN_W = Math.round(PHONE.w * PHONE.s), SHOWN_H = Math.round(PHONE.h * PHONE.s);
const phoneMarkup = `<style>
#phone{position:absolute;left:${PHONE.x - PHONE.pad}px;top:${PHONE.y - PHONE.pad}px;z-index:3;pointer-events:none;opacity:0;transform:translateY(60px);transition:opacity .6s,transform .9s cubic-bezier(.16,1,.3,1)}
#phone.on{opacity:1;transform:none}
#phone .body{width:${SHOWN_W + PHONE.pad * 2}px;height:${SHOWN_H + PHONE.pad * 2}px;padding:${PHONE.pad}px;border-radius:56px;background:#0B0A0E;box-shadow:0 0 0 2px #2B2833 inset,0 30px 60px -10px rgba(60,35,20,.45),0 60px 120px -30px rgba(60,35,20,.35)}
#phimg{display:block;width:${SHOWN_W}px;height:${SHOWN_H}px;border-radius:42px;background:#16121F;object-fit:cover}
#phone .lab{position:absolute;left:0;right:0;top:-46px;text-align:center}
#phone .lab span{display:inline-block;white-space:nowrap;background:${pack.theme.ink};color:#fff;font:700 13px/1 ${pack.theme.sansFont};letter-spacing:.14em;text-transform:uppercase;padding:10px 14px;border-radius:999px}
#phone .wave{position:absolute;top:270px;width:46px;height:240px;opacity:0}
#phone .wave.l{left:-58px}#phone .wave.r{right:-58px;transform:scaleX(-1)}
#phone .wave.on{animation:wave 1.4s ease-out both}
@keyframes wave{0%{opacity:0}18%{opacity:1}100%{opacity:0}}
#phpat{position:absolute;left:50%;bottom:-54px;transform:translateX(-50%);display:flex;align-items:center;gap:10px;background:#fff;color:${pack.theme.ink};font:700 14px/1 ${pack.theme.sansFont};padding:10px 14px;border-radius:999px;box-shadow:0 12px 30px rgba(40,25,15,.22);opacity:0;transition:opacity .4s;white-space:nowrap}
#phpat.on{opacity:1}
#phpat .bars{display:flex;align-items:center;height:16px}
#phpat .bars i{display:block;height:16px;border-radius:3px;background:#6236E0}
#phpat .bars u{display:block;height:2px;background:#C9C0DA}
</style>
<div id="phone"><div class="lab"><span>The phone: a second browser</span></div>
<svg class="wave l" viewBox="0 0 46 240"><g fill="none" stroke="#6236E0" stroke-width="5" stroke-linecap="round"><path d="M40 80q-16 40 0 80"/><path d="M26 56q-26 64 0 128"/><path d="M12 32q-36 88 0 176"/></g></svg>
<svg class="wave r" viewBox="0 0 46 240"><g fill="none" stroke="#6236E0" stroke-width="5" stroke-linecap="round"><path d="M40 80q-16 40 0 80"/><path d="M26 56q-26 64 0 128"/><path d="M12 32q-36 88 0 176"/></g></svg>
<div class="body"><img id="phimg" alt=""></div><div id="phpat"><span>Vibrate</span><span class="bars"></span><span class="ms"></span></div></div>
<script>
window.phone = {
  show(on) { document.getElementById('phone').classList.toggle('on', on); },
  frame(data) { document.getElementById('phimg').src = 'data:image/jpeg;base64,' + data; },
  buzz(p) {
    for (const w of document.querySelectorAll('#phone .wave')) { w.classList.remove('on'); void w.getBoundingClientRect(); w.classList.add('on'); }
    const bars = document.querySelector('#phpat .bars');
    bars.replaceChildren(...p.map((ms, i) => { const e = document.createElement(i % 2 ? 'u' : 'i'); e.style.width = Math.max(4, ms / 4) + 'px'; return e; }));
    document.querySelector('#phpat .ms').textContent = p.join(' · ') + ' ms';
    const pat = document.getElementById('phpat'); pat.classList.add('on');
  },
  place(x, y, s) { document.getElementById('win').style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + s + ')'; },
};
</script>`;

const clips: { file: string; at: number }[] = [];
const cuts: { from: number; to: number }[] = [];
const REC = join(TMP, 'rec');
mkdirSync(REC, { recursive: true });
const filmLog: string[] = [];
let endMs = 0;
let t0 = 0;
let frames: Frame[] = [];
let browser: Browser | undefined;
let phoneCtx: BrowserContext | undefined;
let room: { room: string; stationToken: string; bandToken: string } | null = null;
let stationFrame: PwFrame | null = null;
/** Closes the paired room on the relay (DELETE with the station's token), so no room stays open after filming. */
async function closeRoom() {
  if (!room || !stationFrame) return;
  const r = room;
  room = null;
  const status = await stationFrame.evaluate(async ({ room, token }) => (await fetch(`/relay/${room}?token=${encodeURIComponent(token)}`, { method: 'DELETE' })).status, { room: r.room, token: r.stationToken }).catch((e) => String(e));
  filmLog.push(`relay room ${r.room} closed: DELETE -> ${status}`);
}
try {
  browser = await chromium.launch();
  const page: Page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, colorScheme: 'dark' });
  // the stage is served at a made-up path of the site itself, so the station in its frame is same-origin: it keeps its
  // storage and its relay room as it does for a visitor
  const stageUrl = `${BASE}__demo-stage.html`;
  const html = stageHtml(pack, { url: SHOWN }).replace('<iframe id="slide"></iframe>', `${phoneMarkup}<iframe id="slide"></iframe>`);
  await page.route(stageUrl, (r) => r.fulfill({ contentType: 'text/html', body: html }));
  await page.goto(stageUrl, { waitUntil: 'load' });
  const app = page.frameLocator('#app');
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`station ${m.type()}: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`station pageerror: ${e.message}`));

  const stage = (fn: string, ...args: unknown[]) =>
    page.evaluate(({ fn, args }) => (window as unknown as { stage: Record<string, (...a: unknown[]) => unknown> }).stage[fn](...args), { fn, args });
  const phoneUi = (fn: string, ...args: unknown[]) =>
    page.evaluate(({ fn, args }) => (window as unknown as { phone: Record<string, (...a: unknown[]) => unknown> }).phone[fn](...args), { fn, args });
  let onSlide = true;
  async function show(html: string) {
    onSlide = true;
    await stage('slide', html);
  }
  // the opening slide is up before the first frame, so the video starts on it, not on an empty stage
  await show(HOOK);
  await sleep(700);
  const stopRec = await startScreencast(page, REC);
  t0 = Date.now();
  const now = () => Date.now() - t0;

  /** Plays a line. Each step runs at its share of the line (0..1); the line always plays out in full. */
  async function narrate(key: Key, steps: [number, () => Promise<unknown>][] = [], tail = 300) {
    const c = N[key];
    const line = LINES[key] as { cap?: string; step?: string };
    const at = now();
    clips.push({ file: c.file, at });
    if (!onSlide && line.cap) await stage('caption', line.cap, line.step ?? '');
    for (const [share, fn] of steps) {
      await sleep(Math.max(0, at + c.ms * share - now()));
      await fn();
    }
    await sleep(Math.max(0, c.ms - (now() - at)) + tail);
  }
  /** A wait on the network with no voice playing: everything but `keep` ms of it is cut from the video. */
  async function waitCut<T>(fn: () => Promise<T>, keep = 1000): Promise<T> {
    const a = now();
    const r = await fn();
    const b = now();
    if (b - a > keep + 600) cuts.push({ from: a + keep / 2, to: b - keep / 2 });
    return r;
  }
  async function openApp(path: string) {
    await page.locator('#app').evaluate((f: HTMLIFrameElement, u) => { f.src = u; }, BASE + path);
    await stage('url', `${SHOWN}/${path}`.replace(/\/$/, ''));
  }
  async function enterApp() { // the window rises in while the next line starts
    onSlide = false;
    await stage('unslide');
  }
  /** Zooms the window onto an element or a rect in the app (its on-screen part); null goes back to the whole window. */
  async function focus(target: Locator | { x: number; y: number; w: number; h: number } | null, max = 2) {
    const r = target && 'evaluate' in target
      ? await target.evaluate((el) => {
        const b = el.getBoundingClientRect();
        const x = Math.max(0, b.left), y = Math.max(0, b.top);
        return { x, y, w: Math.min(innerWidth, b.right) - x, h: Math.min(innerHeight, b.bottom) - y };
      })
      : target;
    await stage('focus', r, max);
    await sleep(ZOOM_MS);
  }
  async function pointAt(loc: Locator) {
    const b = await loc.boundingBox();
    if (!b) throw new Error('the cursor cannot point at an element that is not on screen');
    await stage('cursor', b.x + b.width / 2, b.y + b.height / 2);
    await sleep(850);
  }
  async function clickOn(loc: Locator) {
    await pointAt(loc);
    await stage('click');
    await loc.click();
  }
  const scrollPage = async (top: number) => {
    await app.locator('html').evaluate((_, top) => window.scrollTo({ top, behavior: 'smooth' }), top);
    await sleep(800);
  };

  // -- the hook: the app's own knock, then the line --
  clips.push({ file: KNOCK, at: now() + 200 });
  await sleep(1300);
  await narrate('hook', [], 500);

  // -- title card; the station loads behind it --
  await show(TITLE);
  await sleep(300);
  await openApp('');
  await narrate('title');
  stationFrame = await (await page.locator('#app').elementHandle())!.contentFrame();
  if (!stationFrame) throw new Error('no station frame');
  const play = app.getByRole('button', { name: 'Play the demo' });
  await waitCut(() => play.waitFor(WAIT));
  if (!(await app.locator('[data-card="phone-band"]').innerText()).includes('on any network')) throw new Error('the live station does not say "any network": is the deploy of 2fabb08 live?');

  // -- Play the demo: knock left, doorbell right, the urgent baby in the centre --
  await enterApp();
  const field = app.locator('[data-card="ghosts"]');
  const ghosts = app.locator('.bb-ghost-field__items li[data-class]');
  await narrate('demo', [
    [shareOf('demo', 'I press'), () => clickOn(play)],
    [shareOf('demo', 'A knock lands'), async () => {
      await ghosts.first().waitFor({ state: 'attached', ...WAIT });
      await page.mouse.move(4, 4);
      await scrollPage(150);
    }],
  ]);
  await ghosts.nth(2).waitFor({ state: 'attached', ...WAIT });
  // the baby: the centre lane, top rows (newest at the top)
  const fieldBox = await field.evaluate((el) => { const b = el.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; });
  await narrate('baby', [
    [0.0, () => focus({ x: fieldBox.x + fieldBox.w * 0.22, y: Math.max(0, fieldBox.y + 50), w: fieldBox.w * 0.56, h: fieldBox.h * 0.45 }, 1.8)],
    [shareOf('baby', 'Every ghost has words'), () => focus(null)],
  ]);
  const tryCard = app.locator('[data-card="try"]');
  await narrate('side', [
    [0.1, () => focus(tryCard, 1.9)],
    [shareOf('side', 'as the card says'), () => pointAt(tryCard.getByText('The side is simulated', { exact: false }))],
  ]);

  // -- your phone is the band: a second page joins through the relay --
  await stage('hideCursor');
  await focus(null);
  phoneCtx = await browser.newContext({ viewport: { width: PHONE.w, height: PHONE.h }, deviceScaleFactor: 2, hasTouch: true, colorScheme: 'dark' });
  await phoneCtx.exposeBinding('bbBuzz', (_src, p: unknown) => {
    const pat = Array.isArray(p) ? p as number[] : [Number(p)];
    filmLog.push(`phone vibrate ${JSON.stringify(pat)} at ${(now() / 1000).toFixed(1)} s`);
    if (pat.reduce((s, n) => s + n, 0) >= 20) void phoneUi('buzz', pat).catch(() => undefined); // the 1 ms arming buzz is not drawn
  });
  await phoneCtx.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'vibrate', { configurable: true, value: (p: unknown) => { (window as unknown as { bbBuzz?: (p: unknown) => void }).bbBuzz?.(p); return true; } });
  });
  const phone = await phoneCtx.newPage();
  phone.on('console', (m) => { if (m.type() === 'error') errors.push(`phone ${m.type()}: ${m.text()}`); });
  phone.on('pageerror', (e) => errors.push(`phone pageerror: ${e.message}`));
  // warm the phone's cache off screen, so opening the link later is quick
  await phone.goto(`${BASE}phone.html?preview=1`, { waitUntil: 'load' });
  // mirror the phone's screen into the stage: newest frame wins, one in flight at a time
  const pcdp = await phoneCtx.newCDPSession(phone);
  let latest: string | null = null;
  let busy = false;
  const pump = async () => {
    if (busy) return;
    busy = true;
    while (latest) {
      const d = latest;
      latest = null;
      await phoneUi('frame', d).catch(() => undefined);
    }
    busy = false;
  };
  pcdp.on('Page.screencastFrame', (e) => {
    pcdp.send('Page.screencastFrameAck', { sessionId: e.sessionId }).catch(() => undefined);
    latest = e.data;
    void pump();
  });
  await pcdp.send('Page.startScreencast', { format: 'jpeg', quality: 88, maxWidth: PHONE.w * 2, maxHeight: PHONE.h * 2, everyNthFrame: 1 });
  const phonePoint = async (loc: Locator) => {
    const b = await loc.boundingBox();
    if (!b) throw new Error('the phone button is not on screen');
    await stage('cursor', PHONE.x + (b.x + b.width / 2) * PHONE.s, PHONE.y + (b.y + b.height / 2) * PHONE.s);
    await sleep(850);
  };
  const phoneTap = async (loc: Locator) => {
    await phonePoint(loc);
    await stage('click');
    await loc.click();
  };

  const pairBtn = app.getByRole('button', { name: 'Pair a phone' });
  const qr = app.getByRole('dialog', { name: 'Scan with your phone' });
  const wear = phone.getByRole('button', { name: 'Wear the band' });
  await narrate('pair', [
    [shareOf('pair', 'I press'), async () => {
      await clickOn(pairBtn);
      await qr.waitFor(WAIT);
      await expectRoom();
    }],
    [shareOf('pair', 'On the right'), async () => {
      await phoneUi('place', 70, 150, 1);
      await phone.goto(`${BASE}phone.html?room=${room!.room}&key=${room!.bandToken}`, { waitUntil: 'load' });
      await phone.locator('[data-state="connected"]').waitFor(WAIT);
      await sleep(300);
      await phoneUi('show', true);
    }],
    [shareOf('pair', 'I tap'), async () => {
      await qr.waitFor({ state: 'hidden', ...WAIT });
      await phoneTap(wear);
      await phone.getByText('Wearing the band. Keep this screen on.').waitFor(WAIT);
    }],
  ]);
  async function expectRoom() {
    for (let i = 0; i < 50 && !room; i++) {
      room = await stationFrame!.evaluate(() => JSON.parse(sessionStorage.getItem('banshee-band.relay-room.v2') ?? 'null'));
      if (!room) await sleep(200);
    }
    if (!room) throw new Error('the station made no relay room');
    filmLog.push(`relay room ${room.room} opened`);
  }
  await app.locator('[data-card="phone-band"] [role="status"]').filter({ hasText: '1 phone band connected' }).waitFor(WAIT);

  const side = (word: string) => tryCard.locator('label').filter({ hasText: new RegExp(`^\\W*${word}$`) });
  await narrate('knock', [
    [0.0, async () => {
      await clickOn(side('Left'));
      await clickOn(tryCard.getByRole('button', { name: 'Knock', exact: true }));
      await phone.locator('[data-arrow="left"]').waitFor(WAIT);
    }],
  ], 600);
  const gotIt = phone.getByRole('button', { name: 'Got it' });
  await narrate('urgent', [
    [0.0, async () => {
      await clickOn(side('Centre'));
      await clickOn(tryCard.getByRole('button', { name: 'Baby', exact: true }));
      await phone.locator('html[data-urgent]').waitFor({ state: 'attached', ...WAIT });
    }],
    [shareOf('urgent', 'until you tap'), async () => {
      await phoneTap(gotIt);
      await phone.locator('html[data-urgent]').waitFor({ state: 'detached', ...WAIT });
    }],
  ], 700);
  await closeRoom();
  await pcdp.send('Page.stopScreencast').catch(() => undefined);
  await phoneUi('show', false);
  await stage('focus', null);
  await sleep(ZOOM_MS);
  filmLog.push(`phone after the room closed: ${(await phone.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 160)}`);
  filmLog.push(`station card after the room closed: ${(await app.locator('[data-card="phone-band"]').innerText()).replace(/\s+/g, ' ').slice(0, 160)}`);
  await phoneCtx.close();
  phoneCtx = undefined;

  // -- the phone preview overlay --
  const previewBtn = app.getByRole('button', { name: 'No phone? Preview the phone band' });
  const previewDialog = app.getByRole('dialog', { name: 'Phone band preview' });
  await narrate('preview', [
    [0.0, async () => {
      await clickOn(previewBtn);
      await previewDialog.waitFor(WAIT);
      await previewDialog.frameLocator('iframe').locator('.bb-phone__class').filter({ hasText: 'Knock' }).waitFor(WAIT);
      await focus(previewDialog, 1.6);
    }],
  ], 3500);

  // -- how it works, Kiro, outro --
  await show(HOW);
  const closePreview = sleep(800).then(async () => {
    await previewDialog.getByRole('button', { name: 'Close' }).click();
    await page.locator('#app').evaluate((f: HTMLIFrameElement) => { f.src = 'about:blank'; });
  });
  await narrate('how', [], 500);
  await closePreview;
  await show(KIRO);
  const kiroStep = (n: number, secs = 0) => page.frameLocator('#slide').locator('body').evaluate((_, [n, secs]) => (window as unknown as { step: (n: number, s: number) => void }).step(n, secs), [n, secs]);
  const at = (p: string) => shareOf('kiro', p);
  await narrate('kiro', [
    [at('Then Kiro built'), () => kiroStep(2)],
    [at('Four ran'), () => kiroStep(3, (N.kiro.ms * (at('It may run') - at('Four ran'))) / 1000 - 0.4)],
    [at('It may run'), () => kiroStep(4)],
    [at('Its hooks fired'), () => kiroStep(5)],
    [at('And Kiro called'), () => kiroStep(6)],
  ], 800);
  await show(OUTRO);
  await narrate('outro');
  await sleep(1000);

  if (errors.length) console.log(`the pages logged errors while filming (check the shot):\n${errors.join('\n')}`);
  endMs = now();
  frames = await stopRec();
  console.log(`${frames.length} frames`);
} catch (e) {
  // what the stage showed when filming stopped, to see why
  await browser?.contexts()[0]?.pages()[0]?.screenshot({ path: join(OUT, 'film-failed.png') }).catch(() => undefined);
  throw e;
} finally {
  await closeRoom().catch(() => undefined);
  await phoneCtx?.close().catch(() => undefined);
  await browser?.close().catch(() => undefined);
  if (filmLog.length) {
    mkdirSync(OUT, { recursive: true });
    writeFileSync(join(OUT, 'film-log.txt'), `${filmLog.join('\n')}\n`);
    console.log(filmLog.join('\n'));
  }
}

// ---- 5. what filming leaves for the edit (out/stems): the whole take, the cut spans, every line and where it starts ----
// the cut spans on whole frames, so the picture Concat cuts and the voice laid here agree to the frame
const cutSecs = cuts.map((c) => ({ from: Math.round((c.from / 1000) * 30) / 30, to: Math.round((c.to / 1000) * 30) / 30 }));
const cutBefore = (sec: number) => cutSecs.filter((c) => c.to <= sec).reduce((s, c) => s + (c.to - c.from), 0);
for (const c of clips) if (cutSecs.some((k) => c.at / 1000 > k.from && c.at / 1000 < k.to)) throw new Error('a voice line starts inside a cut');
rmSync(STEMS, { recursive: true, force: true });
mkdirSync(join(STEMS, 'voice'), { recursive: true });
const list = join(TMP, 'frames.txt');
const taken = writeConcat(frames, { t0, endMs, fps: 30, file: list });
const pic = sh(['ffmpeg', '-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-vf', 'fps=30,scale=1920:1080:out_range=tv,format=yuv420p',
  '-t', taken.toFixed(3), '-an', '-c:v', 'libx264', '-crf', '16', '-preset', 'medium', '-g', '30', join(STEMS, 'capture.mp4')], true);
if (pic.exitCode) throw new Error('ffmpeg could not encode the capture');
const keys = Object.keys(LINES) as Key[];
const lines = clips.map((c, i) => {
  const line = c.file === KNOCK ? 'knock-sound' : keys.find((k) => N[k].file === c.file) ?? `line${i}`;
  const file = join('voice', `${String(i + 1).padStart(2, '0')}-${line}.wav`);
  copyFileSync(c.file, join(STEMS, file));
  return { line, file, at: Math.round((c.at / 1000 - cutBefore(c.at / 1000)) * 1000) / 1000 };
});
const seconds = taken - cutBefore(Infinity);
const lay = lines.map((l, i) => `[${i}:a]adelay=${Math.round(l.at * 1000)}|${Math.round(l.at * 1000)},aformat=channel_layouts=stereo[a${i}]`).join(';')
  + `;${lines.map((_, i) => `[a${i}]`).join('')}amix=inputs=${lines.length}:normalize=0[v]`;
const vo = sh(['ffmpeg', '-y', '-v', 'error', ...lines.flatMap((l) => ['-i', join(STEMS, l.file)]), '-filter_complex', lay, '-map', '[v]',
  '-t', seconds.toFixed(3), '-ar', '48000', '-c:a', 'pcm_f32le', join(STEMS, 'voice.wav')], true);
if (vo.exitCode) throw new Error('ffmpeg could not lay the voice track');
writeFileSync(join(STEMS, 'edit.json'), `${JSON.stringify({ seconds, cuts: cutSecs, lines } satisfies Edit, null, 2)}\n`);
console.log(`take ${taken.toFixed(1)} s; ${cutSecs.length} network wait(s) to cut, ${cutBefore(Infinity).toFixed(1)} s; the edit is ${seconds.toFixed(1)} s`);
await finish();
