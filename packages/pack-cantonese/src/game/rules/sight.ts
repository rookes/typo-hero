/**
 * Lookalike characters: one character written as another that looks like it, such as 已 for
 * 己 or 末 for 未, by a slip with a shape-based input method or a tired eye. The language's
 * sight measure says which characters look alike, so this needs no list.
 */
import { defineRule, R, type Rule } from "@typo-hero/core";

export const lookalike: Rule = defineRule({
  id: "lookalike",
  kind: "lookalike",
  about: "Writes a character as a common one that looks like it, such as 已 for 己.",
  where: R.eachChar({ is: { han: true } }),
  // The slip may be much rarer than one made by ear, since the eye is fooled by shape: up to
  // about 100 times rarer.
  change: R.believable(R.similarWords({ by: { sight: 0.55 }, maxRarity: 0.75, limit: 24 }), {
    maxGap: 0.45,
  }),
  weight: 0.5,
  examples: { 自己: ["自已"] },
});

export const sightRules = [lookalike];
