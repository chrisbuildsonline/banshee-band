import { describe, expect, it } from 'vitest';
import { showUnknownNote } from '../../src/station/side-note';

// station-polish R7: the side-unknown note shows only while a ghost has an unknown side, or after the one-channel note.
describe('showUnknownNote', () => {
  it('hides the note on an empty field', () => {
    expect(showUnknownNote([], false)).toBe(false);
  });

  it('hides it while every ghost has a known side', () => {
    expect(showUnknownNote(['left', 'centre', 'right'], false)).toBe(false);
  });

  it('shows it while any ghost has an unknown side', () => {
    expect(showUnknownNote(['unknown'], false)).toBe(true);
    expect(showUnknownNote(['left', 'unknown', 'right'], false)).toBe(true);
  });

  it('shows it after the one-channel microphone note, with or without ghosts', () => {
    expect(showUnknownNote([], true)).toBe(true);
    expect(showUnknownNote(['left'], true)).toBe(true);
  });
});
