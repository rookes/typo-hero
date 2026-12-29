/**
 * The Bulgarian game pack: which mistakes to plant in Bulgarian subtitles, and how hard each
 * one is to spot. It builds on the Bulgarian language layer.
 */
import { API_VERSION, defineGamePack, factors, R } from "@typo-hero/core";
import { bulgarianLanguage } from "../language";
import { capitalDifficulty, capitalRules } from "./rules/capitals";
import { commaDifficulty, commaRules } from "./rules/commas";
import { grammarDifficulty, grammarRules } from "./rules/grammar";
import { joiningDifficulty, joiningRules } from "./rules/joining";
import { soundAlikeDifficulty, soundAlikeRules } from "./rules/sound-alike";
import { spellingDifficulty, spellingRules } from "./rules/spelling";
import { styleDifficulty, styleRules } from "./rules/style";
import { droppedDifficulty, repeatedDifficulty, wordRules } from "./rules/words";

export const bulgarian = defineGamePack({
  apiVersion: API_VERSION,
  id: "bulgarian",
  name: "Bulgarian",
  language: bulgarianLanguage,
  // The groups players see and can turn off, each rated from 1 (obvious) to 5 (subtle).
  kinds: [
    { id: "grammar", label: "Grammar slips", difficulty: grammarDifficulty },
    { id: "sound-alike", label: "Sound-alikes", difficulty: soundAlikeDifficulty },
    { id: "joining", label: "Joined and split words", difficulty: joiningDifficulty },
    { id: "commas", label: "Commas", difficulty: commaDifficulty },
    { id: "spelling", label: "Spelling slips", difficulty: spellingDifficulty },
    { id: "dropped", label: "Dropped words", difficulty: droppedDifficulty },
    { id: "added", label: "Repeated words", difficulty: repeatedDifficulty },
    { id: "capitals", label: "Capital letters", difficulty: capitalDifficulty },
    // Only with a standard on: without one, every form of a word is right.
    { id: "style", label: "House style", difficulty: styleDifficulty },
  ],
  needs: ["sound", "sight"],
  // How much of each kind there is among typos aimed at each level, easiest first. Every level
  // holds all of them: slips of the finger lead at first, and later the mistakes that hide in
  // a line that reads well, which are the article, the comma and words that sound the same.
  levelMix: [
    {
      grammar: 10,
      "sound-alike": 24,
      joining: 14,
      commas: 7,
      spelling: 23,
      dropped: 8,
      added: 6,
      capitals: 5,
      style: 3,
    },
    {
      grammar: 13,
      "sound-alike": 24,
      joining: 14,
      commas: 9,
      spelling: 19,
      dropped: 8,
      added: 5,
      capitals: 5,
      style: 3,
    },
    {
      grammar: 16,
      "sound-alike": 23,
      joining: 13,
      commas: 11,
      spelling: 16,
      dropped: 8,
      added: 5,
      capitals: 5,
      style: 3,
    },
    {
      grammar: 19,
      "sound-alike": 22,
      joining: 12,
      commas: 13,
      spelling: 14,
      dropped: 8,
      added: 4,
      capitals: 4,
      style: 4,
    },
    {
      grammar: 21,
      "sound-alike": 21,
      joining: 11,
      commas: 16,
      spelling: 12,
      dropped: 8,
      added: 4,
      capitals: 3,
      style: 4,
    },
  ],
  // When two rules make the same change, the earlier one wins.
  rules: [
    ...styleRules,
    ...grammarRules,
    ...joiningRules,
    ...soundAlikeRules,
    ...commaRules,
    ...wordRules,
    ...capitalRules,
    ...spellingRules,
  ],
  // As in English, a typo in a line's first word is much easier to spot, and one in its last
  // word a little easier.
  adjust: [R.use(factors.lineStart, { first: -1 }), R.use(factors.lineEnd, { last: -0.3 })],
  // Reading adds to every typo's difficulty, in words a second: nothing at 2.2, all at 4.2.
  // Bulgarian words are a little longer than English ones.
  reading: { unit: "words", easy: 2.2, hard: 4.2 },
});
