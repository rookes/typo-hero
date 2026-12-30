/** Reasons a Cantonese typo is easier or harder to spot, beside the core's own. */
import { chars, defineFactor, isHan } from "@typo-hero/core";
import { PARTICLES } from "./data";

/**
 * How much easier a slip is in a word that everyone knows (see `factors.everydayWord`): the most in
 * those of nearly every line, such as 佢.
 */
export const EVERYDAY = { amount: -1.9, knownTo: 0.1, fadesAt: 0.8 };

/** Everyday text swapped for something rarer stands out, the more so the rarer it is. */
export const RARER = { amount: -1.5, noGap: 0.1, fullGap: 0.4 };

/**
 * A slip in a character few people write tests whether the player knows it at all: 一達地方 for
 * 一笪地方 has the right sound, and looks fine to anyone unsure of 笪. The same goes for a lookalike.
 */
export const rareCharacter = defineFactor({
  id: "rareCharacter",
  about:
    "How rare the rarest character replaced is, such as 笪: the rarer, the fewer readers are sure of how it should be written.",
  reads: "rarity",
  formula: "amount * clamp((rarity - commonTo) / (rareFrom - commonTo), 0, 1)",
  settings: {
    amount: {
      ...{ value: 1.2, min: -1, max: 3, step: 0.05 },
      about: "Added for a character as rare as rareFrom, or rarer.",
    },
    commonTo: {
      ...{ value: 0.5, min: 0, max: 0.6, step: 0.01 },
      about: "The rarity, from 0 (commonest) to 1 (unknown), up to which it adds nothing.",
    },
    rareFrom: {
      ...{ value: 0.64, min: 0.6, max: 1, step: 0.01 },
      about: "The rarity from which it adds all of amount.",
    },
  },
  read: ({ start, end, replacement }, line, { measures }) => {
    const replaced = line.chars.slice(start, end).filter(isHan);
    if (!replaced.length || !replacement.trim()) return null;
    return Math.max(...replaced.map((ch) => (measures.encode("rarity", ch) as number | null) ?? 1));
  },
  rate: (rarity, s) => {
    const room = Math.max(0.01, s.rareFrom! - s.commonTo!);
    const share = Math.min(1, Math.max(0, (rarity - s.commonTo!) / room));
    const amount = Math.round(s.amount! * share * 100) / 100;
    return amount ? { why: "a rare character", amount } : null;
  },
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
