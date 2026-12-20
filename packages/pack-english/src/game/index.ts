/**
 * The English game pack: which mistakes to plant in English subtitles, and how hard each
 * one is to spot. It builds on the English language layer.
 *
 * This is the reference pack: docs/write-a-language-pack.md walks through it. A game pack
 * is one object made with `defineGamePack`, which checks it and explains any mistake.
 */
import { API_VERSION, defineGamePack } from "@typo-hero/core";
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
  // The pack's own factors, offered by tools beside the core's.
  factors: englishFactors,
  // Reading adds to every typo's difficulty, in words a second: nothing at 2.5, all 3.5 at
  // 4.5. The sample stories run at about 3.1 (a load of 1); 4.5 is hurried speech.
  reading: { unit: "words", easy: 2.5, hard: 4.5 },
});
