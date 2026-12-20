/**
 * The Cantonese language pack, in three layers:
 *
 * - `@typo-hero/pack-cantonese/language`: the dictionary and other facts of Cantonese;
 * - `@typo-hero/pack-cantonese/standards`: the CantoCaptions house style;
 * - this entry: the game pack, which chooses the typos.
 *
 * Like every pack, this entry exports the game pack as its default and its standards as
 * `standards`.
 */
export { cantonese } from "./game";
export { cantoneseLanguage } from "./language";
export { cantoCaptions, cantoneseStandards, cantoneseStandards as standards } from "./standards";
export { cantonese as default } from "./game";
