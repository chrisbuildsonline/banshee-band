import { describe, expect, it } from 'vitest';
import { alertText, classifyText, dbText, dropText, failureText, formatClock, formatMs, latencyNumber, latencyText, LIVE_FAILURE_TEXT, mutedText, outputName, sideWord } from '../../src/station/format';

describe('latencyNumber and latencyText (latency R5.1, R5.2)', () => {
  it('says the onset to output time by the formatMs rules', () => {
    expect(latencyText(41.2)).toBe('Onset to output: 41 ms');
    expect(latencyText(3.46)).toBe('Onset to output: 3.5 ms');
    expect(latencyText(0)).toBe('Onset to output: 0.0 ms');
    expect(latencyNumber(41.2)).toBe('41');
    expect(latencyNumber(3.46)).toBe('3.5');
  });

  it.each([null, Number.NaN, -1, Number.POSITIVE_INFINITY])('gives a dash for %s', (ms) => {
    expect(latencyText(ms)).toBe('Onset to output: — ms');
    expect(latencyNumber(ms)).toBe('—');
  });
});

describe('outputName (band-ble-protocol R6.7)', () => {
  it('names every output kind for the pipeline Band tile', () => {
    expect(outputName('simulator')).toBe('Band simulator');
    expect(outputName('phone')).toBe('Phone vibration');
    expect(outputName('band')).toBe('Wristband');
  });
});

describe('classify and live text', () => {
  it('says the classify time per window and why listening stopped', () => {
    expect(classifyText(3.14)).toBe('Classify: 3.1 ms per window');
    expect(classifyText(42.4)).toBe('Classify: 42 ms per window');
    expect(LIVE_FAILURE_TEXT).toBe('The sound could not be classified. Listening stopped.');
  });
});

describe('formatMs (R13.7)', () => {
  it('one decimal below 10, whole from 10, a dash for bad values', () => {
    const cases: [number, string][] = [
      [0, '0.0 ms'],
      [0.04, '0.0 ms'],
      [3.456, '3.5 ms'],
      [9.96, '10 ms'],
      [12.5, '13 ms'],
      [124.4, '124 ms'],
      [1234.5, '1235 ms'],
      [Number.NaN, '—'],
      [-1, '—'],
      [Infinity, '—'],
    ];
    for (const [ms, text] of cases) expect(formatMs(ms), String(ms)).toBe(text);
  });
});

describe('formatClock (R11.7)', () => {
  it('24-hour local HH:MM', () => {
    expect(formatClock(new Date(2026, 10, 17, 9, 5).getTime())).toBe('09:05');
    expect(formatClock(new Date(2026, 10, 17, 13, 36).getTime())).toBe('13:36');
    expect(formatClock(new Date(2026, 10, 17, 0, 0).getTime())).toBe('00:00');
  });
});

describe('alertText and sideWord (R11.3, R11.7)', () => {
  it('alertText literals', () => {
    expect(alertText('knock', 'left', 'high')).toBe('Knock, left side, urgent');
    expect(alertText('voice', 'centre', 'low')).toBe('Voice, centre, low');
    expect(alertText('baby', 'unknown', 'high')).toBe('Baby, side unknown, urgent');
    expect(alertText('doorbell', 'right', 'medium')).toBe('Doorbell, right side, medium');
  });

  it('sideWord literals', () => {
    expect(sideWord('left')).toBe('Left side');
    expect(sideWord('right')).toBe('Right side');
    expect(sideWord('centre')).toBe('Centre');
    expect(sideWord('unknown')).toBe('Side unknown');
  });
});

describe('dropText and failureText (R4.7, R10.5)', () => {
  it('the five drop reasons in plain words', () => {
    expect(dropText('no-pattern')).toBe('This sound has no vibration pattern');
    expect(dropText('too-quiet')).toBe('Too quiet to buzz');
    expect(dropText('lower-priority')).toBe('A stronger alert is still playing');
    expect(dropText('disabled-class')).toBe('This sound is switched off');
    expect(dropText('rate-limited')).toBe('Played a moment ago');
  });

  it('the four failure messages', () => {
    expect(failureText('clip-load-failed')).toBe('The clip could not be loaded.');
    expect(failureText('clip-unreadable')).toBe('The clip could not be read.');
    expect(failureText('classify-failed')).toBe('The sound could not be classified.');
    expect(failureText('event-invalid')).toBe('The sound could not be turned into an alert.');
  });
});

