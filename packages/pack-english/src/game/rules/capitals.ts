/**
 * Dropped capitals: a word that is always written with a capital, typed without it, such as
 * "i think" or "on monday". The dictionary says which words those are, so the pack needs no
 * list of them.
 */
import { type DifficultyPart, defineRule, factors, R, type Rule } from "@typo-hero/core";

export const droppedCapital: Rule = defineRule({
  id: "dropped-capital",
  kind: "capitals",
  about: "Types a word that needs a capital without one, such as 'i' or 'monday'.",
  where: R.tokens({ words: true }),
  when: (t, line) => R.ownCapital(t.text, line.lexicon),
  change: (t) => [{ replacement: t.text.toLowerCase(), note: `${t.text} without its capital` }],
  examples: {
    "I think so.": ["i think so."],
    "See you on Monday.": ["See you on monday."],
    "I'm sure John knows.": ["i'm sure John knows.", "I'm sure john knows."],
  },
  // A capital that only starts a sentence is not the word's own.
  never: { "Will you come?": ["will you come?"], "The end.": ["the end."] },
});

export const capitalRules = [droppedCapital];

/** How hard a dropped capital is to spot. */
export const capitalDifficulty: DifficultyPart[] = [
  2.5,
  // "john" is still a word, so it is harder to notice than "monday".
  R.use(factors.stillAWord, { ifWord: 0.5, ifNotAWord: 0 }),
];
