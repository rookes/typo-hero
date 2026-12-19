/**
 * Whole words dropped or typed twice. Readers' eyes fill in small words, so these are among
 * the hardest typos to see.
 */
import { type DifficultyPart, defineRule, R, type Rule } from "@typo-hero/core";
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

/** How hard a dropped word is to spot: readers' eyes fill the gap. */
export const droppedDifficulty: DifficultyPart = 3.5;

/** How hard a repeated word is to spot. */
export const repeatedDifficulty: DifficultyPart[] = [
  R.base(3),
  // A repeat across a line break ("the" at the end of one line and the start of the next)
  // is even harder to see.
  R.part("across a line break", (edit, line) => (line.chars[edit.start] === "\n" ? 1 : 0)),
];
