/**
 * Whole words dropped or typed twice. Readers' eyes fill in small words, so these are among
 * the hardest typos to see.
 */
import { type DifficultyPart, defineRule, factors, R, type Rule } from "@typo-hero/core";
import { DOUBLED, DROPPABLE } from "../data";

export const droppedWord: Rule = defineRule({
  id: "dropped-word",
  kind: "dropped",
  about: "Leaves out a short word, such as 'the' or 'to'.",
  where: R.tokens({ is: DROPPABLE, ignoreCase: true }),
  // Not the first word of a sentence: dropping it would leave a lower-case start, which is
  // too easy to spot.
  when: (t, line) => !line.clauseStartsAt(t.start),
  change: R.dropWord(),
  examples: { "Go to the shop.": ["Go the shop.", "Go to shop."] },
  never: { "The end.": ["end."] },
});

export const repeatedWord: Rule = defineRule({
  id: "repeated-word",
  kind: "added",
  about: "Types a short word twice, such as 'the the'.",
  where: R.tokens({ is: DOUBLED, ignoreCase: true }),
  // The copy of a sentence's first word is typed in lower case: "The the", not "The The".
  // A word's own capital stays: "I I".
  change: (t, line, ctx) =>
    R.doubleWord()(t, line, ctx).map((s) => ({
      ...s,
      replacement: R.ownCapital(t.text, line.lexicon) ? s.replacement : s.replacement.toLowerCase(),
    })),
  examples: {
    "Go to the shop.": ["Go to the the shop.", "Go to to the shop."],
    "The end.": ["The the end."],
  },
  never: ["Fine."],
});

export const wordRules = [droppedWord, repeatedWord];

/**
 * How hard a dropped word is to spot: readers' eyes fill the gap, most of all for short words
 * and the commonest ones, such as "a" and "the".
 */
export const droppedDifficulty: DifficultyPart[] = [
  3,
  R.use(factors.wordLength, { amountPerLetter: -0.25, usualLength: 3, maxAmount: 0.75 }),
  R.use(factors.commonWord, { maxAmount: 0.5, topRanks: 20 }),
];

/** How hard a repeated word is to spot: harder still across a line break. */
export const repeatedDifficulty: DifficultyPart[] = [
  3,
  R.use(factors.acrossLineBreak, { amount: 1 }),
];
