/**
 * The Cantonese sound measure: how alike two texts sound, by their Jyutping readings. A
 * text's form is its readings: a dictionary word's own, or else its characters' commonest
 * readings. Two texts are as far apart as their closest readings, syllable by syllable,
 * with the confusion costs in jyutping.ts: 係 hai6 and 系 hai6 are 0 apart, and 時 si4 and
 * 事 si6 are 0.1 apart.
 */
import { chars, defineMeasure, type Lexicon, type Measure } from "@typo-hero/core";
import { syllableCost } from "./jyutping";

/** How many of each character's readings an unknown text is read with. */
const READINGS_PER_CHAR = 2;
/** The most readings an unknown text is given. */
const MOST_READINGS = 4;

/** How far apart two readings are: the average cost per syllable, a missing one costing 1. */
function distance(a: readonly string[], b: readonly string[]) {
  if (a.length === b.length) {
    let total = 0;
    for (let i = 0; i < a.length; i++) total += syllableCost(a[i]!, b[i]!);
    return a.length ? total / a.length : 0;
  }
  // Different lengths: an edit distance over syllables.
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++)
      next[j] = Math.min(
        row[j]! + 1,
        next[j - 1]! + 1,
        row[j - 1]! + syllableCost(a[i - 1]!, b[j - 1]!),
      );
    row = next;
  }
  return row[b.length]! / Math.max(a.length, b.length);
}

export function createSoundMeasure(lexicon: Lexicon): Measure<string[][]> {
  const byWord = new Map(lexicon.words());
  const readingsOf = (ch: string) => {
    const own = lexicon.readingsOf(ch);
    return own.length ? own : lexicon.readingsOf(lexicon.fold(ch));
  };

  return defineMeasure<string[][]>({
    id: "jyutping",
    role: "sound",
    about: "How alike two texts sound, by their Jyutping readings.",
    encode(text) {
      const own = byWord.get(lexicon.fold(text));
      if (own?.length) return own;
      let found: string[][] = [[]];
      for (const ch of chars(text)) {
        const list = readingsOf(ch).slice(0, READINGS_PER_CHAR);
        if (!list.length) return null;
        found = found.flatMap((r) => list.map((s) => [...r, s])).slice(0, MOST_READINGS);
      }
      return found[0]!.length ? found : null;
    },
    compare(a, b) {
      let best = 1;
      for (const x of a) for (const y of b) best = Math.min(best, distance(x, y));
      return best;
    },
    *near(form, maxDistance) {
      for (const syllables of form)
        for (const match of lexicon.soundsLike(
          syllables.map((s) => [s]),
          { maxDistance },
        ))
          yield match.term;
    },
  });
}
