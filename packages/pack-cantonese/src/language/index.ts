/**
 * The Cantonese language layer: the facts that any Cantonese game pack can build on. It
 * reads subtitles in written Cantonese and in standard written Chinese, in Traditional or
 * Simplified characters, with English words mixed in. It has a dictionary (words.hk and
 * rime-cantonese), a sound measure (Jyutping), a sight measure (lookalike characters) and
 * Simplified as a second script, and a dictionary for players to look words up in. It uses the
 * core's spelling measure, and its rarity measure by count, since how often each word is used was
 * really counted.
 */
import { API_VERSION, defineLanguage, longestMatch, rarityMeasure } from "@typo-hero/core";
import { LONGEST_WORD, loadCantoneseLexicon } from "./lexicon";
import { fetchOpenCC, loadCantoneseScripts, readForms } from "./scripts";
import { createSightMeasure, type SightData } from "./sight";
import { createSoundMeasure } from "./sound";

export { splitSyllable, syllableCost, toneIndex, type Syllable } from "./jyutping";
export {
  type CollocationData,
  createCantoneseLexicon,
  LONGEST_WORD,
  type LexiconData,
  readCollocations,
} from "./lexicon";
export { chooseForms, type FormData, readForms, simplifiedShare, type ScriptData } from "./scripts";
export { createSightMeasure, SIGHT, type SightData } from "./sight";
export { createSoundMeasure } from "./sound";

export const cantoneseLanguage = defineLanguage({
  apiVersion: API_VERSION,
  id: "cantonese",
  name: "Cantonese",
  code: "yue",
  script: "hant",
  // Chinese is written without spaces: words are the longest dictionary words at each place.
  wordBreaks: "segmenter",
  segment: (text, lexicon) => longestMatch(lexicon, LONGEST_WORD)(text),
  // Subtitles use spaces as commas.
  clauseBreaks: /[\p{P}\p{S}\s]/u,
  loadLexicon() {
    // The Simplified converter is only needed with the dictionary, but can load alongside it.
    void fetchOpenCC();
    return loadCantoneseLexicon();
  },
  loadScripts: loadCantoneseScripts,
  async loadGlossary(lexicon) {
    const { cantoneseGlossary } = await import("./glossary");
    return cantoneseGlossary(lexicon);
  },
  async loadMeasures(lexicon) {
    const [{ default: sight }, { default: forms }] = await Promise.all([
      import("../../data/sight.json"),
      import("../../data/forms.json"),
    ]);
    return [
      createSoundMeasure(lexicon),
      createSightMeasure(sight as SightData, lexicon, readForms(forms)),
      rarityMeasure(lexicon, longestMatch(lexicon, LONGEST_WORD), { by: "count" }),
    ];
  },
});
