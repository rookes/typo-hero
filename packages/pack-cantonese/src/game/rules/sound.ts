/**
 * Sound slips: a character written as another with the same sound, which the input method
 * offered first (系 for 係), and words misheard as others that sound close (一道 for 一路).
 * Spell checkers miss both, since the result is made of real characters.
 */
import { type DifficultyPart, defineRule, factors, R, type Rule } from "@typo-hero/core";
import { MIXUPS, PARTICLES } from "../data";

export const mixup: Rule = defineRule({
  id: "mixup",
  kind: "same-sound",
  about: "Writes a character as a common mix-up, such as 系 for 係 or 左 for 咗.",
  where: R.eachChar({ is: MIXUPS.map(([right]) => right) }),
  change: R.replace(MIXUPS),
  examples: { 係咪呀: ["系咪呀", "喺咪呀"], 佢食咗飯: ["佢食左飯"] },
});

/**
 * Any character written as a common one with the same main sound. The dictionary gives the
 * sounds, so this needs no list.
 */
export const sameSound: Rule = defineRule({
  id: "same-sound",
  kind: "same-sound",
  about: "Writes a character as a common one that sounds the same.",
  where: R.eachChar({ is: { han: true } }),
  change: R.sameSound({ minFreq: 50, top: 4 }),
  weight: 0.4,
  examples: { 佢喺度: ["距喺度"] },
});

/** How often the rarest character of a text appears in the subtitles the dictionary counted. */
const rarest = (text: string, freq: (ch: string) => number) =>
  Math.min(...[...text].map((ch) => freq(ch)));

/** The fewest times a character must appear in the counted subtitles to be planted. */
const MIN_FREQ = 20;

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
  when: (t, line) =>
    line.tokenAt(t.start)?.start === t.start && line.tokenAt(t.end - 1)?.end === t.end,
  // Only words of characters people write: rare ones, and other scripts, stand out.
  change: (t, line, ctx) =>
    R.soundAlike({ maxDistance: { 1: 0.2, 2: 0.25, 3: 0.25, 4: 0.25 }, perSpan: 6 })(
      t,
      line,
      ctx,
    ).filter((s) => rarest(s.replacement, line.lexicon.freq) >= MIN_FREQ),
  weight: 0.35,
  examples: { 我一路做嘢: ["我一道做嘢"] },
  never: { 我知道喇: ["我知道家"] },
});

export const soundRules = [mixup, sameSound, misheard];

/**
 * How hard a same-sound slip is to spot: harder when it still makes a word, easier when that
 * word is much rarer than the right one.
 */
export const sameSoundDifficulty: DifficultyPart[] = [
  2.6,
  R.use(factors.stillAWord, { ifWord: 0.8, ifNotAWord: -0.7 }),
  R.use(factors.muchRarer, { amount: -0.5, rarityGap: 0.4 }),
];

/** How hard a mishearing is to spot: the closer the sound, the harder. */
export const misheardDifficulty: DifficultyPart[] = [
  2.6,
  R.use(factors.soundsAlike, { maxAmount: 1.5, neutralDistance: 0.12 }),
  R.use(factors.muchRarer, { amount: -0.5, rarityGap: 0.4 }),
];
