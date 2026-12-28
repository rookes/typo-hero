/**
 * A subtitle line split for drawing: each word's characters together, so a theme can move
 * a word as one, and the spaces between them on their own. A word overlapping a typo that
 * was found or missed carries that mark, and a found word its typo's fruit.
 */
import { chars, type Level, overlap, type Range, type WordFinder, wordsOf } from "@typo-hero/core";

export type WordMark = "found" | "missed";

/** A run of characters: a word, or the spaces between two words. */
export interface Run {
  from: number;
  to: number;
  word: boolean;
  mark: WordMark | null;
  /** The fruit of the typo found there, if it is known. */
  level: Level | null;
}

/** Ranges of the text to mark. A word touched by a missed typo shows as missed. */
export type Marks = readonly (Range & { kind: WordMark; level?: Level })[];

/**
 * A line split into runs. `words` finds the words, as the language does (see
 * `LoadedLanguage.words`); by default, the runs between spaces.
 */
export function runsOf(text: string, marks: Marks = [], words: WordFinder = wordsOf): Run[] {
  const length = chars(text).length;
  const runs: Run[] = [];
  let at = 0;
  for (const word of words(text)) {
    if (word.from > at)
      runs.push({ from: at, to: word.from, word: false, mark: null, level: null });
    const touched = marks.filter((m) => overlap(word, m));
    const mark = touched.some((m) => m.kind === "missed")
      ? "missed"
      : touched.length
        ? "found"
        : null;
    const level = (mark === "found" && touched[0]?.level) || null;
    runs.push({ ...word, word: true, mark, level });
    at = word.to;
  }
  if (at < length) runs.push({ from: at, to: length, word: false, mark: null, level: null });
  return runs;
}

/** Punctuation that never starts a row, and that never ends one. A plain quote may be either. */
const CLOSES = /^[\p{Pe}\p{Pf}\p{Po}\u2014\u2026\uff5e]$/u;
const OPENS = /^[\p{Ps}\p{Pi}\u00bf\u00a1"']$/u;
const NEVER_CLOSES = /^[\u00bf\u00a1]$/;

/**
 * Parts of a line, grouped so that no row starts with a comma or ends with an opening bracket.
 * Browsers see to that in plain text, but allow a new row on either side of a word drawn as a
 * box. `ends` gives a part's first and last characters.
 */
export function tied<T>(parts: readonly T[], ends: (part: T) => [string?, string?]): T[][] {
  const groups: T[][] = [];
  let last: string | undefined;
  for (const part of parts) {
    const [from = "", to = ""] = ends(part);
    const group = groups.at(-1);
    const stays =
      (last !== undefined && OPENS.test(last)) || (CLOSES.test(from) && !NEVER_CLOSES.test(from));
    if (group && stays) group.push(part);
    else groups.push([part]);
    last = to;
  }
  return groups;
}
