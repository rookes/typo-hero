/**
 * Lookalike characters: one character written as another that looks like it, such as 已 for
 * 己 or 末 for 未, by a slip with a shape-based input method or a tired eye. The language's
 * sight measure says which characters look alike, so this needs no list.
 */
import { type DifficultyPart, defineRule, factors, R, type Rule } from "@typo-hero/core";
import { EVERYDAY, rareCharacter } from "../factors";

export const lookalike: Rule = defineRule({
  id: "lookalike",
  kind: "lookalike",
  about: "Writes a character as a common one that looks like it, such as 已 for 己.",
  where: R.eachChar({ is: { han: true } }),
  // The slip may be much rarer than one made by ear, since the eye is fooled by shape: up to
  // about 100 times rarer.
  change: R.believable(R.similarWords({ by: { sight: 0.55 }, maxRarity: 0.75, limit: 4 }), {
    maxGap: 0.45,
  }),
  weight: 0.5,
  examples: { 自己: ["自已"] },
});

export const sightRules = [lookalike];

/**
 * How hard a lookalike is to spot: harder the closer the shapes and the rarer the right character,
 * easier when it is the rarer one itself.
 */
export const lookalikeDifficulty: DifficultyPart[] = [
  2.8,
  R.use(factors.looksAlike, { maxAmount: 1.5, neutralDistance: 0.45 }),
  R.use(factors.stillAWord, { ifWord: 0.5, ifNotAWord: -0.5 }),
  R.use(factors.rarerText, { amount: -1, noGap: 0.15, fullGap: 0.5 }),
  R.use(factors.everydayWord, EVERYDAY),
  R.use(rareCharacter),
];
