/**
 * The Bulgarian language pack, in three layers:
 *
 * - `@typo-hero/pack-bulgarian/language`: the dictionary and other facts of Bulgarian;
 * - `@typo-hero/pack-bulgarian/standards`: which forms count as correct;
 * - this entry: the game pack, which chooses the typos.
 *
 * Each layer can be used, or replaced, on its own.
 */
export { bulgarian } from "./game";
export { bulgarianLanguage } from "./language";
export { bulgarianStandards, bulgarianStandards as standards, netflixBulgarian } from "./standards";
export { bulgarian as default } from "./game";
