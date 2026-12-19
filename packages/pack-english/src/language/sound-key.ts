/**
 * The English sound key: how alike two spellings would sound when read aloud, for any
 * spelling, made-up words included. The CMU sound measure only knows dictionary words, so it
 * cannot say that "buut" sounds like "but".
 *
 * A spelling's key is its Double Metaphone codes (from the `double-metaphone` library), which
 * keep the consonant sounds: "but", "buut" and "bdt" are all "PT". Each spelling has a main
 * code and another way to read it, and two keys are as close as their closest pair of codes.
 * Double Metaphone ignores vowels, so the key also counts vowel sounds: "bdt" has none, so it
 * cannot be read like "but".
 */
import { doubleMetaphone } from "double-metaphone";
import { defineMeasure, editDistance, type Measure } from "@typo-hero/core";

export interface SoundKey {
  /** The Double Metaphone codes: the main one, then another reading if there is one. */
  codes: string[];
  /** How many vowel sounds the spelling has: runs of vowels, with "y" after a consonant. */
  vowels: number;
}

/** How far apart two keys are when only their vowel counts differ. */
const VOWEL_GAP = 0.5;

/**
 * How many vowel sounds a spelling has: runs of vowels, counting "y" after a consonant ("by",
 * but not "yes"). A final "e" after a consonant is silent ("there", "made"), unless it is the
 * only vowel ("the") or ends a sounded "-le" ("table").
 */
function vowelSounds(letters: string) {
  let count = 0;
  let inVowel = false;
  for (let i = 0; i < letters.length; i++) {
    const ch = letters[i]!;
    const vowel: boolean = "aeiou".includes(ch) || (ch === "y" && i > 0 && !inVowel);
    if (vowel && !inVowel) count++;
    inVowel = vowel;
  }
  const n = letters.length;
  const silentE =
    n > 2 &&
    letters[n - 1] === "e" &&
    !"aeiouy".includes(letters[n - 2]!) &&
    !(letters[n - 2] === "l" && !"aeiouy".includes(letters[n - 3]!));
  return silentE && count > 1 ? count - 1 : count;
}

export const soundKeyMeasure: Measure<SoundKey> = defineMeasure<SoundKey>({
  id: "english-sound-key",
  role: "sound-key",
  about: "How alike two spellings would sound read aloud, made-up words included.",
  encode(text) {
    const letters = text.toLowerCase().replace(/[^a-z]/g, "");
    if (!letters) return null;
    const [main, other] = doubleMetaphone(letters);
    return { codes: main === other ? [main] : [main, other], vowels: vowelSounds(letters) };
  },
  compare(a, b) {
    let sounds = 1;
    for (const x of a.codes) {
      for (const y of b.codes) {
        const longer = Math.max(x.length, y.length, 1);
        sounds = Math.min(sounds, editDistance([...x], [...y]) / longer);
      }
    }
    return Math.min(1, sounds + (a.vowels === b.vowels ? 0 : VOWEL_GAP));
  },
});
