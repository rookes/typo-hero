/**
 * The English language layer: the facts that any English game pack can build on. It has a
 * dictionary with variant spellings, and uses the core's built-in word splitter and measures
 * (edit distance and rarity).
 */
import { API_VERSION, defineLanguage } from "@typo-hero/core";
import { loadEnglishLexicon } from "./lexicon";

export { CONTRACTIONS } from "./lexicon";
export { NEIGHBOURS } from "./keyboard";

export const englishLanguage = defineLanguage({
  apiVersion: API_VERSION,
  id: "english",
  name: "English",
  code: "en",
  loadLexicon: loadEnglishLexicon,
});
