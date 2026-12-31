/** Reasons a Cantonese typo is easier or harder to spot, beside the core's own. */
import { chars, clamp, defineFactor, factors, likeness, rarityGap } from "@typo-hero/core";
import { PARTICLES, SMALL_WORDS } from "./data";

/**
 * How much easier a slip is in a word that everyone knows (see `factors.everydayWord`): the most in
 * those of nearly every line, such as 佢.
 */
export const EVERYDAY = { amount: -1.9, knownTo: 0.1, fadesAt: 0.8 };

/**
 * The same for one character written as another. 瞓咗 is not a common word, but everyone knows 瞓
 * by sight wherever it stands, so the commoner of the two counts.
 */
export const everydayCharacter = defineFactor({
  ...factors.everydayWord,
  id: "everydayCharacter",
  about:
    "How common the right character is, or its word if that is commoner: everyone knows an everyday one by sight, so writing it as another is easy to spot with time to look.",
  settings: {
    ...factors.everydayWord.settings,
    amount: { ...factors.everydayWord.settings.amount!, value: -2.2 },
    knownTo: { ...factors.everydayWord.settings.knownTo!, value: 0.1 },
    fadesAt: { ...factors.everydayWord.settings.fadesAt!, value: 0.8 },
  },
  read: (edit, line, ctx, word) => {
    const ofWord = factors.everydayWord.read(edit, line, ctx, word);
    if (ofWord == null) return null;
    const changed = line.chars.slice(edit.start, edit.end).join("");
    return Math.min(ofWord, (ctx.measures.encode("rarity", changed) as number | null) ?? 1);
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
      ...{ value: 0.8, min: -1, max: 3, step: 0.05 },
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

/**
 * Speech slurs over the smallest words (係, 就, 我), so one can pass for another. The rest are said in
 * full: 太 is no 好.
 */
export const saidClearly = defineFactor({
  id: "saidClearly",
  about:
    "Whether a word swapped for one used alike is said in full, as all but the smallest words are: then the ear catches it more easily.",
  reads: "saidClearly",
  formula: "saidClearly ? amount : 0",
  settings: {
    amount: {
      ...{ value: -0.5, min: -2, max: 1, step: 0.05 },
      about: "Added when either word is more than a pronoun or one of the smallest words.",
    },
  },
  read: ({ start, end, replacement }, { chars: c, lexicon }) =>
    [c.slice(start, end).join(""), replacement].every(
      (word) => SMALL_WORDS.includes(word) || lexicon.hasTag(word, "pronoun"),
    )
      ? 0
      : 1,
  rate: (value, s) => (value && s.amount ? { why: "said clearly", amount: s.amount } : null),
});

const isParticle = (text: string) =>
  text !== "" && chars(text).every((ch) => PARTICLES.includes(ch));

/** Final particles are the first thing a house style teaches, and they come in every line. */
export const particleForm = defineFactor({
  id: "particleForm",
  about:
    "Whether one final particle is written as another, such as 嗱 for 喇: a standard lists them all, so they are easy to check.",
  reads: "bothParticles",
  formula: "bothParticles ? amount : 0",
  settings: {
    amount: {
      value: -1.3,
      min: -3,
      max: 1,
      step: 0.05,
      about: "Added when both the right text and the typo are particles.",
    },
  },
  read: ({ start, end, replacement }, line) =>
    isParticle(line.chars.slice(start, end).join("")) && isParticle(replacement) ? 1 : 0,
  rate: (value, s) => (value && s.amount ? { why: "a particle", amount: s.amount } : null),
});
