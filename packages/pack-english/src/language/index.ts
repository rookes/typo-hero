/**
 * The English language layer: the facts that any English game pack can build on. It has a
 * dictionary with variant spellings, a sound measure (from the CMU Pronouncing Dictionary),
 * a sight measure (how alike spellings look) and a sound key (how alike any spellings would
 * sound), and uses the core's built-in word splitter and its spelling and rarity measures.
 */
import { API_VERSION, defineLanguage } from "@typo-hero/core";
import { loadEnglishLexicon } from "./lexicon";
import { sightMeasure } from "./sight";
import { createSoundMeasure, type SoundData } from "./sound";
import { soundKeyMeasure } from "./sound-key";

export { NEIGHBOURS } from "./keyboard";
export { SIGHT_COSTS, sightMeasure } from "./sight";
export { createSoundMeasure, PHONEME_LETTERS, type SoundData } from "./sound";
export { soundKeyMeasure, type SoundKey } from "./sound-key";

export const englishLanguage = defineLanguage({
  apiVersion: API_VERSION,
  id: "english",
  name: "English",
  code: "en",
  loadLexicon: loadEnglishLexicon,
  async loadMeasures(lexicon) {
    const { default: data } = await import("../../data/sounds.json");
    return [createSoundMeasure(data as SoundData, lexicon.fold), sightMeasure, soundKeyMeasure];
  },
});
