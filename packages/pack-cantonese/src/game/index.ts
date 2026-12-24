/**
 * The Cantonese game pack: which mistakes to plant in Cantonese subtitles, and how hard each
 * one is to spot. It builds on the Cantonese language layer, and works on written Cantonese
 * and standard written Chinese, in Traditional or Simplified characters.
 *
 * The ratings were first set by previewing typos on the CantoCaptions Doraemon subtitles
 * (`npm run typos`), and are tuned further in the play lab.
 */
import { API_VERSION, defineGamePack, factors, R } from "@typo-hero/core";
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
  // How much of each kind there is among typos aimed at each level, easiest first. Slips made by
  // ear are plain, so they fade as the levels rise; dropped words and house style are tricky, if
  // common, so Mango leaves them out and each level after has more. Tune it in the ratings tool.
  levelMix: [
    {
      "same-sound": 45,
      misheard: 42,
      lookalike: 4,
      dropped: 0,
      added: 7,
      "house-style": 0,
      english: 2,
    },
    {
      "same-sound": 35,
      misheard: 32,
      lookalike: 12,
      dropped: 2,
      added: 14,
      "house-style": 3,
      english: 2,
    },
    {
      "same-sound": 22,
      misheard: 20,
      lookalike: 22,
      dropped: 10,
      added: 10,
      "house-style": 14,
      english: 2,
    },
    {
      "same-sound": 12,
      misheard: 14,
      lookalike: 28,
      dropped: 16,
      added: 5,
      "house-style": 23,
      english: 2,
    },
    {
      "same-sound": 6,
      misheard: 12,
      lookalike: 28,
      dropped: 20,
      added: 2,
      "house-style": 30,
      english: 2,
    },
  ],
  // When two rules make the same change, the earlier one wins.
  rules: [...styleRules, ...soundRules, ...sightRules, ...wordRules, ...englishRules],
  // About four times denser than English: a Chinese line has about a quarter of the letters
  // of an English one that says the same.
  density: { lettersPerTypo: 25, lettersPerExtraTypo: 3, fewestLetters: 2, fewestToTopUp: 3 },
  // Tuned for learners, not native speakers: every typo rates a little easier. One in a line's
  // first character is much easier to spot, and one in the second, third or last a little.
  adjust: [
    -0.2,
    R.use(factors.lineStart, { first: -1, near: -0.3, nearby: 2 }),
    R.use(factors.lineEnd, { last: -0.3 }),
  ],
  // Reading adds to every typo's difficulty, in characters a second: nothing at 3.5, all 3.5
  // at 6.5. The Doraemon subtitles run at about 4.2 (a load of 0.8), and few faster than 5.8.
  // Expert speeds the story up by 1.1 times at most.
  reading: { easy: 3.5, hard: 6.5, maxRate: 1.1, weights: { Han: 1, other: 0.5 } },
  // Rarity goes by count here (see the language), where a word used about 40 times in the
  // 920,000 characters counted is this rare.
  material: { rareFrom: 0.64 },
});
