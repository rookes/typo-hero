/**
 * The English sound measure: how alike two words sound, by their pronunciations in the CMU
 * Pronouncing Dictionary. A word's form is its pronunciations, each written with one letter
 * per phoneme; two words are as far apart as their closest pronunciations, by edit distance
 * over phonemes. "their" and "there" are 0 apart; "then" and "than" are 1/3.
 *
 * The data (data/sounds.json) groups the dictionary's words by pronunciation, so finding
 * homophones is one lookup. Near matches use the core's one-edit index, built on first use.
 */
import { defineMeasure, editDistance, oneEditIndex, type Measure } from "@typo-hero/core";

/** The letters that stand for phonemes, in order: the first phoneme is "a". */
export const PHONEME_LETTERS = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** The sound data, as scripts/build-data.ts writes it. */
export interface SoundData {
  /** The phonemes (ARPAbet, without stress), in the order of PHONEME_LETTERS. */
  phonemes: string[];
  /** Each pronunciation, with the words that have it, separated by spaces. */
  sounds: Record<string, string>;
}

/**
 * Build the sound measure from its data. `fold` writes character variants one way, as the
 * dictionary does (curly apostrophes as straight ones).
 */
export function createSoundMeasure(
  data: SoundData,
  fold: (text: string) => string = (text) => text,
): Measure<string[]> {
  const byWord = new Map<string, string[]>();
  for (const [code, words] of Object.entries(data.sounds))
    for (const word of words.split(" ")) {
      const key = word.toLowerCase();
      const list = byWord.get(key);
      if (list) list.push(code);
      else byWord.set(key, [code]);
    }
  const lookup = (word: string) => byWord.get(fold(word).toLowerCase()) ?? null;
  const nearby = oneEditIndex(function* () {
    for (const [code, words] of Object.entries(data.sounds))
      for (const word of words.split(" ")) yield [word, [...code]] as const;
  });

  return defineMeasure<string[]>({
    id: "cmu-phonemes",
    role: "sound",
    about: "How alike two words sound, by their pronunciations in the CMU dictionary.",
    encode(text) {
      const words = text.trim().split(/\s+/);
      if (words.length === 1) return lookup(words[0]!);
      // A phrase: the first pronunciation of each word, run together.
      const codes = words.map((word) => lookup(word)?.[0]);
      return codes.every((code) => code != null) ? [codes.join("")] : null;
    },
    compare(a, b) {
      let best = 1;
      for (const x of a)
        for (const y of b) {
          const distance = editDistance([...x], [...y]) / Math.max(x.length, y.length, 1);
          if (distance < best) best = distance;
        }
      return best;
    },
    *near(form, maxDistance) {
      for (const code of form) {
        // The most phoneme changes a match may have: d changes over a length of at most
        // code.length + d must stay within maxDistance.
        const changes =
          maxDistance >= 1 ? Infinity : (maxDistance * code.length) / (1 - maxDistance);
        if (changes < 1) yield* (data.sounds[code] ?? "").split(" ").filter(Boolean);
        else if (changes < 2) yield* nearby([...code], maxDistance);
        else for (const words of Object.values(data.sounds)) yield* words.split(" ");
      }
    },
  });
}
