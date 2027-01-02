/** Reasons a Cantonese typo is easier or harder to spot, beside the core's own. */
import {
  chars,
  clamp,
  defineFactor,
  type DifficultyPart,
  factors,
  likeness,
  R,
  type LineView,
  type RawEdit,
  type RuleContext,
} from "@typo-hero/core";
import { PARTICLES } from "./data";

/** How much a rare word beside a rare character counts over the character's own rarity. */
const ODD_WORD = 0.75;

/** Characters this rare are ones readers meet now and then, such as 殼. */
const UNCOMMON = 0.65;

/** Characters met mostly inside one longer word: 垃 in 垃圾. */
function boundCharacters({ lexicon }: Pick<RuleContext, "lexicon">): Set<string> {
  const counts = lexicon.frequencies();
  const bound = new Set<string>();
  for (const [word, count] of counts) {
    const parts = chars(word);
    if (parts.length < 2) continue;
    for (const ch of parts) if (count >= (counts.get(ch) ?? 0) / 2) bound.add(ch);
  }
  return bound;
}

/** How rare a character is to readers who hardly ever meet it but inside one longer word. */
const SELDOM_ALONE = 0.93;

/**
 * How rare the changed text is to a reader, from 0 to 1. 瞓咗 is not a common word, but everyone
 * knows 瞓 by sight, so the character's own count tells. Not so in 空殼公司, where the word is rare
 * and so is the rest of it: no one reads that 空 at a glance.
 */
function rarityToReaders(edit: RawEdit, line: LineView, ctx: RuleContext): number | null {
  const rarity = (text: string) => (ctx.measures.encode("rarity", text) as number | null) ?? 1;
  const changed = line.chars.slice(edit.start, edit.end).join("");
  if (!changed || !edit.replacement) return null;
  const [first, last] = [line.tokenAt(edit.start), line.tokenAt(edit.end - 1)];
  if (!first || !last) return rarity(changed);
  const word = line.chars.slice(first.start, last.end).join("");
  // 垃 is common only in 垃圾: by itself, few would know it.
  const seldomSaid = word === changed && !line.lexicon.timesSaid(word);
  if (seldomSaid && R.resolve(boundCharacters, ctx).has(word))
    return Math.max(rarity(changed), SELDOM_ALONE);
  const others = [
    ...line.chars.slice(first.start, edit.start),
    ...line.chars.slice(edit.end, last.end),
  ];
  const whole = rarity(word);
  const own = Math.min(whole, rarity(changed));
  return others.some((ch) => rarity(ch) >= UNCOMMON) ? own + ODD_WORD * (whole - own) : own;
}

/**
 * How much easier a slip is in a word that everyone knows: the most in those of nearly every line,
 * such as 佢, and nothing in those few readers know.
 */
export const everydayCharacter = defineFactor({
  id: "everydayCharacter",
  about:
    "How common the right character is, or its word: everyone knows an everyday one by sight, so writing it as another is easy to spot with time to look.",
  reads: "rarity",
  formula: "amount * clamp((fadesAt - rarity) / (fadesAt - knownTo), 0, 1)",
  settings: {
    amount: {
      ...{ value: -1.9, min: -4, max: 1, step: 0.05 },
      about: "Added in the commonest words, up to knownTo.",
    },
    knownTo: {
      ...{ value: 0.3, min: 0, max: 0.5, step: 0.01 },
      about: "The rarity up to which everyone knows a word at sight.",
    },
    fadesAt: {
      ...{ value: 0.8, min: 0.1, max: 1, step: 0.01 },
      about: "The rarity from which it adds nothing.",
    },
  },
  read: rarityToReaders,
  rate: (rarity, s) => {
    const room = Math.max(0.01, s.fadesAt! - s.knownTo!);
    const amount = s.amount! * clamp((s.fadesAt! - rarity) / room, 0, 1);
    return amount ? { why: "everyday word", amount: Math.round(amount * 100) / 100 } : null;
  },
});

/** How alike the characters themselves look, however long the word they are in. */
export const characterLooksAlike = likeness({
  id: "characterLooksAlike",
  measure: "sight",
  of: "change",
  about:
    "How alike the new characters look to the ones they replace, by the language's sight measure, however long the word is.",
  alike: "looks alike",
  different: "looks different",
  maxAmount: 0.65,
  neutralDistance: 0.5,
});

