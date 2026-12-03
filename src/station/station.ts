import { createCapture, fetchClip, loadManifest, type ClipInfo } from '../audio';
import { createBandLink, createPhoneOutput, mountBandSimulator, type HapticOutput } from '../band';
import { createBearingWindow } from '../bearing';
import { createClassifier, type Classifier } from '../classify';
import { createGlyph, mountGhostField } from '../ghosts';
import { DEMO_STEPS, planDemo } from './demo';
import { mountDiary } from './diary-view';
import { mountEmptyField, type EmptyField } from './empty-field';
import { mountHint, type Hint } from './hint';
import { mountBuzzStrip } from './buzz-strip';
import { mountPhonePreview } from './phone-preview-view';
import '../ui/magic.css';
import './phone-preview.css';
import { mountPhoneBand } from './phone-card';
import { browserEnv, savedRoom } from '../relay';
import { sideOf } from '../haptics';
import { hasAutoplayed, markAutoplayed, shouldAutoplay } from './autoplay';
import { mountDemoStop } from './demo-stop';
import { GHOST_TRAIL_MS, SIDE_UNKNOWN_NOTE } from './constants';
import { failureText, LIVE_FAILURE_TEXT, mutedText } from './format';
import { mountDock } from './dock';
import { showUnknownNote } from './side-note';
import { mountEventList } from './list';
import { mountListenCard } from './listen';
import { createLive, type Live } from './live';
import { MONO_TEXT } from './mono';
import { markOnboarded, micSupport, shouldShowIntro } from './onboarding';
import { LOADING_LISTENER } from './demo-view';
import { mountOnboarding, type Onboarding } from './onboarding-sheet';
import { mountPipelineView } from './pipeline-view';
import { runSound } from './runner';
import { createSettingsEngine, effectiveOutput, isMuted, loadSettings, outputsFor, type StationSettings } from './settings';
import { browserStorage, mountSettings } from './settings-panel';
import { mountStatusPill } from './status';
import { mountTrySound } from './try-sound';
import type { ListenState, LiveDeps, RunnerDeps, RunResultOk, TrySide } from './types';

const LOADING_MODEL = LOADING_LISTENER;
/** The urgency key's caption: what the ghost field's subtitle said before fast-hero. */
const KEY_CAPTION = 'Shape is the sound, place is the side, glow is how urgent.';
const LISTENING = 'Listening to the clip';
const MODEL_FAILED = 'The sound model could not be loaded. Reload the page to try again.';
const CAPTURE_FAILED = 'Audio could not start because of an unexpected problem. Reload the page and try again.';

/** This tab's sessionStorage, or null where it is blocked. */
function sessionStore(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function card(tag: 'section' | 'div', className: string, name: string): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  node.dataset.card = name;
  return node;
}

function heading(text: string, id: string): HTMLHeadingElement {
  const h = document.createElement('h2');
  h.className = 'bb-heading';
  h.id = id;
  h.textContent = text;
  return h;
}

/**
 * The urgency key under the ghost field: the same ghost at the three urgency sizes, each with its word, so
 * size and outline weight read as urgency before the first sound arrives.
 */
function urgencyKey(): HTMLElement {
  const key = document.createElement('ul');
  key.className = 'bb-station-key';
  key.setAttribute('aria-label', 'Urgency key');
  for (const [urgency, word] of [['low', 'Low'], ['medium', 'Medium'], ['high', 'Urgent']] as const) {
    const item = document.createElement('li');
    item.className = 'bb-station-key__item';
    const label = document.createElement('span');
    label.textContent = word;
    item.append(createGlyph('other', urgency), label);
    key.append(item);
  }
  return key;
}

/**
 * Builds the listening station inside `root` (the page's `<main>`, after its title block): the Try a sound
 * card, the ghost field, the Latest alert and Recent sounds card, the band simulator and the pipeline card,
 * plus the status pill in `#station-status`. On load it reads the clip list and starts loading the sound
 * model (`createClassifier`), so it is ready by the first press; every press runs the clip through `runSound`
 * and shows the result as a ghost, a row, the Latest alert and the simulator's pattern. Nothing records or plays audio.
 */
