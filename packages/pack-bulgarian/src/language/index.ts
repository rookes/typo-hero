/**
 * The Bulgarian language layer: the facts that any Bulgarian game pack can build on. It has a
 * dictionary with real misspellings and variant forms, a sound measure that reads any spelling
 * by the language's rules, a sight measure for the Cyrillic alphabet, both usual keyboards,
 * and a dictionary for players to look words up in. It uses the core's spelling measure, and
 * its rarity measure by count, since how often each word is used was really counted.
 */
import { API_VERSION, defineLanguage, rarityMeasure } from "@typo-hero/core";
import { loadBulgarianFacts } from "./lexicon";
import { segmentBulgarian } from "./segment";
import { sightMeasure } from "./sight";
import { createSoundMeasure } from "./sound";

export { BDS_NEIGHBOURS, PHONETIC_NEIGHBOURS } from "./keyboard";
export { ALPHABET, BLURRED_PAIRS, SPELLED_TWO_WAYS, VOICE_PAIRS, VOWELS } from "./letters";
export {
  type BulgarianFacts,
  createBulgarianFacts,
  type LexiconData,
  loadBulgarianFacts,
} from "./lexicon";
export { segmentBulgarian } from "./segment";
export { sightMeasure } from "./sight";
export { createSoundMeasure, SOUND_COSTS, type SoundOptions } from "./sound";

/** A sound look-up only offers words counted this often: enough for a game, and quick. */
const COMMON = 150;

export const bulgarianLanguage = defineLanguage({
  apiVersion: API_VERSION,
  id: "bulgarian",
  name: "Bulgarian",
  code: "bg",
  segment: segmentBulgarian,
  loadLexicon: async () => (await loadBulgarianFacts()).lexicon,
  async loadMeasures(lexicon) {
    const { stressOf } = await loadBulgarianFacts();
    const words = [...lexicon.frequencies()]
      .filter(([, count]) => count >= COMMON)
      .map(([word]) => word);
    return [
      createSoundMeasure({ stressOf, words }),
      sightMeasure,
      rarityMeasure(lexicon, (text) => segmentBulgarian(text, lexicon), { by: "count" }),
    ];
  },
  async loadGlossary(lexicon) {
    const [{ bulgarianGlossary }, { stressOf }] = await Promise.all([
      import("./glossary"),
      loadBulgarianFacts(),
    ]);
    return bulgarianGlossary(lexicon, stressOf);
  },
});
