/**
 * Sound slips: a character written as another with the same sound, which the input method
 * offered first (系 for 係), and words misheard as others that sound close (一道 for 一路).
 * Spell checkers miss both, since the result is made of real characters.
 */
import {
  chars,
  type DifficultyPart,
  defineRule,
  factors,
  type Lexicon,
  R,
  type Rule,
  type Suggestion,
} from "@typo-hero/core";
import { SMALL_WORD } from "../../language/lexicon";
import { BORROWED, MIXUPS, PARTICLES } from "../data";
import { closeRarity, everydayCharacter, RARER, rareWord } from "../factors";

export const mixup: Rule = defineRule({
  id: "mixup",
  kind: "same-sound",
  about: "Writes an everyday character as another that people mix it up with, such as 在 for 再.",
  where: R.eachChar({ is: MIXUPS.map(([right]) => right) }),
  change: R.replace(MIXUPS),
  // These are the slips people really make most, so they come up well above any other.
  weight: 3,
  // Both characters are at home in any line, so being an everyday one gives less away.
  difficulty: [3.3, R.use(everydayCharacter, { amount: -1 })],
  examples: { 係咪呀: ["喺咪呀"], 唔好再嘈: ["唔好在嘈"] },
});

export const borrowed: Rule = defineRule({
  id: "borrowed",
  kind: "same-sound",
  about: "Writes a Cantonese character as a simpler one that sounds alike, such as 系 for 係.",
  where: R.eachChar({ is: BORROWED.map(([right]) => right) }),
  change: R.replace(BORROWED),
  weight: 1,
  // Real, but a beginner's slip: with time to look, it is plain without any sound.
  difficulty: 1.6,
  examples: { 係咪呀: ["系咪呀"], 佢食咗飯: ["佢食左飯"] },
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
 * Only words about as common as the one said, which people really say: rare ones, and other
 * scripts, stand out.
 */
const believable = (change: Parameters<typeof R.believable>[0]) =>
  R.believable(change, { maxGap: MAX_GAP });

const canBeHeard = R.spans({
  min: 1,
  max: 4,
  every: (ch, _i, line) => !PARTICLES.includes(ch) && line.lexicon.readingsOf(ch).length > 0,
});

/**
 * Mishearings: two to four syllables written as a dictionary word that sounds close, most often with
 * the same tones. They start and end at word edges, as a listener hears words, leave particles to
 * the particle rules, and give a line that makes some sense (see `R.reads`): 五小 for 唔少 is no
 * word at all.
 */
export const misheard: Rule = defineRule({
  id: "misheard",
  kind: "misheard",
  about: "Writes two to four syllables as a word people say that sounds close.",
  where: (line, ctx) => canBeHeard(line, ctx).filter((t) => t.end - t.start > 1),
  when: R.wholeWords(),
  change: R.readsWell(
    believable(
      R.soundAlike({
        maxDistance: { 2: 0.15, 3: 0.15, 4: 0.15 },
        // Every syllable must sound close, or 目標 would pass for 馬票, and most of them closer
        // still, or 番薯 would pass for 班主.
        maxSyllable: 0.3,
        perSpan: 40,
        sameWithin: SAME_SOUND,
      }),
    ),
    { min: 0.4, limit: 12 },
  ),
  weight: 0.6,
  examples: { 我一路做嘢: ["我一道做嘢"] },
  never: { 我知道喇: ["我知道家"], 係噉樣: ["係禁樣"], 唔少錢: ["五小錢"] },
});

/** One syllable gives a mishearing little to go on, so these are made less often. */
export const misheardSyllable: Rule = defineRule({
  id: "misheard-syllable",
  kind: "misheard",
  about: "Writes one syllable as a common word that sounds close.",
  where: (line, ctx) => canBeHeard(line, ctx).filter((t) => t.end - t.start === 1),
  when: R.wholeWords(),
  change: believable(R.soundAlike({ maxDistance: 0.2, perSpan: 12, sameWithin: SAME_SOUND })),
  weight: 0.15,
  examples: { 我好擔心佢: ["我可擔心佢"] },
});

/** Words of one character that hold speech together, such as 嘅, 個 and 就. */
const isSlurred = (word: string, lexicon: Lexicon) =>
  chars(word).length === 1 && lexicon.hasTag(word, SMALL_WORD) && !PARTICLES.includes(word);

/** What each small word could be slurred into, found once for each. */
const slurredInto = () => new Map<string, Suggestion[]>();
const NEARLY = R.soundAlike({ maxDistance: 0.3, perSpan: 400, sameWithin: SAME_SOUND });

const slurs: Parameters<typeof R.readsWell>[0] = (t, line, ctx) => {
  const found = R.resolve(slurredInto, ctx);
  let own = found.get(t.text);
  if (!own) {
    // 太 for 大 is a slip of the eye, and the lookalike rule has it.
    const looksAlike = (word: string) => (ctx.measures.distance("sight", t.text, word) ?? 1) < 1;
    own = believable(NEARLY)(t, line, ctx).filter(
      ({ replacement: word }) => isSlurred(word, line.lexicon) && !looksAlike(word),
    );
    found.set(t.text, own);
  }
  return own;
};
/**
 * Fast speech slurs the small words, so one passes for another that sounds a little like it, where
 * the line reads just as well: 又 for 就.
 */
export const slurred: Rule = defineRule({
  id: "slurred",
  kind: "misheard",
  about: "Writes a small word as another that fast speech could turn it into, such as 又 for 就.",
  where: R.tokens({ tag: SMALL_WORD }),
  when: (t, line) => isSlurred(t.text, line.lexicon),
  change: R.readsWell(slurs, { min: 0.55, limit: 6 }),
  weight: 0.4,
  // Both are everyday words, so nothing about them stands out.
  difficulty: [
    2.8,
    R.use(factors.soundsAlike, { maxAmount: 0.7, neutralDistance: 0.2 }),
    R.use(factors.readsNaturally, { ifOddly: -0.8, ifWell: 0.5 }),
  ],
  examples: { 佢根本就冇錢: ["佢根本又冇錢"] },
});

/** Every sound rule but `mixup` and `borrowed`, whose lists come before the other kinds (see ../index.ts). */
export const soundRules = [sameSound, slurred, misheard, misheardSyllable];

/**
 * How hard a same-sound slip is to spot: harder when both characters are about as common, and easier
 * in an everyday character, or when the slip is much rarer than the right one. How alike they look
 * counts where the slip is a lookalike too (see `severalKinds` in ../index.ts).
 */
export const sameSoundDifficulty: DifficultyPart[] = [
  2.7,
  R.use(factors.stillAWord, { ifWord: 0.3, ifNotAWord: 0 }),
  R.use(factors.rarerText, RARER),
  R.use(everydayCharacter),
  R.use(rareWord),
  R.use(closeRarity),
];

/**
 * How hard a mishearing is to spot: the closer the sound and the rarer the word, the harder. One that
 * sounds just the same rates like a same-sound slip.
 */
export const misheardDifficulty: DifficultyPart[] = [
  2.1,
  R.use(factors.soundsAlike, { maxAmount: 0.7, neutralDistance: 0.12 }),
  R.use(factors.rarerText, RARER),
  R.use(everydayCharacter),
  R.use(rareWord, { amount: 0.4 }),
  R.use(closeRarity),
  R.use(factors.readsNaturally, { ifOddly: -0.6, ifWell: 0.5 }),
];
