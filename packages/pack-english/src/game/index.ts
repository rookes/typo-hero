/**
 * The English game pack: which mistakes to plant in English subtitles, and how hard each
 * one is to spot. It builds on the English language layer.
 *
 * This is the reference pack: docs/write-a-language-pack.md walks through it. A game pack
 * is one object made with `defineGamePack`, which checks it and explains any mistake.
 */
import { API_VERSION, defineGamePack, factors, R } from "@typo-hero/core";
import { englishLanguage } from "../language";
import { englishFactors } from "./factors";
import { capitalDifficulty, capitalRules } from "./rules/capitals";
import { soundAlikeDifficulty, soundAlikeRules } from "./rules/sound-alike";
import { spellingDifficulty, spellingRules } from "./rules/spelling";
import { droppedDifficulty, repeatedDifficulty, wordRules } from "./rules/words";

export { englishFactors, soundsAlike, soundsTheSame } from "./factors";

export const english = defineGamePack({
  apiVersion: API_VERSION,
  id: "english",
  name: "English",
  language: englishLanguage,
  // The groups players see and can turn off. Every rule belongs to one, and each kind rates
  // its own typos, from 1 (obvious) to 5 (subtle): a starting number, then factors.
  kinds: [
    { id: "spelling", label: "Spelling slips", difficulty: spellingDifficulty },
    { id: "sound-alike", label: "Sound-alikes", difficulty: soundAlikeDifficulty },
    { id: "dropped", label: "Dropped words", difficulty: droppedDifficulty },
    { id: "added", label: "Repeated words", difficulty: repeatedDifficulty },
    { id: "capitals", label: "Missing capitals", difficulty: capitalDifficulty },
  ],
  // What each level holds, for the setup screen.
  levelNotes: [
    "Clear slips, like swapped or doubled letters.",
    "Slips in short, common words.",
    "Slips that still look like words.",
    "Sound-alikes and missing words.",
    "Typos that read almost right.",
  ],
  // The measures the rules and ratings use.
  needs: ["sound", "sight", "sound-key"],
  // When two rules make the same change, the earlier one wins.
  rules: [...soundAlikeRules, ...wordRules, ...capitalRules, ...spellingRules],
  // Difficulty parts shared by every kind: a typo is harder to find in a long line, or in
  // one that flashes by faster than usual.
  adjust: [
    R.use(factors.longLine, { amount: 0.5, fromLetters: 45 }),
    R.use(factors.fastLine, { maxAmount: 1, fullAtSpeed: 1.5 }),
  ],
  // The pack's own factors, offered by tools beside the core's.
  factors: englishFactors,
  // From Persimmon up, slow speech plays faster, so a level is never read more slowly than
  // this many letters a second. Comfortable English subtitles run at about 15.
  pace: { minSpeed: [0, 12.5, 13.5, 15, 16], maxRate: 1.25 },
});
