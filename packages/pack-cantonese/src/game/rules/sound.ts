/**
 * Sound slips: a character written as another with the same sound, which the input method
 * offered first (系 for 係), and words misheard as others that sound close (一道 for 一路).
 * Spell checkers miss both, since the result is made of real characters.
 */
import { chars, type DifficultyPart, defineRule, factors, R, type Rule } from "@typo-hero/core";
import { MIXUPS, PARTICLES } from "../data";
import { characterLooksAlike, closeRarity, EVERYDAY, RARER } from "../factors";

export const mixup: Rule = defineRule({
  id: "mixup",
  kind: "same-sound",
  about: "Writes a character as a common mix-up, such as 系 for 係 or 左 for 咗.",
  where: R.eachChar({ is: MIXUPS.map(([right]) => right) }),
  change: R.replace(MIXUPS),
  // These are the slips people really make most, so they come up well above any other.
  weight: 3,
  examples: { 係咪呀: ["系咪呀", "喺咪呀"], 佢食咗飯: ["佢食左飯"] },
});

/**
 * How much rarer, at most, a character or word written by ear may be than the right one: up
 * to about 30 times. 理 is written for 你, but nobody writes 禁 for the everyday 噉.
 */
const MAX_GAP = 0.33;

/**
 * How far apart two syllables may be and still sound the same: tones 3 and 6 (笪 daat3 and 達
 * daat6) are, to most ears, and no other two syllables come this close.
 */
const SAME_SOUND = 0.03;

/**
 * Any character written as a common one with the same main sound. The dictionary gives the
 * sounds, so this needs no list.
 */
export const sameSound: Rule = defineRule({
  id: "same-sound",
  kind: "same-sound",
  about: "Writes a character as a common one that sounds the same.",
  where: R.eachChar({ is: { han: true } }),
  change: R.believable(R.sameSound({ minFreq: 20, top: 5, sameWithin: SAME_SOUND }), {
    maxGap: MAX_GAP,
  }),
  weight: 0.4,
  examples: { 我知道: ["我之道"] },
  never: { 噉樣好: ["禁樣好"] },
});

/**
 * Mishearings: one to four syllables written as a dictionary word that sounds close, most
 * often with the same tones. They start and end at word edges, as a listener hears words,
 * and leave particles to the particle rules.
 */
export const misheard: Rule = defineRule({
  id: "misheard",
  kind: "misheard",
  about: "Writes one to four syllables as a real word that sounds close.",
  where: R.spans({
    min: 1,
    max: 4,
    every: (ch, _i, line) => !PARTICLES.includes(ch) && line.lexicon.readingsOf(ch).length > 0,
  }),
  when: R.wholeWords(),
  // Only words about as common as the one said: rare ones, and other scripts, stand out.
  change: R.believable(
    R.soundAlike({
      maxDistance: { 1: 0.2, 2: 0.25, 3: 0.25, 4: 0.25 },
      perSpan: 12,
      sameWithin: SAME_SOUND,
    }),
    { maxGap: MAX_GAP },
  ),
  // One syllable gives a mishearing little to go on, so most take in two or more.
  weight: (t) => (chars(t.text).length > 1 ? 0.6 : 0.15),
  examples: { 我一路做嘢: ["我一道做嘢"] },
  never: { 我知道喇: ["我知道家"], 係噉樣: ["係禁樣"] },
});

/** Every sound rule but `mixup`, whose list comes before the other kinds (see ../index.ts). */
export const soundRules = [sameSound, misheard];

/**
 * How hard a same-sound slip is to spot: harder when it still makes a word, when both characters
 * are about as common and, most of all, when they look alike too (鐘 for 鍾). Easier in an everyday
 * word, and when the slip is much rarer than the right one.
 */
export const sameSoundDifficulty: DifficultyPart[] = [
  2.6,
  R.use(factors.stillAWord, { ifWord: 0.8, ifNotAWord: -0.3 }),
  R.use(characterLooksAlike, { maxAmount: 2.5, neutralDistance: 0.8 }),
  R.use(factors.rarerText, RARER),
  R.use(factors.everydayWord, EVERYDAY),
  R.use(closeRarity),
];

/**
 * How hard a mishearing is to spot: the closer the sound and the rarer the word, the harder. One that
 * sounds just the same rates like a same-sound slip, and looks count here too (買 for 賣).
 */
export const misheardDifficulty: DifficultyPart[] = [
  2.2,
  R.use(factors.soundsAlike, { maxAmount: 0.7, neutralDistance: 0.12 }),
  R.use(characterLooksAlike, { maxAmount: 1.5, neutralDistance: 0.8 }),
  R.use(factors.rarerText, RARER),
  R.use(factors.everydayWord, EVERYDAY),
  R.use(closeRarity),
];
