/**
 * Lookalike characters: one character written as another that looks like it, such as 已 for
 * 己 or 末 for 未, by a slip with a shape-based input method or a tired eye. The language's
 * sight measure says which characters look alike, and how much, so there is no list here.
 */
import { defineRule, R, type Rule } from "@typo-hero/core";
import { isCry, noRareParticles, STRANGE_UP_TO } from "./strange";

/** How unlike two characters may look, on the sight measure, to be taken for each other. */
export const ALIKE = 0.55;
/** The same for characters that look only somewhat alike. */
const SOMEWHAT_ALIKE = 0.85;

/**
 * Characters that look this much alike. The slip may be much rarer than one made by ear, since the eye
 * is fooled by shape: up to about 150 times rarer.
 */
const lookingLike = (sight: number) =>
  noRareParticles(
    R.believable(R.similarWords({ by: { sight }, maxRarity: 0.84, limit: 24 }), { maxGap: 0.5 }),
  );

export const lookalike: Rule = defineRule({
  id: "lookalike",
  kind: "lookalike",
  about: "Writes a character as a common one that looks like it, such as 已 for 己.",
  where: R.eachChar({ is: { han: true } }),
  when: (t, line) => !isCry(t, line),
  change: lookingLike(ALIKE),
  weight: 0.5,
  examples: { 自己: ["自已"] },
});

/**
 * Two characters that only look somewhat alike, such as 果 and 男. That is a fair check for a beginner,
 * and a nuisance later on, since few would make the slip.
 */
export const plainLookalike: Rule = defineRule({
  id: "plain-lookalike",
  kind: "lookalike",
  about:
    "Writes a character as one that looks somewhat like it, such as 男 for 果, in easy fruits.",
  where: R.eachChar({ is: { han: true } }),
  when: (t, line) => !isCry(t, line),
  change: lookingLike(SOMEWHAT_ALIKE),
  upToLevel: STRANGE_UP_TO,
  // Few lines have one, so it is taken where it is there.
  weight: 2,
  examples: { 如果: ["如男"] },
});
