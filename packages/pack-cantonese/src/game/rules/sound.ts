/**
 * Sound slips: a character written as another with the same sound, which the input method
 * offered first (系 for 係), and words misheard as others that sound close (夠瞓 for 教訓).
 * Spell checkers miss both, since the result is made of real characters.
 */
import {
  chars,
  defineRule,
  type Lexicon,
  type LineView,
  R,
  type Rule,
  type RuleContext,
  type Suggestion,
  type Target,
} from "@typo-hero/core";
import { splitSyllable } from "../../language/jyutping";
import { SMALL_WORD } from "../../language/lexicon";
import { BORROWED, MIXUPS, NEVER_HEARD_AS, PARTICLES } from "../data";
import { ALIKE } from "./sight";
import { sameSort } from "./careless";
import { isCry, noRareParticles } from "./strange";

export const mixup: Rule = defineRule({
  id: "mixup",
  kind: "same-sound",
  about: "Writes an everyday character as another that people mix it up with, such as 在 for 再.",
  where: R.eachChar({ is: MIXUPS.map(([right]) => right) }),
  change: R.replace(MIXUPS),
  // These are the slips people really make most, so they come up well above any other.
  weight: 3,
  examples: { 係咪呀: ["喺咪呀"], 唔好再嘈: ["唔好在嘈"] },
});

export const borrowed: Rule = defineRule({
  id: "borrowed",
  kind: "same-sound",
  about: "Writes a Cantonese character as a simpler one that sounds alike, such as 系 for 係.",
  where: R.eachChar({ is: BORROWED.map(([right]) => right) }),
  change: R.replace(BORROWED),
  weight: 1,
  examples: { 係咪呀: ["系咪呀"], 佢食咗飯: ["佢食左飯"] },
});

/**
 * How much rarer, at most, a character or word written by ear may be than the right one: up
 * to about 40 times. 理 is written for 你, but nobody writes 禁 for the everyday 噉.
 */
const MAX_GAP = 0.36;

/**
 * How far apart two syllables may be and still sound the same: tones 3 and 6 (笪 daat3 and 達
 * daat6) are, to most ears, and no other two syllables come this close.
 */
const SAME_SOUND = 0.03;

/**
 * How often the subtitles must use a character for anyone to write it by ear. Nobody thinks of 虍 for
 * 虎, or of 畚 for 胖.
 */
const IN_USE = 8;

type ChangeFn = Parameters<typeof R.believable>[0];

const neverHeardAs = new Set(NEVER_HEARD_AS.map((pair) => pair.join()));

/**
 * Only words about as common as the one said, in characters people really use: rare ones, other
 * scripts and rare particles stand out.
 */
const believable = (change: ChangeFn): ChangeFn => {
  const common = noRareParticles(R.believable(change, { maxGap: MAX_GAP }));
  return (t, line, ctx) =>
    common(t, line, ctx).filter(
      ({ replacement }) =>
        !neverHeardAs.has([t.text, replacement].join()) &&
        chars(replacement).every((ch) => line.lexicon.freq(ch) >= IN_USE),
    );
};

/**
 * Any character written as a common one with the same main sound. The dictionary gives the
 * sounds, so this needs no list.
 */
export const sameSound: Rule = defineRule({
  id: "same-sound",
  kind: "same-sound",
  about: "Writes a character as a common one that sounds the same.",
  where: R.eachChar({ is: { han: true } }),
  when: (t, line) => !isCry(t, line),
  change: believable(R.sameSound({ minFreq: IN_USE, top: 5, sameWithin: SAME_SOUND })),
  weight: 0.4,
  examples: { 我知道: ["我之道"] },
  never: { 噉樣好: ["禁樣好"] },
});

/**
 * How unlike a syllable may sound and still be misheard by itself. 隻 zek3 may be 錫 sek3, but not
 * 石 sek6: one small difference at a time.
 */
const CLOSE = 0.125;

/** Whether two characters have the same syllable in another tone, such as 燒 siu1 and 少 siu2. */
const sameButTone = (a: string, b: string, lexicon: Lexicon) => {
  const [as, main] = [a, b].map((ch) => lexicon.readingsOf(ch).map((one) => one.slice(0, -1)));
  return as!.slice(0, 2).includes(main![0]!);
};

/**
 * Whether something makes up for a sound that is less alike: the word is used in the same places as
 * the right one, or each character looks like it or is only in another tone.
 */
const isConfusable = (was: string, now: string, { lexicon }: LineView, ctx: RuleContext) => {
  const usedLike = (a: string, b: string) => lexicon.usedLike(a).some(({ word }) => word === b);
  if (usedLike(was, now) || usedLike(now, was)) return true;
  const [from, to] = [chars(was), chars(now)];
  return (
    from.length === to.length &&
    from.every(
      (ch, i) =>
        ch === to[i] ||
        sameButTone(ch, to[i]!, lexicon) ||
        (ctx.measures.distance("sight", ch, to[i]!) ?? 1) <= ALIKE,
    )
  );
};

type SoundLimits = Parameters<typeof R.soundAlike>[0];

