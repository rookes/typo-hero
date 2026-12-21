/**
 * The Cantonese game pack: which mistakes to plant in Cantonese subtitles, and how hard each
 * one is to spot. It builds on the Cantonese language layer, and works on written Cantonese
 * and standard written Chinese, in Traditional or Simplified characters.
 *
 * The ratings were first set by previewing typos on the CantoCaptions Doraemon subtitles
 * (`npm run typos`), and are tuned further in the play lab.
 */
import { API_VERSION, defineGamePack } from "@typo-hero/core";
import { cantoneseLanguage } from "../language";
import { englishDifficulty, englishRules } from "./rules/english";
import { lookalikeDifficulty, sightRules } from "./rules/sight";
import { misheardDifficulty, sameSoundDifficulty, soundRules } from "./rules/sound";
import { styleDifficulty, styleRules } from "./rules/style";
import { addedDifficulty, droppedDifficulty, wordRules } from "./rules/words";

export const cantonese = defineGamePack({
  apiVersion: API_VERSION,
  id: "cantonese",
  name: "Cantonese",
  language: cantoneseLanguage,
  // The groups players see and can turn off, each rated from 1 (obvious) to 5 (subtle).
  kinds: [
    { id: "same-sound", label: "Same-sound characters", difficulty: sameSoundDifficulty },
    { id: "misheard", label: "Misheard words", difficulty: misheardDifficulty },
    { id: "lookalike", label: "Lookalike characters", difficulty: lookalikeDifficulty },
    { id: "dropped", label: "Dropped words", difficulty: droppedDifficulty },
    { id: "added", label: "Added words", difficulty: addedDifficulty },
    { id: "house-style", label: "House style", difficulty: styleDifficulty },
    { id: "english", label: "English slips", difficulty: englishDifficulty },
  ],
  needs: ["sound", "sight"],
  // How much of each kind a level holds, easiest first. House style is tricky, if common,
  // so Mango leaves it out and each level after has more. Started from what each level's
  // ratings gave; tune it in the ratings tool.
  levelMix: [
    {
      "same-sound": 40,
      misheard: 30,
      lookalike: 8,
      dropped: 5,
      added: 15,
      "house-style": 0,
      english: 2,
    },
    {
      "same-sound": 32,
      misheard: 25,
      lookalike: 14,
      dropped: 9,
      added: 13,
      "house-style": 5,
      english: 2,
    },
    {
      "same-sound": 23,
      misheard: 19,
      lookalike: 19,
      dropped: 12,
      added: 10,
      "house-style": 15,
      english: 2,
    },
    {
      "same-sound": 18,
      misheard: 15,
      lookalike: 21,
      dropped: 17,
      added: 5,
      "house-style": 22,
      english: 2,
    },
    {
      "same-sound": 13,
      misheard: 15,
      lookalike: 21,
      dropped: 17,
      added: 3,
      "house-style": 29,
      english: 2,
    },
  ],
  // When two rules make the same change, the earlier one wins.
  rules: [...styleRules, ...soundRules, ...sightRules, ...wordRules, ...englishRules],
  // About four times denser than English: a Chinese line has about a quarter of the letters
  // of an English one that says the same.
  density: { lettersPerTypo: 25, lettersPerExtraTypo: 3, fewestLetters: 2, fewestToTopUp: 3 },
  // Tuned for learners, not native speakers: every typo rates 0.7 easier, so each level's
  // typos are plainer. Plum speeds the story up by 1.1 times at most.
  adjust: [-0.7],
  // Reading adds to every typo's difficulty, in characters a second: nothing at 3.5, all 3.5
  // at 6.5. The Doraemon subtitles run at about 4.2 (a load of 0.8), and few faster than 5.8.
  // The typos themselves, after `adjust`, span about 1 to 3.5.
  reading: { easy: 3.5, hard: 6.5, typos: [1, 3.5], maxRate: 1.1, weights: { Han: 1, other: 0.5 } },
});
