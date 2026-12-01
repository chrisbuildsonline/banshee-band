import { describe, expect, it } from 'vitest';
import { cardStatusText, phoneIntroText, phoneLineText } from '../../src/station/phone-card';

describe('Phone band card words (phone-band R7.3, R7.6)', () => {
  it('says each state in words', () => {
    expect(cardStatusText({ kind: 'checking' })).toBe('Looking for the phone relay…');
    expect(cardStatusText({ kind: 'no-relay' })).toBe('This server has no phone relay (a static host cannot have one). Run the app with bun run dev:phone or the Docker image to use a phone as the band.');
    expect(cardStatusText({ kind: 'unpaired', localOnly: true })).toBe('This server listens on this computer only, so a phone cannot reach it. Run bun run dev:phone, or use the Docker image.');
    expect(cardStatusText({ kind: 'unpaired', localOnly: false })).toBe('Pair a phone to show its code.');
    expect(cardStatusText({ kind: 'paired', bands: 0, localOnly: false, hasUrl: true })).toBe('Waiting for a phone');
    expect(cardStatusText({ kind: 'paired', bands: 0, localOnly: false, hasUrl: false })).toBe('No network address found. Connect this computer to the same Wi-Fi as the phone.');
    expect(cardStatusText({ kind: 'paired', bands: 1, localOnly: true, hasUrl: true })).toBe('1 phone band connected');
    expect(cardStatusText({ kind: 'paired', bands: 3, localOnly: false, hasUrl: true })).toBe('3 phone bands connected');
    expect(cardStatusText({ kind: 'lost' })).toBe('Lost the phone relay. Reconnecting…');
    expect(cardStatusText({ kind: 'full' })).toBe('This room already has 8 devices. Press New room.');
    expect(cardStatusText({ kind: 'too-many' })).toMatch(/already has the most phone rooms the server allows/);
  });

  it('says what the phone told the station', () => {
    expect(phoneLineText(null)).toBe('');
    expect(phoneLineText({ vibrate: true, armed: true })).toBe('Ready to vibrate');
    expect(phoneLineText({ vibrate: true, armed: false })).toBe('Waiting for the tap on the phone');
    expect(phoneLineText({ vibrate: false, armed: true })).toBe('Screen only: this phone cannot vibrate');
  });
});

describe('Phone band card intro (hosted or at home)', () => {
  it('drops "same Wi-Fi" when the station is public', () => {
    expect(phoneIntroText(true)).not.toMatch(/Wi-Fi/);
    expect(phoneIntroText(true)).toMatch(/any network/);
    expect(phoneIntroText(false)).toMatch(/same Wi-Fi/);
  });
});
