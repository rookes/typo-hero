/**
 * Standardization: a word written in a form the chosen standard does not use, such as 宜家 for
 * 而家, 咁 for 噉, or 啦 for the particle 喇 under a standard that gives each tone its own
 * character. The standard lists a word's other forms; the engine keeps only those that are
 * mistakes under it. With no standard, every form counts, so this kind plants nothing.
 */
import { chars, defineRule, R, type Rule } from "@typo-hero/core";
import { BORROWED, FOR_LAST_WORD } from "../data";
import { isHardlyUsed } from "./strange";

/** How common a form is, from 0 to 1, by its rarest character. */
const commonness = (form: string, freq: (ch: string) => number) =>
  Math.min(...chars(form).map((c) => Math.log1p(freq(c)) / Math.log1p(500)), 1);

const isForLastWord = (was: string, form: string) =>
  FOR_LAST_WORD.some(([said, written]) => was === said && form === written);

/** 我地 for 我哋: a beginner's simpler character, which has a rule of its own and is no subtle slip. */
const isBorrowed = (word: string, form: string) => {
  const [was, now] = [chars(word), chars(form)];
  return (
    was.length === now.length &&
    was.every(
      (ch, i) => ch === now[i] || BORROWED.some(([right, slip]) => ch === right && slip === now[i]),
    )
  );
};

export const otherCharacter: Rule = defineRule({
  id: "other-character",
  kind: "standardization",
  about: "Writes a character in a form the standard does not use, such as 咁 for 噉.",
  where: R.eachChar({ is: { han: true } }),
  change: (t, line, ctx) =>
    ctx.standard
      .formsOf(t.text)
      .filter(
        (form) =>
          !ctx.standard.corrects(t.text, form) &&
          !isForLastWord(t.text, form) &&
          !isHardlyUsed(t, form, line, ctx),
      )
      .map((form) => ({
        replacement: form,
        note: `${t.text} written as ${form}`,
        weight: 0.05 + commonness(form, line.lexicon.freq),
        asWritten: true,
      })),
  // With no standard, both are right.
  never: ["小説", "好啦"],
});

export const otherWord: Rule = defineRule({
  id: "other-word",
  kind: "standardization",
  about: "Writes a word in a form the standard does not use, such as 宜家 for 而家.",
  where: R.spans({ min: 2, max: 4, every: { han: true } }),
  // Forms that differ only in a character's variant come from the rule above.
  change: (t, line, ctx) =>
    ctx.standard
      .formsOf(t.text)
      .filter((form) => line.lexicon.fold(form) !== line.lexicon.fold(t.text))
      .filter((form) => !isBorrowed(t.text, form))
      .filter((form) => !ctx.standard.corrects(t.text, form))
      .map((form) => ({
        replacement: form,
        note: `${t.text} written as ${form}`,
        weight: 0.05 + commonness(form, line.lexicon.freq),
        asWritten: true,
      })),
  never: ["我哋而家去"],
});

export const styleRules = [otherWord, otherCharacter];
