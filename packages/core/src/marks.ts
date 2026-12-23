/**
 * Lines with several typos, for the modes where the player taps words instead of editing:
 * the text to show with some typos still in it, where each typo can be tapped, and what a
 * tap on a character reaches.
 *
 * All ranges count characters of the text they describe, from `from` up to (not including)
 * `to`. Edits always count characters of the original line.
 */
import type { Edit } from "./api/game-pack";
import { applyEdit, type Range } from "./edits";
import { chars, clamp, isSpace } from "./text";

/** A typo planted in a line, and whether it still shows. */
export interface PlacedTypo {
  edit: Edit;
  /** False once the player has found it: the line then shows the original text there. */
  on: boolean;
}

/** True when two ranges share a character. */
export const overlap = (a: Range, b: Range): boolean => a.from < b.to && b.from < a.to;

/** Finds the words of a text. A language's own comes from `LoadedLanguage.words`. */
export type WordFinder = (text: string) => Range[];

/** The words of a text: runs of characters between spaces. The default `WordFinder`. */
export function wordsOf(text: string): Range[] {
  const c = chars(text);
  const words: Range[] = [];
  for (let i = 0; i < c.length;) {
    if (isSpace(c[i])) {
      i++;
      continue;
    }
    let j = i;
    while (j < c.length && !isSpace(c[j])) j++;
    words.push({ from: i, to: j });
    i = j;
  }
  return words;
}

/**
 * Where a typo can be tapped: its new characters, or for dropped text, the characters
 * either side of the gap. A space at either edge brings in the word beyond it, so a tap on
 * either word next to a missing one counts.
 */
export function tapZone(text: string, start: number, added: number): Range {
  const c = chars(text);
  const last = Math.max(0, c.length - 1);
  let a = clamp(added > 0 ? start : start - 1, 0, last);
  let b = clamp(added > 0 ? start + added - 1 : start, 0, last);
  if (isSpace(c[a]) && a > 0) {
    a--;
    while (a > 0 && !isSpace(c[a - 1])) a--;
  }
  if (isSpace(c[b]) && b < last) {
    b++;
    while (b < last && !isSpace(c[b + 1])) b++;
  }
  return { from: a, to: b + 1 };
}

/**
 * Where text added as a copy of the text beside it ("我我", "the the") can be tapped: the
 * copy and the copies next to it, since either one is the typo. A range that is not a copy,
 * or only spaces, comes back as it was.
 */
export function copyZone(text: string, range: Range): Range {
  const c = chars(text);
  const size = range.to - range.from;
  const added = c.slice(range.from, range.to).join("");
  if (size <= 0 || !added.trim()) return range;
  const copy = (at: number) =>
    at >= 0 && at + size <= c.length && c.slice(at, at + size).join("") === added;
  let { from, to } = range;
  while (copy(from - size)) from -= size;
  while (copy(to)) to += size;
  return { from, to };
}

/**
 * The characters a fix put back, for marking them: the restored text without spaces at its
 * edges, so a restored word is marked alone. Restored nothing (an added word taken out)
 * marks the words either side.
 */
export function restoredZone(text: string, start: number, restored: number): Range {
  const c = chars(text);
  let a = start;
  let b = start + restored - 1;
  while (a < b && isSpace(c[a])) a++;
  while (b > a && isSpace(c[b])) b--;
  return restored > 0 && !isSpace(c[a]) ? { from: a, to: b + 1 } : tapZone(text, start, 0);
}

/**
 * A line with its typos: the text with the typos still `on` applied, and for each typo,
 * where it is in that text. A typo still showing gets its tap zone (see `tapZone` and
 * `copyZone`); a found one, the characters its fix restored.
 */
export function compose(
  original: string,
  typos: readonly PlacedTypo[],
): { text: string; zones: Range[] } {
  const order = typos.map((_, k) => k).sort((x, y) => typos[x]!.edit.start - typos[y]!.edit.start);
  let text = original;
  for (const k of [...order].reverse()) if (typos[k]!.on) text = applyEdit(text, typos[k]!.edit);
  const zones: Range[] = [];
  let shift = 0;
  for (const k of order) {
    const { edit, on } = typos[k]!;
    const added = chars(edit.replacement).length;
    const removed = edit.end - edit.start;
    const at = edit.start + shift;
    if (!on) zones[k] = restoredZone(text, at, removed);
    else {
      const zone = tapZone(text, at, added);
      // Text that was only added may be a copy of what is beside it.
      const copies = removed === 0 ? copyZone(text, { from: at, to: at + added }) : zone;
      zones[k] = { from: Math.min(zone.from, copies.from), to: Math.max(zone.to, copies.to) };
    }
    if (on) shift += added - removed;
  }
  return { text, zones };
}

/**
 * True when every two typos in a line are at least one whole word apart, so each can be
 * told from the others. `words` finds the words; by default, the runs between spaces.
 */
export function apart(
  original: string,
  typos: readonly PlacedTypo[],
  wordsIn: WordFinder = wordsOf,
): boolean {
  const { text, zones } = compose(original, typos);
  const words = wordsIn(text);
  const touched = zones.map((z) => words.flatMap((w, i) => (overlap(w, z) ? [i] : [])));
  for (let i = 0; i < touched.length; i++)
    for (let j = i + 1; j < touched.length; j++)
      if (touched[i]!.some((a) => touched[j]!.some((b) => Math.abs(a - b) < 2))) return false;
  return true;
}

/**
 * What a tap on a character reaches: the word it is in, or for a space (or a mark between
 * words) both words beside it. Null for a text with no words. `words` finds the words; by
 * default, the runs between spaces.
 */
export function tapAt(
  text: string,
  index: number,
  wordsIn: WordFinder = wordsOf,
): (Range & { gap: boolean }) | null {
  const words = wordsIn(text);
  const inWord = words.find((w) => index >= w.from && index < w.to);
  if (inWord) return { ...inWord, gap: false };
  const before = words.filter((w) => w.to <= index).at(-1);
  const after = words.find((w) => w.from > index);
  if (!before && !after) return null;
  return { from: (before ?? after)!.from, to: (after ?? before)!.to, gap: true };
}
