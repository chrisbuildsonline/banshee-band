/**
 * Whether the "Side unknown means ..." note is shown (station-polish R6): while a ghost on the field has the side
 * `unknown`, or after the one-channel microphone note was given. Pure.
 */
export function showUnknownNote(sides: readonly string[], monoNoted: boolean): boolean {
  return monoNoted || sides.includes('unknown');
}