/** Words that sound close, and words that sound less so but are easy to confuse in another way. */
const misheardAs = (close: SoundLimits, further: SoundLimits): ReturnType<typeof R.soundAlike> => {
  const near = R.soundAlike({ ...close, maxSyllable: CLOSE, sameWithin: SAME_SOUND });
  const far = R.soundAlike({ ...further, sameWithin: SAME_SOUND });
  return (t, line, ctx) => {
    const found = near(t, line, ctx);
    const known = new Set(found.map((s) => s.replacement));
    const others = far(t, line, ctx).filter(
      ({ replacement: word }) => !known.has(word) && isConfusable(t.text, word, line, ctx),
    );
    return [...found, ...others];
  };
};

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
      // Every syllable must sound close, or 目標 would pass for 馬票, and most of them closer
      // still, or 番薯 would pass for 班主.
      misheardAs(
        { maxDistance: { 2: 0.1, 3: 0.1, 4: 0.1 }, perSpan: 40 },
        { maxDistance: { 2: 0.15, 3: 0.15, 4: 0.15 }, maxSyllable: 0.3, perSpan: 40 },
      ),
    ),
    { min: 0.4, limit: 12 },
  ),
  weight: 0.6,
  examples: { 佢教訓咗我一餐: ["佢夠瞓咗我一餐"] },
  never: { 我知道喇: ["我知道家"], 係噉樣: ["係禁樣"], 唔少錢: ["五小錢"] },
});

/** One syllable gives a mishearing little to go on, so these are made less often. */
export const misheardSyllable: Rule = defineRule({
  id: "misheard-syllable",
  kind: "misheard",
  about: "Writes one syllable as a common word that sounds close.",
  where: (line, ctx) => canBeHeard(line, ctx).filter((t) => t.end - t.start === 1),
  when: (t, line, ctx) => R.wholeWords()(t, line, ctx) && !isCry(t, line),
  change: believable(
    misheardAs({ maxDistance: CLOSE, perSpan: 12 }, { maxDistance: 0.2, perSpan: 40 }),
  ),
  weight: 0.15,
  examples: { 我好擔心佢: ["我可擔心佢"] },
});

/** Words of one character that hold speech together, such as 嘅, 個 and 就. */
const isSlurred = (word: string, lexicon: Lexicon) =>
  chars(word).length === 1 &&
  lexicon.hasTag(word, SMALL_WORD) &&
  // 嘅 ends a clause as particles do, but it also joins words, and there it is slurred the most.
  (word === "嘅" || !PARTICLES.includes(word));

/** How far apart two small words may sound and still pass for each other in fast speech. */
const SLURRED = 0.3;
/**
 * The same for two that also share their opening sound or their rhyme, such as 嘅 and 個. Both limits
 * are for words used in the same places, where the ear expects either. Others must sound `CLOSE`.
 */
const SLURRED_ALIKE = 0.55;

/** Whether two characters share their opening sound or their rhyme, as 嘅 ge3 and 個 go3 do. */
const halfTheSame = (a: string, b: string, lexicon: Lexicon) =>
  lexicon.readingsOf(a).some((one) => {
    const x = splitSyllable(one);
    return lexicon.readingsOf(b).some((other) => {
      const y = splitSyllable(other);
      return !!x && !!y && ((!!x.initial && x.initial === y.initial) || x.final === y.final);
    });
  });

/** What each small word could be slurred into, found once for each. */
const slurredInto = () => new Map<string, { near: Suggestion[]; alike: Suggestion[] }>();
const NEARLY = misheardAs(
  { maxDistance: CLOSE, perSpan: 400 },
  { maxDistance: SLURRED, perSpan: 400 },
);

const slursOf = (t: Target, line: LineView, ctx: RuleContext) => {
  const found = R.resolve(slurredInto, ctx);
  let own = found.get(t.text);
  if (own) return own;
  const { measures } = ctx;
  const { lexicon } = line;
  // 太 for 大 is a slip of the eye, and the lookalike rule has it.
  const looksAlike = (word: string) => (measures.distance("sight", t.text, word) ?? 1) <= ALIKE;
  const isOther = (word: string) =>
    word !== t.text && isSlurred(word, lexicon) && !looksAlike(word);
  const alike = new Map<string, Suggestion>();
  for (const { word } of lexicon.usedLike(t.text)) {
    const distance = measures.distance("sound", t.text, word) ?? 1;
    // Two of a sort (就, 都) are a slip of the mind as well, and ./careless.ts has those.
    if (distance > SLURRED_ALIKE || !isOther(word) || sameSort(word, t.text, lexicon)) continue;
    if (!halfTheSame(t.text, word, lexicon)) continue;
    const note = `${t.text} heard as ${word}`;
    alike.set(word, { replacement: word, note, features: { distance } });
  }
  const near = believable(NEARLY)(t, line, ctx).filter(
    ({ replacement: word }) => isOther(word) && !alike.has(word),
  );
  own = { near, alike: [...alike.values()] };
  found.set(t.text, own);
  return own;
};

/**
 * How naturally the line must still read, from 0 to 1 (see `R.reads`). A word used in the same
 * places is heard for the right one even where the line then reads oddly, though less often.
 */
const READS = { near: 0.55, alike: 0.1 };
const slurs = (["near", "alike"] as const).map((sort) =>
  R.readsWell((t, line, ctx) => slursOf(t, line, ctx)[sort], { min: READS[sort], limit: 6 }),
);

/**
 * Fast speech slurs the small words, so one passes for another that sounds a little like it: 又 for
 * 就, or 個 for 嘅.
 */
export const slurred: Rule = defineRule({
  id: "slurred",
  kind: "misheard",
  about: "Writes a small word as another that fast speech could turn it into, such as 個 for 嘅.",
  where: R.tokens({ tag: SMALL_WORD }),
  when: (t, line) =>
    isSlurred(t.text, line.lexicon) && !(PARTICLES.includes(t.text) && line.clauseEndsAt(t.end)),
  change: (t, line, ctx) => slurs.flatMap((change) => change(t, line, ctx)),
  weight: 0.4,
  examples: { 佢根本就冇錢: ["佢根本又冇錢"], 佢嘅朋友喺度: ["佢個朋友喺度"] },
});

/** Every sound rule but `mixup` and `borrowed`, whose lists come before the other kinds (see ../index.ts). */
export const soundRules = [sameSound, slurred, misheard, misheardSyllable];
