/**
 * The English sound key: how alike two spellings would sound when read aloud, for any
 * spelling, made-up words included. The CMU sound measure only knows dictionary words, so it
 * cannot say that "buut" sounds like "but".
 *
 * A spelling's key is its Double Metaphone code (from the `double-metaphone` library), which
 * keeps the consonant sounds: "but", "buut" and "bdt" are all "PT". Double Metaphone ignores
 * vowels, so the key also counts vowel sounds: "bdt" has none, so it cannot be read like "but".
 */
import { doubleMetaphone } from "double-metaphone";
import { defineMeasure, editDistance, type Measure } from "@typo-hero/core";

export interface SoundKey {
  /** The Double Metaphone code. */
  code: string;
  /** How many vowel sounds the spelling has: runs of vowels, with "y" after a consonant. */
  vowels: number;
}

/** How far apart two keys are when only their vowel counts differ. */
const VOWEL_GAP = 0.5;

/** Runs of vowels, counting "y" as a vowel after a consonant ("by", but not "yes"). */
function vowelSounds(letters: string) {
  let count = 0;
  let inVowel = false;
  for (let i = 0; i < letters.length; i++) {
    const ch = letters[i]!;
    const vowel: boolean = "aeiou".includes(ch) || (ch === "y" && i > 0 && !inVowel);
    if (vowel && !inVowel) count++;
    inVowel = vowel;
  }
  return count;
}

export const soundKeyMeasure: Measure<SoundKey> = defineMeasure<SoundKey>({
  id: "english-sound-key",
  role: "sound-key",
  about: "How alike two spellings would sound read aloud, made-up words included.",
  encode(text) {
    const letters = text.toLowerCase().replace(/[^a-z]/g, "");
    if (!letters) return null;
    return { code: doubleMetaphone(letters)[0], vowels: vowelSounds(letters) };
  },
  compare(a, b) {
    const longer = Math.max(a.code.length, b.code.length, 1);
    const sounds = editDistance([...a.code], [...b.code]) / longer;
    return Math.min(1, sounds + (a.vowels === b.vowels ? 0 : VOWEL_GAP));
  },
});
