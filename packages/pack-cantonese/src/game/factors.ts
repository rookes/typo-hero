/** Reasons a Cantonese typo is easier or harder to spot, beside the core's own. */
import {
  chars,
  clamp,
  defineFactor,
  likeness,
  type LineView,
  rarityGap,
  type RawEdit,
  type RuleContext,
} from "@typo-hero/core";
import { PARTICLES } from "./data";

/** How much easier a slip is in a word of nearly every line, for `factors.everydayWord`. */
export const EVERYDAY = { amount: -1.9, knownTo: 0.1, fadesAt: 0.8 };

/** Characters this rare are ones readers meet now and then, such as 殼. */
const UNCOMMON = 0.6;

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
  const others = [
    ...line.chars.slice(first.start, edit.start),
    ...line.chars.slice(edit.end, last.end),
  ];
  const whole = rarity(word);
  return others.some((ch) => rarity(ch) >= UNCOMMON) ? whole : Math.min(whole, rarity(changed));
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
      ...{ value: -2.2, min: -4, max: 1, step: 0.05 },
      about: "Added in the commonest words, up to knownTo.",
    },
    knownTo: {
      ...{ value: 0.1, min: 0, max: 0.5, step: 0.01 },
      about: "The rarity up to which everyone knows a word at sight.",
    },
    fadesAt: {
      ...{ value: 0.93, min: 0.1, max: 1, step: 0.01 },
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

/** A word few readers are sure how to write hides a slip that sounds just like it. */
export const rareWord = defineFactor({
  id: "rareWord",
  about:
    "How rare the right word is: few readers are sure how it is written, so a slip in it is hard to tell.",
  reads: "rarity",
  formula: "amount * clamp((rarity - from) / (1 - from), 0, 1)",
  settings: {
    amount: {
      ...{ value: 0.9, min: -1, max: 3, step: 0.05 },
      about: "Added in the rarest words.",
    },
    from: {
      ...{ value: 0.7, min: 0, max: 0.95, step: 0.01 },
      about: "The rarity up to which it adds nothing.",
    },
  },
  read: rarityToReaders,
  rate: (rarity, s) => {
    const amount = s.amount! * clamp((rarity - s.from!) / Math.max(0.01, 1 - s.from!), 0, 1);
    return amount ? { why: "rare word", amount: Math.round(amount * 100) / 100 } : null;
  },
});

/** Everyday text swapped for something rarer stands out, the more so the rarer it is. */
export const RARER = { amount: -1.5, noGap: 0.1, fullGap: 0.4 };

/**
 * A slip is easy to believe when both characters are about as common, or the new one is a little
 * commoner, as with 一達地方 for 一笪地方. One rarer than the right one looks wrong at once (撻 for
 * 笪), and `RARER` takes that off. The rarity of the right one alone counts in `everydayCharacter`.
 */
export const closeRarity = defineFactor({
  id: "closeRarity",
  about:
    "How close the new text is to the old in rarity: the hardest slips put in a character about as common, or a little commoner, such as 達 for 笪.",
  reads: "gap",
  formula:
    "amount * clamp((gap + farCommoner) / (farCommoner - commoner), 0, 1) * clamp(1 - gap / rarer, 0, 1)",
  settings: {
    amount: {
      ...{ value: 1, min: -1, max: 3, step: 0.05 },
      about: "Added when the two are as rare, or the new one is up to commoner less so.",
    },
    commoner: {
      ...{ value: 0.2, min: 0, max: 0.3, step: 0.01 },
      about: "How much commoner the new text may be and still add all of amount.",
    },
    farCommoner: {
      ...{ value: 0.6, min: 0.31, max: 1, step: 0.01 },
      about: "How much commoner it must be to add nothing.",
    },
    rarer: {
      ...{ value: 0.15, min: 0.01, max: 0.5, step: 0.01 },
      about: "How much rarer it must be to add nothing.",
    },
  },
  read: (edit, line, ctx) => rarityGap(edit, edit.replacement, line, ctx),
  rate: (gap, s) => {
    const upTo = clamp((gap + s.farCommoner!) / (s.farCommoner! - s.commoner!), 0, 1);
    const amount = s.amount! * upTo * clamp(1 - gap / s.rarer!, 0, 1);
    return Math.abs(amount) < 0.005
      ? null
      : { why: "about as common", amount: Math.round(amount * 100) / 100 };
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
  maxAmount: 1.3,
  neutralDistance: 0.5,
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
      value: -1.3,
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
