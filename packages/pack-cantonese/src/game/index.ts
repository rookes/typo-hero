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
  levelNotes: [
    "Clear slips, like a wrong character or a slip in an English word.",
    "Same-sound characters and words left out.",
    "Characters that still make words.",
    "Mishearings and lookalikes.",
    "Typos that read almost right.",
  ],
  needs: ["sound", "sight"],
  // When two rules make the same change, the earlier one wins.
  rules: [...styleRules, ...soundRules, ...sightRules, ...wordRules, ...englishRules],
  // A typo is harder to find in a long line, or in one that flashes by. Chinese lines are
  // short: half of the Doraemon lines have 7 characters or fewer, and few have 13.
  adjust: [
    R.use(factors.longLine, { amount: 0.5, fromLetters: 12 }),
    R.use(factors.fastLine, { maxAmount: 1, fullAtSpeed: 1.5 }),
  ],
  // About four times denser than English: a Chinese line has about a quarter of the letters
  // of an English one that says the same.
  density: { lettersPerTypo: 25, lettersPerExtraTypo: 3, fewestLetters: 2, fewestToTopUp: 3 },
  // Characters a second. The Doraemon subtitles run at about 4.2.
  pace: { minSpeed: [0, 4, 4.3, 4.8, 5.1], maxRate: 1.25 },
});
