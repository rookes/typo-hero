/**
 * Facts about Bulgarian letters that both the sound measure and typo rules use.
 */

/** The letters of the Bulgarian alphabet, in small letters, with the accented ѝ. */
export const ALPHABET = "абвгдежзийклмнопрстуфхцчшщъьюяѝ";
export const VOWELS = "аъоуеиюяѝ";

/** Consonants that harden in some places, each voiced one with its voiceless partner. */
export const VOICE_PAIRS: readonly (readonly [voiced: string, voiceless: string])[] = [
  ["б", "п"],
  ["в", "ф"],
  ["г", "к"],
  ["д", "т"],
  ["ж", "ш"],
  ["з", "с"],
];

/** Voiceless consonants, with those that have no voiced partner. */
export const VOICELESS = "пфктшсхцчщ";

/** Vowels that sound nearly the same where the stress falls elsewhere. */
export const BLURRED_PAIRS: readonly (readonly [string, string])[] = [
  ["а", "ъ"],
  ["о", "у"],
  ["е", "и"],
];

/** Letters for a sound, and other letters people write for the same sound. */
export const SPELLED_TWO_WAYS: readonly (readonly [right: string, wrong: string])[] = [
  ["щ", "шт"],
  ["шт", "щ"],
  ["ьо", "йо"],
];
