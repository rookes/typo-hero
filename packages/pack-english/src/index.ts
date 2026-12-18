/**
 * The English language pack, in three layers:
 *
 * - `@typo-hero/pack-english/language`: the dictionary and other facts of English;
 * - `@typo-hero/pack-english/standards`: American and British spelling;
 * - this entry: the game pack, which chooses the typos.
 *
 * Each layer can be used, or replaced, on its own.
 */
export { english } from "./game";
export { englishLanguage } from "./language";
export { americanSpelling, britishSpelling, englishStandards } from "./standards";
export { english as default } from "./game";