describe('dbText and mutedText (settings R4.6, R8.4)', () => {
  it('writes a level with a real minus sign', () => {
    expect(dbText(-50)).toBe('−50 dB');
    expect(dbText(-10)).toBe('−10 dB');
    expect(dbText(-80)).toBe('−80 dB');
    expect(dbText(0)).toBe('0 dB');
  });

  it('says why a sound raised no alert', () => {
    expect(mutedText('knock', 'off', -50)).toBe('Knock is switched off in Settings, so it raised no alert.');
    expect(mutedText('knock', 'too-quiet', -40)).toBe('Knock was quieter than its Settings level (−40 dB), so it raised no alert.');
    expect(mutedText('baby', 'off', -50)).toBe('Baby is switched off in Settings, so it raised no alert.');
    expect(mutedText('other', 'too-quiet', -10)).toBe('Other was quieter than its Settings level (−10 dB), so it raised no alert.');
  });
});

// station-polish R3 and R5: the empty pipeline and the empty alerts card.
import { EMPTY_ALERT_HINT, EMPTY_ALERT_TEXT, EMPTY_LIST_TEXT, LATENCY_NOTES, latencyFigure, stageTimeText } from '../../src/station/format';

describe('stageTimeText (station-polish R3.3, R3.4)', () => {
  it('is empty before a run and formatMs after it', () => {
    expect(stageTimeText(null)).toBe('');
    expect(stageTimeText(0)).toBe('0.0 ms');
    expect(stageTimeText(3.46)).toBe('3.5 ms');
    expect(stageTimeText(41.2)).toBe('41 ms');
  });

  it('never shows "— ms" for a missing time', () => {
    expect(stageTimeText(null)).not.toContain('—');
  });

  it('keeps the dash of formatMs for a bad number (a run with a broken clock)', () => {
    expect(stageTimeText(Number.NaN)).toBe('—');
  });
});

describe('latencyFigure (station-polish R3.1, R3.2, R3.3)', () => {
  it('before the first run: no number, no unit, no note, only the line in the number place', () => {
    expect(latencyFigure(null, null)).toEqual({ kind: 'empty', number: 'Run a sound to measure it.', unit: '', note: '' });
    expect(latencyFigure(41.2, null).kind).toBe('empty');
  });

  it('after a run with a number: the number, "ms" and the note of its source', () => {
    expect(latencyFigure(41.2, 'clip')).toEqual({ kind: 'measured', number: '41', unit: 'ms', note: LATENCY_NOTES.clip });
    expect(latencyFigure(3.46, 'live')).toEqual({ kind: 'measured', number: '3.5', unit: 'ms', note: LATENCY_NOTES.live });
  });

  it('after a run that buzzed nothing: the dash of latency R6.6 and the nothing-buzzed note', () => {
    expect(latencyFigure(null, 'clip')).toEqual({ kind: 'unmeasured', number: '—', unit: 'ms', note: LATENCY_NOTES.nothing });
    expect(latencyFigure(Number.NaN, 'live').kind).toBe('unmeasured');
    expect(latencyFigure(-1, 'clip').kind).toBe('unmeasured');
  });

  it('keeps the four notes of latency R5.5 word for word', () => {
    expect(LATENCY_NOTES).toEqual({
      none: 'Run a sound to measure it.',
      clip: 'From the press to the buzz: fetch, classify, side, pattern and output. The one-time model load and the screen paint are not counted.',
      live: 'From the end of a 0.975 s microphone window to the buzz. Microphone buffering, and the time the sound sat in the window, are not counted.',
      nothing: 'Nothing buzzed this time, so there is no output to time.',
    });
  });
});

describe('empty alerts card words (station-polish R5)', () => {
  it('has one visible hint and the two texts that stay for screen readers', () => {
    expect(EMPTY_ALERT_HINT).toBe('Sounds you play or hear land here, newest first.');
    expect(EMPTY_LIST_TEXT).toBe('No sounds yet. Choose a sound to try.');
    expect(EMPTY_ALERT_TEXT).toBe('No sound yet');
  });
});
