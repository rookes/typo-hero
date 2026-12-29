/** Reasons a Cantonese typo is easier or harder to spot, beside the core's own. */
import { chars, defineFactor } from "@typo-hero/core";
import { PARTICLES } from "./data";

/**
 * How much easier a slip is in a word that everyone knows (see `factors.everydayWord`): the most in
 * those of nearly every line, such as 佢.
 */
export const EVERYDAY = { amount: -1.9, knownTo: 0.1, fadesAt: 0.8 };

/** Everyday text swapped for something rarer stands out, the more so the rarer it is. */
export const RARER = { amount: -1.5, noGap: 0.1, fullGap: 0.4 };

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
