/**
 * Joined and split words: "незнам" for "не знам" and "по добре" for "по-добре". Bulgarian has
 * firm rules for these, and people break them all the time.
 */
import { defineRule, type DifficultyPart, factors, R, type Rule } from "@typo-hero/core";
import { DEGREES, JOINED, SPLIT } from "../data";

/** Pairs people run together, as the subtitle counts show: mostly "не" and a verb. */
export const joinedMisspelling: Rule = defineRule({
  id: "joined-misspelling",
  kind: "joining",
  about: "Runs two words together the way people often do, such as 'незнам' for 'не знам'.",
  where: R.tokens({ words: true }),
  change: R.misspelled({ words: 2 }),
  weight: 2,
  examples: { "Не знам.": ["Незнам."], "Това не може.": ["Това неможе."] },
});

export const joinedWords: Rule = defineRule({
  id: "joined-words",
  kind: "joining",
  about: "Runs together two words that belong apart, such as 'можеби' for 'може би'.",
  where: R.gaps({ before: " " }),
  when: (t, line) => {
    const [first, second] = [line.tokenAt(t.start - 1), line.tokenAt(t.start + 1)];
    return !!first && !!second && JOINED.includes(`${first.text} ${second.text}`.toLowerCase());
  },
  change: (t) => [{ end: t.start + 1, replacement: "", note: "the space left out" }],
  examples: { "Може би утре.": ["Можеби утре."], "Все още спи.": ["Всеоще спи."] },
  never: ["Може да дойде."],
});

export const splitWord: Rule = defineRule({
  id: "split-word",
  kind: "joining",
  about: "Writes one word as two, such as 'за сега' for 'засега'.",
  where: R.tokens({ is: Object.keys(SPLIT), ignoreCase: true }),
  change: (t) => {
    const apart = R.matchCase(t.text, SPLIT[t.text.toLowerCase()]!);
    return [{ replacement: apart, note: `${t.text} written as ${apart}` }];
  },
  examples: { "Засега няма.": ["За сега няма."], "Всъщност не.": ["В същност не."] },
});

export const lostHyphen: Rule = defineRule({
  id: "lost-hyphen",
  kind: "joining",
  about: "Writes a comparison without its hyphen, such as 'по добре' for 'по-добре'.",
  where: R.eachChar({ is: "-" }),
  when: (t, line) => {
    let start = t.start;
    while (start > 0 && /\p{L}/u.test(line.chars[start - 1]!)) start--;
    return DEGREES.includes(line.chars.slice(start, t.start).join("").toLowerCase());
  },
  change: () => [
    { replacement: " ", note: "a space in place of the hyphen" },
    { replacement: "", note: "the hyphen left out", weight: 0.4 },
  ],
  weight: 2,
  examples: {
    "Така е по-добре.": ["Така е по добре.", "Така е подобре."],
    "Най-голямата къща": ["Най голямата къща", "Найголямата къща"],
  },
  never: ["Тук-там", "Ела - веднага!"],
});

export const joiningRules = [joinedMisspelling, joinedWords, splitWord, lostHyphen];

/**
 * How hard a wrong join is to spot. A gap is a small thing to see, and words written apart
 * are still words; two run together look a little odd.
 */
export const joiningDifficulty: DifficultyPart[] = [
  2.9,
  R.use(factors.stillAWord, { ifWord: 0.3, ifNotAWord: -0.2 }),
];
