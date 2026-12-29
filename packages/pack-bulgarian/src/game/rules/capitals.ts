/**
 * Wrong capitals: a name typed without its own, or a day, month or language given one, as
 * English does.
 */
import { defineRule, type DifficultyPart, factors, R, type Rule } from "@typo-hero/core";
import { NO_CAPITAL } from "../data";

export const droppedCapital: Rule = defineRule({
  id: "dropped-capital",
  kind: "capitals",
  about: "Types a name without its capital, such as 'българия'.",
  where: R.tokens({ words: true }),
  when: (t, line) => R.ownCapital(t.text, line.lexicon),
  change: (t) => [{ replacement: t.text.toLowerCase(), note: `${t.text} without its capital` }],
  examples: { "Живея в България.": ["Живея в българия."] },
  // A capital that only starts a sentence is not the word's own.
  never: { "Къде си?": ["къде си?"] },
});

export const addedCapital: Rule = defineRule({
  id: "added-capital",
  kind: "capitals",
  about: "Gives a day, month or language a capital, as English does: 'в Понеделник'.",
  where: R.tokens({ is: NO_CAPITAL }),
  change: (t) => {
    const capital = t.text[0]!.toUpperCase() + t.text.slice(1);
    return [{ replacement: capital, note: `${t.text} given a capital` }];
  },
  examples: { "Ела в понеделник.": ["Ела в Понеделник."] },
  never: ["Понеделник е."],
});

export const capitalRules = [droppedCapital, addedCapital];

/** How hard a wrong capital is to spot. */
export const capitalDifficulty: DifficultyPart[] = [
  2.5,
  R.use(factors.stillAWord, { ifWord: 0.5, ifNotAWord: 0 }),
];
