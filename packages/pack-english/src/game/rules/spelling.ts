/**
 * Spelling slips: one letter wrong, doubled, dropped or swapped with its neighbour.
 *
 * Each rule is a plain object. `where` finds the places it could act, `when` adds
 * conditions, `change` says what it does there, and `difficulty` adds up how hard the
 * result is to spot, from 1 (obvious) to 5 (subtle).
 */
import { defineRule, R, type Rule } from "@typo-hero/core";
import { NEIGHBOURS } from "../../language";

/** Letters of the English alphabet, in either case. */
const LETTER = (ch: string) => /^[a-z]$/i.test(ch);

/** Slips that leave a real word ("form" for "from") are much harder to notice. */
const stillAWord = R.ifShownIsWord(2, 0);

/**
 * Unless that word is much rarer than the one it replaced: "wold" for "world" stands out.
 * Rarity comes from the core's rarity measure, from 0 (the commonest word) to 1 (unknown).
 */
const muchRarer = R.part("much rarer word", (edit, line, ctx) => {
  const was = R.originalWord(edit, line);
  const now = R.shownWord(edit, line);
  if (!was || !now || !(line.lexicon.has(now) || line.lexicon.has(now.toLowerCase()))) return 0;
  const rarity = (text: string) => (ctx.measures.encode("rarity", text) as number | null) ?? 1;
  return rarity(now) - rarity(was) > 0.4 ? -0.5 : 0;
});

/**
 * Swapping two letters in the middle of a long word is hard to spot, because readers take in
 * the first and last letters and guess the rest.
 */
const insideLongWord = R.part("inside a long word", (edit, line) => {
  const word = line.tokenAt(edit.start);
  if (!word || word.end - word.start < 6) return 0;
  return edit.start > word.start && edit.end < word.end ? 0.5 : 0;
});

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
  difficulty: [R.base(1.5), stillAWord, muchRarer],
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
  difficulty: [R.base(2), stillAWord, muchRarer, insideLongWord],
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
  difficulty: [
    R.base(1.5),
    R.ifShownIsWord(1.5, 0),
    muchRarer,
    // Tripling a letter that is already double ("alll") stands out.
    R.part("already double", (edit, line) =>
      line.chars[edit.start] === edit.replacement || line.chars[edit.start - 1] === edit.replacement
        ? -0.5
        : 0,
    ),
  ],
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
  difficulty: [
    R.base(2),
    R.ifShownIsWord(1.5, 0),
    muchRarer,
    insideLongWord,
    // Dropping one of a double letter ("ocured") is a classic misspelling, and easy to miss.
    R.part("one of a pair", (edit, line) =>
      line.chars[edit.start] === line.chars[edit.start + 1] ||
      line.chars[edit.start] === line.chars[edit.start - 1]
        ? 0.5
        : 0,
    ),
  ],
  examples: { "Hello there": ["Helo there", "Hello thre"] },
  never: ["Go to it"],
});

export const spellingRules = [keyboardSlip, swappedLetters, doubledLetter, droppedLetter];
