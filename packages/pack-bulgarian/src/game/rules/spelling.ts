/**
 * Spelling slips: one letter wrong, doubled, dropped or swapped with its neighbour. Bulgarians
 * type on two layouts, БДС and phonetic, so a slip may follow the keys of either.
 */
import { defineRule, type DifficultyPart, factors, R, type Rule } from "@typo-hero/core";
import { ALPHABET, BDS_NEIGHBOURS, PHONETIC_NEIGHBOURS } from "../../language";

/** Letters of the Bulgarian alphabet, in either case. */
const LETTER = (ch: string) => ALPHABET.includes(ch.toLowerCase());

/** How hard a spelling slip is to spot: the English pack's ratings, which suit any alphabet. */
export const spellingDifficulty: DifficultyPart[] = [
  2.5,
  R.use(factors.stillAWord, { ifWord: 0.6, ifNotAWord: -0.5 }),
  R.use(factors.muchRarer, { amount: -0.5, rarityGap: 0.4 }),
  R.use(factors.looksAlike, { maxAmount: 1.5, neutralDistance: 0.2 }),
  R.use(factors.soundsAlike, { maxAmount: 0.5, neutralDistance: 0.25 }),
  R.use(factors.wordEdge, { atFirstLetter: -0.5, atLastLetter: -0.25 }),
];

export const keyboardSlip: Rule = defineRule({
  id: "keyboard-slip",
  kind: "spelling",
  about: "Hits a key next to the right one, such as 'тсм' for 'там'.",
  where: R.eachChar({ is: LETTER }),
  when: R.inWord({ minLength: 3 }),
  change: (t) => {
    const letter = t.text.toLowerCase();
    const keys = new Set([
      ...(BDS_NEIGHBOURS[letter] ?? ""),
      ...(PHONETIC_NEIGHBOURS[letter] ?? ""),
    ]);
    return [...keys].map((key) => ({
      replacement: R.matchCase(t.text, key),
      note: `${t.text} typed as ${key}`,
    }));
  },
  // Each letter has a dozen neighbours on the two layouts, so each is less likely.
  weight: 0.12,
  examples: { "Ела там": ["Ела тсм"] },
  never: ["Аз", "№ 42!"],
});

export const swappedLetters: Rule = defineRule({
  id: "swapped-letters",
  kind: "spelling",
  about: "Types two neighbouring letters the wrong way round, such as 'кавко' for 'какво'.",
  where: R.eachChar({ is: LETTER }),
  when: R.inWord({ minLength: 3 }),
  // Capitals stay where they were, so "Там" becomes "Атм", not "аТм".
  change: (t, line, ctx) =>
    R.transpose()(t, line, ctx).map((s) => ({
      ...s,
      replacement: R.matchCase(t.text + t.after, s.replacement.toLowerCase()),
    })),
  examples: { "Какво става": ["Кавко става", "Ккаво става"] },
  never: ["Аз и ти"],
});

export const doubledLetter: Rule = defineRule({
  id: "doubled-letter",
  kind: "spelling",
  about: "Types a letter twice, such as 'тамм'.",
  where: R.eachChar({ is: LETTER }),
  when: R.inWord({ minLength: 3 }),
  change: R.double(),
  weight: 0.7,
  examples: { "Ела там": ["Ела тамм"] },
  never: ["Аз и ти"],
});

export const droppedLetter: Rule = defineRule({
  id: "dropped-letter",
  kind: "spelling",
  about: "Leaves out a letter, such as 'каво' for 'какво'.",
  where: R.eachChar({ is: LETTER }),
  when: R.inWord({ minLength: 4 }),
  change: R.drop(),
  examples: { "Какво има": ["Каво има"] },
  never: ["Ела там"],
});

/** Short titles keep no full stop, because their last letter is there: г-н, not "г-н.". */
export const titleStop: Rule = defineRule({
  id: "title-stop",
  kind: "spelling",
  about: "Puts a full stop after a short title, such as 'г-н.' for 'г-н'.",
  where: R.tokens({ is: ["г-н", "г-жа", "г-ца", "д-р"], ignoreCase: true }),
  when: (t) => t.after === " ",
  change: (t) => [{ start: t.end, replacement: ".", note: `a full stop after ${t.text}` }],
  weight: 3,
  examples: { "Тук е г-н Петров.": ["Тук е г-н. Петров."] },
  never: ["Да, г-жо!"],
});

export const spellingRules = [
  titleStop,
  keyboardSlip,
  swappedLetters,
  doubledLetter,
  droppedLetter,
];
