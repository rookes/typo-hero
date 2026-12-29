/**
 * House style: a word written in a form the chosen standard does not use, such as "господин"
 * for "г-н". With no standard, every form counts as right, so this kind plants nothing.
 */
import { defineRule, type DifficultyPart, R, type Rule } from "@typo-hero/core";

export const otherForm: Rule = defineRule({
  id: "other-form",
  kind: "style",
  about: "Writes a word in a form the standard does not use, such as 'господин' for 'г-н'.",
  where: R.tokens({ words: true }),
  change: (t, _line, ctx) =>
    ctx.standard
      .formsOf(t.text)
      .filter((form) => !ctx.standard.corrects(t.text, form))
      .map((form) => ({
        replacement: R.matchCase(t.text, form),
        note: `${t.text} written as ${form}`,
      })),
  // With no standard, both are right.
  never: ["Тук е г-н Петров."],
});

export const styleRules = [otherForm];

/** How hard a style slip is to spot: the word is right everywhere but in this house style. */
export const styleDifficulty: DifficultyPart[] = [3.3];
