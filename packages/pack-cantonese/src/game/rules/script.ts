/**
 * Simplified characters: one character of a Traditional line written in its Simplified form,
 * such as 来 for 來, by an input method set to the wrong script. The language's scripts say
 * which characters have such a form, so this needs no list. Lines written in Simplified get
 * none, since nothing would change.
 */
import { type DifficultyPart, defineRule, likeness, R, type Rule } from "@typo-hero/core";

export const simplified: Rule = defineRule({
  id: "simplified",
  kind: "simplified",
  about: "Writes a character in its Simplified form, such as 来 for 來.",
  where: R.eachChar({ is: { han: true } }),
  change: R.otherScript(),
  examples: { 佢會來學校: ["佢會来學校", "佢會來学校", "佢会來學校"] },
  never: { 我哋食嘢: ["我哋食野"], 嗰度: ["𠮶度"] },
});

export const scriptRules = [simplified];

/** How alike a character and its other form look, however long the word they are in. */
export const formLooksAlike = likeness({
  id: "formLooksAlike",
  measure: "sight",
  of: "change",
  about: "How alike the character and its Simplified form look, by the language's sight measure.",
  alike: "looks alike",
  different: "looks different",
  maxAmount: 1.9,
  neutralDistance: 0.25,
});

/**
 * How hard a Simplified character is to spot: all in the look. It starts low, since most stand out
 * in a Traditional line, such as 长 for 長. A few, such as 来 for 來, still pass. Where it sits in the line counts too, as
 * for every typo (see the pack's `adjust`).
 */
export const simplifiedDifficulty: DifficultyPart[] = [1.7, R.use(formLooksAlike)];
