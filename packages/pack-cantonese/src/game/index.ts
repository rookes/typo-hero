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
  closeRarity,
  everydayCharacter,
  particleForm,
  rareWord,
  restOfWord,
} from "./factors";
import { carelessDifficulty, carelessRules, wordLengthRules } from "./rules/careless";
import { englishDifficulty, englishRules } from "./rules/english";
import { scriptRules, simplifiedDifficulty } from "./rules/script";
import { lookalikeDifficulty, sightRules } from "./rules/sight";
import {
  borrowed,
  misheardDifficulty,
  mixup,
  sameSoundDifficulty,
  soundRules,
} from "./rules/sound";
import { styleDifficulty, styleRules } from "./rules/style";
import { addedDifficulty, droppedDifficulty, wordRules } from "./rules/words";
import { writtenDifficulty, writtenRules } from "./rules/written";

export const cantonese = defineGamePack({
  apiVersion: API_VERSION,
  id: "cantonese",
  name: "Cantonese",
  language: cantoneseLanguage,
  // Fruit of Hong Kong's markets, from the smallest and cheapest to the king of them all.
  fruits: ["kumquat", "lychee", "mangosteen", "mango", "durian"],
  // The groups players see and can turn off, each rated from 1 (obvious) to 5 (subtle).
  kinds: [
    { id: "same-sound", label: "Same-sound characters", difficulty: sameSoundDifficulty },
    { id: "misheard", label: "Misheard words", difficulty: misheardDifficulty },
    { id: "lookalike", label: "Lookalike characters", difficulty: lookalikeDifficulty },
    { id: "simplified", label: "Simplified characters", difficulty: simplifiedDifficulty },
    { id: "dropped", label: "Dropped words", difficulty: droppedDifficulty },
    { id: "added", label: "Added words", difficulty: addedDifficulty },
    // Words that read just as well and mean something else, so only the ear can tell.
    { id: "careless", label: "Careless slips", difficulty: carelessDifficulty },
    { id: "written", label: "Written Chinese", difficulty: writtenDifficulty },
    // Only with a standard on: without one, every form of a word is right.
    { id: "standardization", label: "Standardization", difficulty: styleDifficulty },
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
    rareWord,
    restOfWord,
    closeRarity,
    characterLooksAlike,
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
    ...sightRules,
    ...wordRules,
    ...wordLengthRules,
    ...englishRules,
  ],
  // About four times denser than English: a Chinese line has about a quarter of the letters
  // of an English one that says the same.
  density: { lettersPerTypo: 25, lettersPerExtraTypo: 3, fewestLetters: 2, fewestToTopUp: 3 },
  // Subtler typos than the core's own numbers give, at every fruit alike, since the plainest ones
  // (唔 as 吾) are no fun to find. The typos aimed for and the range they are rated by move up
  // together, so there is about as much of each fruit as before. `ratings`
  // goes past both ends of the scale, as segments fall a little short of what they aim for.
  segments: { typos: [1.6, 3.8], ratings: [0.8, 5.2], aim: 0.3 },
  // Tuned for learners, not native speakers: every typo rates a little easier. One in a line's
  // first character is much easier to spot, and one in the second, third or last a little. So is one that starts a
  // phrase or has little around it, and any in a final particle.
  adjust: [
    -0.2,
    R.use(factors.lineStart, { first: -0.8, near: -0.3, nearby: 2 }),
    R.use(factors.lineEnd, { last: -0.3 }),
    R.use(factors.phraseStart),
    R.use(factors.shortPhrase),
    R.use(particleForm),
  ],
  // A slip that fools the eye and the ear is harder than either: 賣 for 買, or 系 for 係, which is
  // also its Simplified form.
  severalKinds: 0.3,
  // Reading adds to every typo's difficulty, in characters a second: nothing at 3.5, all 3.5
  // at 6.5. The Doraemon subtitles run at about 4.2 (a load of 0.8), and few faster than 5.8.
  reading: { easy: 3.5, hard: 6.5, weights: { Han: 1, other: 0.5 } },
  // Rarity goes by count here (see the language), where a word used about 40 times in the
  // 920,000 characters counted is this rare.
  material: { rareFrom: 0.64, rarity: [0.28, 0.55] },
});