export function mountStation(root: HTMLElement): void {
  const phone = createPhoneOutput();
  // Read once at load. A desktop browser may have navigator.vibrate and no motor: only a touch device counts.
  const vibrates = phone.available() && (navigator.maxTouchPoints > 0 || window.matchMedia('(pointer: coarse)').matches);
  // The saved settings, read once; the Settings sheet sends every later change to apply().
  let settings: StationSettings = loadSettings(browserStorage());
  // The wristband: in use only while connected; every link change re-applies the outputs (see below).
  const band = createBandLink();
  const effective = () => effectiveOutput(settings.output, { phone: vibrates, band: band.state() === 'connected' });
  const status = mountStatusPill(document.getElementById('station-status') ?? root, vibrates);
  status.setOutput(effective());

  const controls = document.createElement('div');
  controls.className = 'bb-station-controls';
  const listenCard = card('section', 'bb-card bb-station-listen', 'listen');
  const tryCard = card('section', 'bb-card bb-station-try', 'try');
  tryCard.id = 'try-sound';
  // The phone dock's pill: shown only while the dock is collapsed, it opens the Try a sound card again.
  const dockPill = document.createElement('button');
  dockPill.type = 'button';
  dockPill.className = 'bb-pill bb-pill--secondary bb-station-dock__pill';
  const chevron = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  chevron.setAttribute('viewBox', '0 0 12 12');
  chevron.setAttribute('aria-hidden', 'true');
  const chevronPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  chevronPath.setAttribute('d', 'M2 8 6 4l4 4');
  chevron.append(chevronPath);
  dockPill.append(chevron, 'Try a sound');
  controls.append(listenCard, dockPill, tryCard);
  const dock = mountDock(controls, dockPill, tryCard);
  // The first screen on a phone: the hint (while shown) and the ghost field fill the space above the dock.
  const stage = document.createElement('div');
  stage.className = 'bb-station-stage';
  const ghostCard = card('section', 'bb-card bb-station-ghosts', 'ghosts');
  const side = document.createElement('div');
  side.className = 'bb-station-side-column';
  const alertsCard = card('section', 'bb-card bb-station-alerts', 'alerts');
  alertsCard.setAttribute('aria-labelledby', 'alert-title');
  const simHost = card('div', 'bb-station-sim', 'simulator');
  const phoneCard = card('section', 'bb-card bb-station-phone', 'phone-band');
  const pipelineCard = card('section', 'bb-card bb-station-pipeline', 'pipeline');
  const diaryCard = card('section', 'bb-card bb-station-diary', 'diary');
  side.append(alertsCard, phoneCard, simHost);
  stage.append(ghostCard);
  root.append(controls, stage, side, diaryCard, pipelineCard);

  const ghostHead = document.createElement('div');
  ghostHead.className = 'bb-station-ghosts__head';
  const ghostTitles = document.createElement('div');
  ghostTitles.className = 'bb-station-ghosts__titles';
  ghostTitles.append(heading('Ghost field', 'ghosts-title'));
  // The Stop demo pill shows while the demo plays (demo-autoplay R2); a press stops it after the current step.
  const demoStop = mountDemoStop(ghostTitles, { onStop: () => void (stopRequested = true) });
  // After a demo, one quiet offer to see it again beside the field; it never loops by itself.
  const playAgain = document.createElement('button');
  playAgain.type = 'button';
  playAgain.className = 'bb-pill bb-pill--secondary bb-station-demo-stop bb-station-play-again';
  playAgain.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3.5v9l7.5-4.5z" /></svg>';
  playAgain.append('Play again');
  playAgain.hidden = true;
  playAgain.addEventListener('click', () => startDemo());
  ghostTitles.append(playAgain);
  ghostHead.append(ghostTitles);
  const buzz = mountBuzzStrip(ghostHead);
  ghostCard.setAttribute('aria-labelledby', 'ghosts-title');
  ghostCard.append(ghostHead);
  let empty: EmptyField | null = null;
  // The side-unknown note shows only while a ghost on the field has an unknown side, or after the one-channel
  // microphone note was given (station-polish R6).
  let unknownSides: string[] = [];
  let monoNoted = false;
  const syncUnknownNote = (): void => {
    unknownNote.hidden = !showUnknownNote(unknownSides, monoNoted);
  };
  const field = mountGhostField(ghostCard, {
    ttlMs: GHOST_TRAIL_MS,
    trail: true,
    atmosphere: true,
    overlay: () => empty?.box ?? null,
    onChange: (ghosts) => {
      unknownSides = ghosts.map((g) => g.side);
      syncUnknownNote();
    },
  });
  empty = mountEmptyField(ghostCard.querySelector<HTMLElement>('.bb-ghost-field') ?? ghostCard, { onDemo: () => startDemo() });
  field.refreshOverlay();
  // The phone preview sits in the card beside the canvas from 720 px (phone-preview R1); the title follows the
  // pairing through the phone card's onPaired.
  const preview = mountPhonePreview(ghostCard);
  // The urgency key and the side-unknown note sit under the Recent row, outside the card, so the canvas keeps the
  // room (fast-hero R5). The key's caption carries the words the field's subtitle used to hold.
  const unknownNote = document.createElement('p');
  unknownNote.className = 'bb-station-ghosts__unknown';
  unknownNote.textContent = SIDE_UNKNOWN_NOTE;
  unknownNote.hidden = true;
  const ghostFoot = document.createElement('div');
  ghostFoot.className = 'bb-station-ghosts__foot';
  ghostFoot.dataset.ghostFoot = '';
  const keyCaption = document.createElement('p');
  keyCaption.className = 'bb-station-key__caption';
  keyCaption.textContent = KEY_CAPTION;
  ghostFoot.append(keyCaption, urgencyKey(), unknownNote);
  side.append(ghostFoot);

  pipelineCard.setAttribute('aria-labelledby', 'pipeline-title');
  const pipelineNote = document.createElement('p');
  pipelineNote.className = 'bb-station-pipeline__note';
  pipelineNote.textContent = 'Each step of a run and how long it took.';
  pipelineCard.append(heading('Pipeline', 'pipeline-title'), pipelineNote);
  const pipeline = mountPipelineView(pipelineCard);

  const list = mountEventList(alertsCard);
  // The Sound diary keeps today's alerts (class, side, urgency, time) on this device only.
  const diary = mountDiary(diaryCard, { storage: browserStorage(), now: () => Date.now() });
  // The Latest alert announces each event; the simulator's line stays visible text, so nothing is said twice.
  const simulator = mountBandSimulator(simHost, { announce: false });
  // A phone paired as the band gets every alert too, whatever Buzz on says (phone-band R8.6); it plays only while
  // a phone is in the room.
  const phoneBand = mountPhoneBand(phoneCard, { env: browserEnv(), storage: sessionStore(), pageOrigin: location.origin, onPaired: (paired) => preview.setPaired(paired) });
  // The simulator's output also lights the wrist strip in the ghost field's head: the same command, the same timing.
  const simulatorOut: HapticOutput = {
    ...simulator.output,
    play(command) {
      simulator.output.play(command);
      buzz.play(command);
      preview.show(command, phoneBand.output.available());
    },
    stop() {
      simulator.output.stop();
      buzz.stop();
    },
  };
  const outputsNow = (): HapticOutput[] => [...outputsFor(effective(), { simulator: simulatorOut, phone, band: band.output }), phoneBand.output];
  let outputs = outputsNow();
  /** The clocks both paths share: a monotonic one for stage times and the wall clock for event times. */
  const clocks = { now: () => performance.now(), epoch: () => Date.now() };

  let classifier: Classifier | null = null;
  let loading: Promise<Classifier> | null = null;
  // Built once each and changed in place by apply(): the runner numbers its events per deps object, and the
  // live loop keeps the object it was given.
  let deps: RunnerDeps | null = null;
  let liveDeps: LiveDeps | null = null;
  let busy = false;
  // The demo's stop request (the Stop demo pill) and a demo press waiting for the model (demo-autoplay R2, R3).
  let stopRequested = false;
  let queuedDemo = false;

  /** Makes new settings take effect at once: new engines (they read settings once), outputs and the status pill. */
  function apply(next: StationSettings): void {
    settings = next;
    const before = outputs;
    outputs = outputsNow();
    for (const o of before) if (!outputs.includes(o)) o.stop();
    if (deps) {
      deps.engine = createSettingsEngine(next, { rateLimitMs: 0 });
      deps.outputs = outputs;
    }
    if (liveDeps) {
      liveDeps.engine = createSettingsEngine(next);
      liveDeps.outputs = outputs;
    }
    status.setOutput(effective());
  }
  // A connect or a lost band changes the output in use at once.
  band.subscribe(() => apply(settings));

  /**
   * The page's one classifier, shared by the demo, Try a sound and Listen; a failed load can be tried again.
   * `preloadClassifier` starts it at mount, and every path that needs it awaits this same promise (fast-hero R1).
   */
  // The demo's clips are fetched once, as soon as the model is ready, so a press only decodes and classifies.
  // A failed fetch is forgotten, so the press tries again and shows the clip's own message.
  const clipBytes = new Map<string, Promise<ArrayBuffer>>();
  function loadClip(id: string): Promise<ArrayBuffer> {
    let bytes = clipBytes.get(id);
    if (!bytes) {
      bytes = fetchClip(id);
      clipBytes.set(id, bytes);
      bytes.catch(() => clipBytes.delete(id));
    }
    return bytes.then((b) => b.slice(0));
  }

  async function loadClassifier(): Promise<Classifier> {
    if (classifier) return classifier;
    if (!loading) {
      empty?.setLoading(true);
      loading = createClassifier({ backend: 'wasm', onProgress: (fraction) => empty?.setProgress(fraction) }).then(
        (c) => {
          empty?.setLoading(false);
          for (const step of DEMO_STEPS) loadClip(step.clip).catch(() => undefined);
          return (classifier = c);
        },
        (e) => {
          loading = null;
          empty?.setLoading(false);
          status.setProblem();
          throw e;
        },
      );
    }
    const c = await loading;
    status.reset();
    return c;
  }

  /**
   * Shows a run, from a clip or a live window, as a ghost, a row and the pipeline view. A run the settings muted
   * (class off or under its level) fills the pipeline view only and raises no alert; then this returns false.
   */
  function show(result: RunResultOk): boolean {
    if (isMuted(result.decision)) {
      pipeline.show(result);
      return false;
    }
    const bearingConfidence = result.bearingConfidence;
    const demoHadFocus = empty !== null && document.activeElement === empty.button;
    field.show({ event: result.event, bearingConfidence });
    // The overlay hides with the first ghost; a focused demo button hands the focus to the first chip (R4.8).
    if (demoHadFocus) tryCard.querySelector<HTMLElement>('.bb-station-chip')?.focus();
    list.add({ cls: result.event.class, side: sideOf(result.event, bearingConfidence), urgency: result.event.urgency, at: result.at });
    diary.add({ cls: result.event.class, side: sideOf(result.event, bearingConfidence), urgency: result.event.urgency, at: result.at });
    pipeline.show(result);
    return true;
  }

  /** Marks every run control busy (or not): the chips and the demo button. The model's own loading state is the demo button's `setLoading`. */
  function setRunning(text: string | null, clipId?: string): void {
    trySound.setBusy(text, clipId);
    empty?.setBusy(text !== null);
  }

  /** Runs one clip from one side as a chip does; true when it showed a ghost. The caller holds `busy`. */
  async function runClip(clip: ClipInfo, chosen: TrySide): Promise<boolean> {
    setRunning(classifier ? LISTENING : LOADING_MODEL, clip.id);
    let c: Classifier;
    try {
      c = await loadClassifier();
    } catch {
      setRunning(null);
      trySound.setMessage(MODEL_FAILED);
      return false;
    }
    setRunning(LISTENING, clip.id);
    // One deps object for the page, so the runner numbers its events station-1, station-2, ...
    deps ??= { loadClip, classifier: c, engine: createSettingsEngine(settings, { rateLimitMs: 0 }), outputs, ...clocks };
    const result = await runSound(deps, clip.id, chosen);
    setRunning(null);
    if (!result.ok) {
      if (result.code === 'event-invalid') pipeline.failed();
      trySound.setMessage(failureText(result.code));
      return false;
    }
    if (show(result)) {
      dock.collapse('try');
      return true;
    }
    if (result.decision.action === 'drop') {
      const cls = result.event.class;
      trySound.setMessage(mutedText(cls, result.decision.reason === 'disabled-class' ? 'off' : 'too-quiet', settings.sounds[cls].minDb));
    }
    return true;
  }

  async function pick(clip: ClipInfo, chosen: TrySide): Promise<void> {
    if (busy) return;
    busy = true;
    try {
      await runClip(clip, chosen);
    } finally {
      busy = false;
    }
  }

  /**
   * The one-click demo (ghost-first R4): `DEMO_STEPS` one after the other through the same run a chip uses, each
   * at its slot of `planDemo`, stopping at the first failed run. The chips and the button stay busy throughout.
   */
  async function runDemo(): Promise<void> {
    if (busy) return;
    busy = true;
    stopRequested = false;
    demoStop.show();
    const againHadFocus = document.activeElement === playAgain;
    playAgain.hidden = true;
    if (againHadFocus) demoStop.button.focus();
    // The person's side choice from before the demo; each step shows its own side in the picker, and this is put
    // back when the demo ends, also when a step fails (station-polish R7).
    const chosenBefore = trySound.side();
    try {
      // A press right after the page opens waits for the clip list.
      await manifest;
      const start = performance.now();
      let end = start;
      for (const [i, step] of DEMO_STEPS.entries()) {
        if (stopRequested) break;
        const clip = clips.find((c) => c.id === step.clip);
        if (!clip) break;
        const wait = planDemo(i, start, end) - performance.now();
        if (wait > 0) {
          // Busy, but no chip lit: the ghost that just landed is the previous step's, not this clip's.
          setRunning(LISTENING);
          await new Promise((done) => setTimeout(done, wait));
          if (stopRequested) {
            setRunning(null);
            break;
          }
        }
        trySound.setSide(step.side);
        const ok = await runClip(clip, step.side);
        end = performance.now();
        if (!ok) break;
      }
    } finally {
      trySound.setSide(chosenBefore);
      // Each run already ended its busy state (and a failed one left its message); only the demo button resets here.
      empty?.setBusy(false);
      // The Stop demo pill goes with the demo; a focus it held moves to the first chip, never to the page.
      const stopHadFocus = document.activeElement === demoStop.button;
      demoStop.hide();
      playAgain.hidden = false;
      if (stopHadFocus) playAgain.focus();
      busy = false;
      field.refreshOverlay();
    }
  }

  /**
   * A press on Play the demo (demo-autoplay R3): runs the demo when the model is ready. While it loads the press is
   * queued (the button says so) and the demo starts when the shared load promise resolves; a failed load clears the
   * queue and shows the model message. A second press while queued, or while anything runs, does nothing.
   */
  function startDemo(): void {
    if (busy || queuedDemo) return;
    if (classifier) {
      void runDemo();
      return;
    }
    queuedDemo = true;
    empty?.setQueued(true);
    loadClassifier().then(
      () => {
        if (!queuedDemo) return;
        queuedDemo = false;
        empty?.setQueued(false);
        void runDemo();
      },
      () => {
        queuedDemo = false;
        empty?.setQueued(false);
        trySound.setMessage(MODEL_FAILED);
      },
    );
  }

  // Live listening: its own settings engine with the default rate limit, the shared classifier and outputs.
  let live: Live | null = null;
  let starting = false;
  // The Listen state, kept here too so the intro's microphone step can show the same outcome.
  let listenState: ListenState = 'idle';
  const listenWatchers = new Set<(state: ListenState) => void>();

  function setListen(state: ListenState, message: string | null = null): void {
    listenState = state;
    // A new session starts without the one-channel note; it is given again when the microphone is heard as one channel.
    if (state !== 'listening' && state !== 'starting') {
      monoNoted = false;
      syncUnknownNote();
    }
    listen.setState(state, message);
    for (const fn of listenWatchers) fn(state);
  }

  async function startListening(): Promise<void> {
    if (starting) return;
    starting = true;
    setListen('starting', classifier ? null : LOADING_MODEL);
    try {
      let c: Classifier;
      try {
        c = await loadClassifier();
      } catch {
        setListen('problem', MODEL_FAILED);
        return;
      }
      liveDeps ??= { capture: createCapture(), classifier: c, bearing: createBearingWindow(), engine: createSettingsEngine(settings), outputs, ...clocks };
      live ??= createLive(
        liveDeps,
        (u) => {
          if (u.kind === 'event') {
            if (show(u.result)) dock.collapse('live');
          }
          else if (u.kind === 'mono') {
            monoNoted = true;
            syncUnknownNote();
            setListen('listening', MONO_TEXT);
          }
          else if (u.kind === 'failure') setListen('problem', LIVE_FAILURE_TEXT);
          else if (u.state !== 'starting') setListen(u.state, u.message);
        },
      );
      try {
        await live.start();
      } catch {
        setListen('problem', CAPTURE_FAILED);
      }
    } finally {
      starting = false;
    }
  }

  const listen = mountListenCard(listenCard, { onStart: () => void startListening(), onStop: () => void live?.stop() });

  const trySound = mountTrySound(tryCard, { onPick: (clip, chosen) => void pick(clip, chosen) });

  const settingsTrigger = document.getElementById('settings-open');
  const focusListen = () => listenCard.querySelector<HTMLElement>('[data-listen]:not([hidden])')?.focus();
  if (settingsTrigger) {
    let intro: Onboarding | null = null;
    let hint: Hint | null = null;
    let openedFrom: HTMLElement | null = null;
    const panel = mountSettings(settingsTrigger, {
      settings,
      phoneAvailable: vibrates,
      band,
      onChange: apply,
      onShowIntro: () => {
        openedFrom = settingsTrigger;
        intro?.open(settingsTrigger);
      },
    });
    // The first-run intro: its output choice goes through the Settings sheet, its microphone through Start listening.
    intro = mountOnboarding({
      phoneAvailable: vibrates,
      bandSupported: band.state() !== 'unsupported',
      micSupport: micSupport({ hasGetUserMedia: typeof navigator.mediaDevices?.getUserMedia === 'function', isSecureContext: window.isSecureContext }),
      settings: panel.settings,
      setOutput: panel.setOutput,
      listen: {
        state: () => listenState,
        start: () => void startListening(),
        subscribe: (fn) => {
          listenWatchers.add(fn);
          return () => void listenWatchers.delete(fn);
        },
      },
      onClose: () => {
        markOnboarded(browserStorage());
        hint?.remove();
        hint = null;
        fitFirstScreen();
        // Opened from the hint: the pill the user needs next, Start listening (or Stop while listening).
        if (!openedFrom) focusListen();
        openedFrom = null;
      },
    });
    // No intro that opens by itself (ghost-first R2): a first visit gets one dismissible line under the title.
    if (shouldShowIntro(browserStorage())) {
      hint = mountHint(stage, {
        onHowItWorks: () => intro?.open(null),
        onDismiss: () => {
          markOnboarded(browserStorage());
          hint?.remove();
          hint = null;
          focusListen();
          fitFirstScreen();
          field.refreshOverlay();
        },
      });
    }
  }

  let clips: ClipInfo[] = [];
  const manifest = loadManifest().then(
    (list) => {
      clips = [...list];
      trySound.setClips(list);
    },
    () => trySound.setClipsFailed(),
  );

  // Phone: Listen and Try a sound are a dock fixed to the bottom; the page keeps its height (open or folded) free.
  // The first screen (ghost-first R5, R6): the ghost field ends just above the dock on a phone and just above the
  // fold on a desktop, measured from where the stage starts at scroll 0.
  const fitFirstScreen = (): void => {
    const body = document.body.style;
    const bar = Math.ceil(controls.getBoundingClientRect().height);
    body.setProperty('--bb-station-bar', `${bar}px`);
    // The first screen is sized to the folded dock: an opened dock lays over the field instead of squeezing it.
    if (controls.dataset.dock === 'collapsed') body.setProperty('--bb-dock-folded', `${bar}px`);
    const stageTop = Math.round(stage.getBoundingClientRect().top + window.scrollY);
    const fieldTop = Math.round(ghostCard.getBoundingClientRect().top + window.scrollY);
    body.setProperty('--bb-stage-top', `${stageTop}px`);
    body.setProperty('--bb-field-top', `${fieldTop}px`);
  };
  // Measured in the next frame, so setting the properties never feeds back into the same ResizeObserver round.
  let fitFrame = 0;
  const scheduleFit = (): void => {
    if (!fitFrame) fitFrame = requestAnimationFrame(() => {
      fitFrame = 0;
      fitFirstScreen();
    });
  };
  const firstScreen = new ResizeObserver(scheduleFit);
  firstScreen.observe(controls);
  firstScreen.observe(document.querySelector('.bb-station-topbar') ?? root);
  window.addEventListener('resize', scheduleFit);
  fitFirstScreen();
  // Start loading the classifier now, not at the first press (fast-hero R1): the demo, a chip and Start listening all
  // await this same promise. A failure shows its message at the next press, which tries again.
  //
  // Autoplay (demo-autoplay R1): once the model is ready the demo plays by itself on a first visit, unless the
  // person asked for less motion, already touched the page, has a phone paired, or saw it before. A demo queued
  // while loading wins over it. Nothing here reads whether the browser is automated.
  let interacted = false;
  const markInteracted = (): void => {
    interacted = true;
  };
  document.addEventListener('pointerdown', markInteracted, true);
  document.addEventListener('keydown', markInteracted, true);
  const stopWatching = (): void => {
    document.removeEventListener('pointerdown', markInteracted, true);
    document.removeEventListener('keydown', markInteracted, true);
  };
  void loadClassifier().then(
    () => {
      stopWatching();
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!queuedDemo && !busy && shouldAutoplay({ reducedMotion, interacted, paired: savedRoom(sessionStore()) !== null, played: hasAutoplayed(browserStorage()) })) {
        markAutoplayed(browserStorage());
        void runDemo();
      }
    },
    stopWatching,
  );
}