/** The same for how the characters sound. */
export const characterSoundsAlike = likeness({
  id: "characterSoundsAlike",
  measure: "sound",
  of: "change",
  about:
    "How alike the new characters sound to the ones they replace, by the language's sound measure, however long the word is.",
  alike: "sounds alike",
  different: "sounds different",
  maxAmount: 0.25,
  neutralDistance: 0.25,
});

/**
 * A word put in or left out. One character is one syllable, so the count of characters is part of
 * what a reader hears: one too many or too few may slip by, and two hardly ever do.
 */
export const wholeWord = defineFactor({
  id: "wholeWord",
  about:
    "Whether the typo only puts characters in, or only leaves them out, and how many. Two or more at once are plain.",
  reads: "count",
  formula:
    "count == 0 ? 0 : (count > 0 ? ifAdded : ifLeftOut) + perFurther * clamp((count > 0 ? count : -count) - 1, 0, 2)",
  settings: {
    ifAdded: {
      ...{ value: -1.5, min: -3, max: 1, step: 0.05 },
      about: "Added when the typo puts in a character.",
    },
    ifLeftOut: {
      ...{ value: -1.2, min: -3, max: 1, step: 0.05 },
      about: "Added when it leaves one out.",
    },
    perFurther: {
      ...{ value: -2.2, min: -4, max: 1, step: 0.05 },
      about: "Added for each character after the first, for two at most.",
    },
  },
  // Above 0 for characters put in, below 0 for characters left out.
  read: ({ start, end, replacement }) =>
    replacement && end > start ? 0 : chars(replacement).length - (end - start),
  rate: (count, s) => {
    if (!count) return null;
    const further = clamp(Math.abs(count) - 1, 0, 2);
    const amount = (count > 0 ? s.ifAdded! : s.ifLeftOut!) + s.perFurther! * further;
    return { why: count > 0 ? "put in" : "left out", amount: Math.round(amount * 100) / 100 };
  },
});

/** The more there is to read, the longer a typo takes to find. */
export const lineLength = defineFactor({
  id: "lineLength",
  about: "How much text the line has: the more there is to read, the harder a typo is to find.",
  reads: "letters",
  formula: "amount * clamp((letters - none) / (full - none), 0, 1)",
  settings: {
    amount: {
      ...{ value: 1.5, min: 0, max: 3, step: 0.05 },
      about: "Added in a line of full letters or more.",
    },
    none: {
      ...{ value: 4, min: 0, max: 12, step: 1 },
      about: "The letters, or characters for Chinese, up to which nothing is added.",
    },
    full: {
      ...{ value: 20, min: 13, max: 60, step: 1 },
      about: "The letters from which all of amount is added.",
    },
  },
  read: (_edit, line) => line.spoken,
  rate: (letters, s) => {
    const amount = s.amount! * clamp((letters - s.none!) / (s.full! - s.none!), 0, 1);
    return amount ? { why: "much to read", amount: Math.round(amount * 100) / 100 } : null;
  },
});

const isParticle = (text: string) =>
  text !== "" && chars(text).every((ch) => PARTICLES.includes(ch));

/** Final particles are the first thing a house style teaches, and they come in every line. */
export const particleForm = defineFactor({
  id: "particleForm",
  about:
    "Whether a final particle is written as something else, such as 嗱 for 喇 or 過 for 喎: a standard lists them all, so they are easy to check.",
  reads: "finalParticle",
  formula: "finalParticle ? amount : 0",
  settings: {
    amount: {
      value: -0.6,
      min: -3,
      max: 1,
      step: 0.05,
      about: "Added when the right text is a particle, and the typo another or at a phrase's end.",
    },
  },
  read: ({ start, end, replacement }, line) =>
    isParticle(line.chars.slice(start, end).join("")) &&
    replacement &&
    (isParticle(replacement) || line.clauseEndsAt(end))
      ? 1
      : 0,
  rate: (value, s) => (value && s.amount ? { why: "a particle", amount: s.amount } : null),
});

/**
 * How hard a slip is to spot, whatever kind it is. People who compared slips of every kind went by
 * the same few facts each time, so the kinds share one list. Where a slip is in its line counts too
 * (see the pack's `adjust`).
 */
export const slipDifficulty: DifficultyPart[] = [
  3.9,
  R.use(everydayCharacter),
  R.use(characterLooksAlike),
  R.use(characterSoundsAlike),
  R.use(factors.rarerText, { amount: -0.3, noGap: 0.1, fullGap: 0.5 }),
  R.use(wholeWord),
  R.use(factors.biggerChange, { perCharacter: -0.7 }),
  R.use(factors.readsNaturally, { ifOddly: -0.35, ifWell: 0.35 }),
];
