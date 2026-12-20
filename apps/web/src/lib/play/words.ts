/**
 * A subtitle line split for drawing: each word's characters together, so a theme can move
 * a word as one, and the spaces between them on their own. A word overlapping a typo that
 * was found or missed carries that mark.
 */
import { chars, overlap, type Range, type WordFinder, wordsOf } from "@typo-hero/core";

export type WordMark = "found" | "missed";

/** A run of characters: a word, or the spaces between two words. */
export interface Run {
  from: number;
  to: number;
  word: boolean;
  mark: WordMark | null;
}

/** Ranges of the text to mark. A word touched by a missed typo shows as missed. */
export type Marks = readonly (Range & { kind: WordMark })[];

/**
 * A line split into runs. `words` finds the words, as the language does (see
 * `LoadedLanguage.words`); by default, the runs between spaces.
 */
export function runsOf(text: string, marks: Marks = [], words: WordFinder = wordsOf): Run[] {
  const length = chars(text).length;
  const runs: Run[] = [];
  let at = 0;
  for (const word of words(text)) {
    if (word.from > at) runs.push({ from: at, to: word.from, word: false, mark: null });
    const touched = marks.filter((m) => overlap(word, m));
    const mark = touched.some((m) => m.kind === "missed")
      ? "missed"
      : touched.length
        ? "found"
        : null;
    runs.push({ ...word, word: true, mark });
    at = word.to;
  }
  if (at < length) runs.push({ from: at, to: length, word: false, mark: null });
  return runs;
}
