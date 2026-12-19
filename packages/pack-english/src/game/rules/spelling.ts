/**
 * Spelling slips: one letter wrong, doubled, dropped or swapped with its neighbour.
 *
 * Each rule is a plain object. `where` finds the places it could act, `when` adds
 * conditions, and `change` says what it does there. The rules carry no difficulty: every
 * spelling slip is rated the same way, by `spellingDifficulty` below, which the kind uses.
 */
import { defineRule, type DifficultyPart, factors, R, type Rule } from "@typo-hero/core";
import { NEIGHBOURS } from "../../language";
import { soundsAlike } from "../factors";

/** Letters of the English alphabet, in either case. */
const LETTER = (ch: string) => /^[a-z]$/i.test(ch);

/**
 * How hard a spelling slip is to spot, from 1 (obvious) to 5 (subtle): where every slip
 * starts, then the factors that move it. "bust" for "but" is a real word but looks
 * different; "buut" looks and sounds alike but is no word; "bdt" is neither.
 */
export const spellingDifficulty: DifficultyPart[] = [
  2.5,
  R.use(factors.stillAWord, { ifWord: 0.6, ifNotAWord: -0.5 }),
  R.use(factors.muchRarer, { amount: -0.5, rarityGap: 0.4 }),
  R.use(factors.looksAlike, { maxAmount: 1.5, neutralDistance: 0.2 }),
  R.use(soundsAlike, { maxAmount: 0.5, neutralDistance: 0.25 }),
  R.use(factors.wordEdge, { atFirstLetter: -0.5, atLastLetter: -0.25 }),
  R.use(factors.wordLength, { amountPerLetter: 0 }),
];

export const keyboardSlip: Rule = defineRule({
  id: "keyboard-slip",
  kind: "spelling",
  about: "Hits a key next to the right one, such as 'tge' for 'the'.",
  where: R.eachChar({ is: LETTER }),
  when: R.inWord({ minLength: 3 }),
  // A plain function: one suggestion for each neighbouring key, in the letter's case.
  change: (t) =>
    [...(NEIGHBOURS[t.text.toLowerCase()] ?? "")].map((key) => ({
      replacement: R.matchCase(t.text, key),
      note: `${t.text} typed as ${key}`,
    })),
  // Each letter has several neighbours, so each suggestion is made less likely.
  weight: 0.3,
  examples: { "the cat": ["tge cat", "thw cat"], Hello: ["Jello"] },
  never: ["I am", "No 42!"],
});

export const swappedLetters: Rule = defineRule({
  id: "swapped-letters",
  kind: "spelling",
  about: "Types two neighbouring letters the wrong way round, such as 'teh' for 'the'.",
  where: R.eachChar({ is: LETTER }),
  when: R.inWord({ minLength: 3 }),
  // Capitals stay where they were, so "The" becomes "Teh", not "hTe".
  change: (t, line, ctx) =>
    R.transpose()(t, line, ctx).map((s) => ({
      ...s,
      replacement: [...s.replacement]
        .map((ch, k) => R.matchCase([t.text, t.after ?? ""][k]!, ch))
        .join(""),
    })),
  examples: { "from here": ["form here", "frmo here"], "The end": ["Teh end"] },
  never: ["I am an ox"],
});

export const doubledLetter: Rule = defineRule({
  id: "doubled-letter",
  kind: "spelling",
  about: "Types a letter twice, such as 'whhat'.",
  where: R.eachChar({ is: LETTER }),
  when: R.inWord({ minLength: 3 }),
  change: R.double(),
  examples: { "the end": ["thee end", "the endd"] },
  never: ["I am"],
});

export const droppedLetter: Rule = defineRule({
  id: "dropped-letter",
  kind: "spelling",
  about: "Leaves out a letter, such as 'becuse'.",
  where: R.eachChar({ is: LETTER }),
  when: R.inWord({ minLength: 4 }),
  change: R.drop(),
  examples: { "Hello there": ["Helo there", "Hello thre"] },
  never: ["Go to it"],
});

export const spellingRules = [keyboardSlip, swappedLetters, doubledLetter, droppedLetter];
