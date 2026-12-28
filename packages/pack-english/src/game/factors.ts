/**
 * The English pack's own difficulty factors. The core's factors cover most needs; these two
 * read English measures. A pack lists its own factors in `factors` so tools can offer them.
 */
import { defineFactor, likeness } from "@typo-hero/core";

/**
 * How alike a typo would sound read aloud, by the English sound key, which reads any
 * spelling, made-up words included: "buut" sounds like "but", "bdt" does not. It takes the
 * place of the core's `soundsAlike`, which only knows dictionary words.
 */
export const soundsAlike = likeness({
  id: "soundsAlike",
  measure: "sound-key",
  about:
    "How alike the typo would sound read aloud, by the English sound key, made-up words included.",
  alike: "sounds alike",
  different: "sounds different",
  maxAmount: 0.5,
  neutralDistance: 0.25,
});

/** Words that sound exactly the same, by the dictionary's pronunciations: "their", "there". */
export const soundsTheSame = defineFactor({
  id: "soundsTheSame",
  about:
    "Whether the typo sounds exactly like the word, by the dictionary's pronunciations, such as 'there' for 'their'.",
  byWord: true,
  reads: "same",
  formula: "same ? amount : 0",
  settings: {
    amount: {
      value: 0.5,
      min: -2,
      max: 2,
      step: 0.05,
      about: "Added when the two words sound exactly the same.",
    },
  },
  read: (_edit, _line, ctx, { was, now }) =>
    was && now ? (ctx.measures.distance("sound", was, now) === 0 ? 1 : 0) : null,
  rate: (same, s) => (same && s.amount ? { why: "sounds the same", amount: s.amount } : null),
});

export const englishFactors = [soundsAlike, soundsTheSame];
