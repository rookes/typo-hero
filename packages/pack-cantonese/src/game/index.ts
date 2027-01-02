/**
 * The Cantonese game pack: which mistakes to plant in Cantonese subtitles, and how hard each
 * one is to spot. It builds on the Cantonese language layer, and works on written Cantonese
 * and standard written Chinese, in Traditional or Simplified characters.
 *
 * The ratings were first set by previewing typos on the CantoCaptions Doraemon subtitles
 * (`npm run typos`), and are tuned further in the lab (apps/lab).
 */
import { API_VERSION, defineGamePack, factors, R } from "@typo-hero/core";
import { cantoneseLanguage } from "../language";
import {
  characterLooksAlike,
  characterSoundsAlike,
  everydayCharacter,
  lineLength,
  particleForm,
  slipDifficulty,
  wholeWord,
} from "./factors";
import { carelessRules, wordLengthRules } from "./rules/careless";
import { englishDifficulty, englishRules } from "./rules/english";
import { scriptRules } from "./rules/script";
import { lookalike, plainLookalike } from "./rules/sight";
import { borrowed, mixup, soundRules } from "./rules/sound";
import { styleRules } from "./rules/style";
import { wordRules } from "./rules/words";
import { writtenRules } from "./rules/written";

export const cantonese = defineGamePack({
  apiVersion: API_VERSION,
  id: "cantonese",
  name: "Cantonese",
  language: cantoneseLanguage,
  // Fruit of Hong Kong's markets, from the smallest and cheapest to the king of them all.
  fruits: ["kumquat", "lychee", "mangosteen", "mango", "durian"],
  // The groups players see and can turn off, each rated from 1 (obvious) to 5 (subtle).
  kinds: [
    { id: "same-sound", label: "Same-sound characters", difficulty: slipDifficulty },
    { id: "misheard", label: "Misheard words", difficulty: slipDifficulty },
    { id: "lookalike", label: "Lookalike characters", difficulty: slipDifficulty },
    { id: "simplified", label: "Simplified characters", difficulty: slipDifficulty },
    { id: "dropped", label: "Dropped words", difficulty: slipDifficulty },
    { id: "added", label: "Added words", difficulty: slipDifficulty },
    // Words that read just as well and mean something else, so only the ear can tell.
    { id: "careless", label: "Careless slips", difficulty: slipDifficulty },
    { id: "written", label: "Written Chinese", difficulty: slipDifficulty },
    // Only with a standard on: without one, every form of a word is right.
    { id: "standardization", label: "Standardization", difficulty: slipDifficulty },
    { id: "english", label: "English slips", difficulty: englishDifficulty },
  ],
  needs: ["sound", "sight"],
  // How much of each kind there is among typos aimed at each level, easiest first. Every level
  // holds all of them in nearly the same shares, because most of the difficulty is in the
  // reading: only the balance shifts, from slips that stand out a little to ones that hide.
  levelMix: [
    {
      "same-sound": 16,
      misheard: 11,
      lookalike: 13,
      simplified: 4,
      dropped: 6,
      added: 8,
      careless: 13,
      written: 17,
      standardization: 10,
      english: 2,
    },
    {
      "same-sound": 15,
      misheard: 11,
      lookalike: 14,
      simplified: 4,
      dropped: 7,
      added: 8,
      careless: 13,
      written: 15,
      standardization: 11,
      english: 2,
    },
    {
      "same-sound": 14,
      misheard: 11,
      lookalike: 14,
      simplified: 4,
      dropped: 8,
      added: 8,
      careless: 14,
      written: 12,
      standardization: 13,
      english: 2,
    },
    {
      "same-sound": 13,
      misheard: 10,
      lookalike: 15,
      simplified: 4,
      dropped: 9,
      added: 8,
      careless: 15,
      written: 10,
      standardization: 14,
      english: 2,
    },
    {
      "same-sound": 11,
      misheard: 10,
      lookalike: 15,
      simplified: 4,
      dropped: 11,
      added: 7,
      careless: 15,
      written: 9,
      standardization: 16,
      english: 2,
    },
  ],
  // The pack's own factors, offered by tools beside the core's.
  factors: [
    particleForm,
    everydayCharacter,
    characterLooksAlike,
    characterSoundsAlike,
    wholeWord,
    lineLength,
  ],
  // When two rules make the same change, the earlier one wins: 系 for 係 is a slip people make
  // by sound, while other Simplified forms with the right sound (后 for 後) are Simplified first.
  rules: [
    ...styleRules,
    ...writtenRules,
    mixup,
    borrowed,
    ...scriptRules,
    ...carelessRules,
    ...soundRules,
    lookalike,
    ...wordRules,
    ...wordLengthRules,
    ...englishRules,
    // Last, so a typo that another rule makes too may be in any fruit.
    plainLookalike,
  ],
  // About four times denser than English: a Chinese line has about a quarter of the letters
  // of an English one that says the same.
  density: { lettersPerTypo: 25, lettersPerExtraTypo: 3, fewestLetters: 2, fewestToTopUp: 3 },
  // Subtler typos than the core's own numbers give, at every fruit alike, since the plainest ones
  // (唔 as 吾) are no fun to find. The typos aimed for and the range they are rated by move up
  // together, so there is about as much of each fruit as before. `ratings`
  // goes past both ends of the scale, as segments fall a little short of what they aim for.
  // Much text makes each typo harder here (see `lineLength`), so it adds less to the segment itself.
  segments: { typos: [1.6, 3.8], ratings: [0.8, 5.2], aim: 0.3, mostLength: 0.5 },
  // Where a typo is in its line, for every kind: easier to spot near the start or the end, in a short
  // phrase, and the less there is to read.
  adjust: [
    R.use(factors.lineStart, { first: -0.85, near: -0.6, nearby: 2 }),
    R.use(factors.lineEnd, { last: -0.25 }),
    R.use(factors.phraseStart, { amount: -0.5 }),
    R.use(factors.shortPhrase, { amount: -0.85 }),
    R.use(lineLength),
    R.use(particleForm),
  ],
  // Reading adds to every typo's difficulty, in characters a second: nothing at 3.5, all 3.5
  // at 6.5. The Doraemon subtitles run at about 4.2 (a load of 0.8), and few faster than 5.8.
  reading: { easy: 3.5, hard: 6.5, weights: { Han: 1, other: 0.5 } },
  // Rarity goes by count here (see the language), where a word used about 25 times in the
  // 950,000 characters counted is this rare.
  material: { rareFrom: 0.69, rarity: [0.28, 0.55] },
});
