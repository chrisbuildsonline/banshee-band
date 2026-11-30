/** The width of a piece of text in px, as drawn (the canvas's `measureText`, or a stand-in in tests). */
export type Measure = (text: string) => number;

/** The separator between the parts of a ghost label: "Knock · Left · Medium". */
const SEP = ' · ';

/** Breaks one word wider than `max` by characters; every piece but the last fits. Returns the pieces in order. */
function breakWord(word: string, max: number, measure: Measure): string[] {
  const pieces: string[] = [];
  let rest = word;
  while (rest.length > 1 && measure(rest) > max) {
    let n = rest.length - 1;
    while (n > 1 && measure(rest.slice(0, n)) > max) n--;
    pieces.push(rest.slice(0, n));
    rest = rest.slice(n);
  }
  pieces.push(rest);
  return pieces;
}

/**
 * Splits a ghost label into lines no wider than `max` px. Pure. Breaks at the " · " separators first (the
 * separator is dropped at a break), then between the words of a part too wide for a line, and inside a word
 * only when that word alone is wider than a line. Parts share a line while they fit; a part that had to be
 * split ends its last line. Never adds an ellipsis and never drops text: a caption that fits is one line.
 */
export function wrapCaption(text: string, max: number, measure: Measure): string[] {
  if (measure(text) <= max) return [text];
  const fits = (s: string) => measure(s) <= max;
  const lines: string[] = [];
  let line = '';
  for (const part of text.split(SEP)) {
    const joined = line ? `${line}${SEP}${part}` : part;
    if (fits(joined)) {
      line = joined;
      continue;
    }
    if (line) lines.push(line);
    line = '';
    if (fits(part)) {
      line = part;
      continue;
    }
    for (const word of part.split(' ').filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (fits(next)) {
        line = next;
        continue;
      }
      if (line) lines.push(line);
      const pieces = breakWord(word, max, measure);
      lines.push(...pieces.slice(0, -1));
      line = pieces[pieces.length - 1];
    }
    // A part that had to be split ends its line, so the next part starts a line of its own.
    if (line) lines.push(line);
    line = '';
  }
  if (line) lines.push(line);
  return lines;
}
