/**
 * Whole words dropped or typed twice. Bulgarian is full of short words that carry little
 * weight in speech (се, си, да, ще), so readers' eyes fill them in.
 */
import { defineRule, type DifficultyPart, factors, R, type Rule } from "@typo-hero/core";
import { DOUBLED, DROPPABLE } from "../data";

export const droppedWord: Rule = defineRule({
  id: "dropped-word",
  kind: "dropped",
  about: "Leaves out a short word, such as 'се' or 'да'.",
  where: R.tokens({ is: DROPPABLE, ignoreCase: true }),
  // Not the first word of a clause: what is left would start wrong, which is easy to spot.
  // Nor "по" in "по-голям", which would leave a hyphen on its own.
  when: (t, line) => t.after !== "-" && !line.clauseStartsAt(t.start),
  change: R.dropWord(),
  examples: { "Искам да се прибера.": ["Искам се прибера.", "Искам да прибера."] },
  never: { "Не искам.": ["искам."], "Тя е по-голяма.": ["Тя е -голяма."] },
});

export const repeatedWord: Rule = defineRule({
  id: "repeated-word",
  kind: "added",
  about: "Types a short word twice, such as 'да да'.",
  where: R.tokens({ is: DOUBLED, ignoreCase: true }),
  // The copy of a sentence's first word is typed in small letters: "Не не", not "Не Не".
  change: (t, line, ctx) =>
    R.doubleWord()(t, line, ctx).map((s) => ({ ...s, replacement: s.replacement.toLowerCase() })),
  examples: { "Трябва да спя.": ["Трябва да да спя."], "Ще дойда.": ["Ще ще дойда."] },
  never: ["Добре."],
});

export const wordRules = [droppedWord, repeatedWord];

/** How hard a dropped word is to spot: the shorter and commoner it is, the harder. */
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
