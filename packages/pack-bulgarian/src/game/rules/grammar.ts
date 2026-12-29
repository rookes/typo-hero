/**
 * Grammar slips: the forms Bulgarians are taught to tell apart and still mix up in writing,
 * because they sound the same or because speech no longer uses one of them.
 */
import { defineRule, type DifficultyPart, factors, R, type Rule } from "@typo-hero/core";
import { COUNTING, PREPOSITIONS, WHO } from "../data";

/**
 * Masculine words take a full article (учителят) as the subject and a short one (учителя)
 * elsewhere. Both are said the same, so this is the best-known mistake there is. Which form
 * is right depends on the sentence, so a rule trusts the line and swaps what it finds.
 */
export const shortArticle: Rule = defineRule({
  id: "short-article",
  kind: "grammar",
  about: "Gives a subject the short article, such as 'учителя' for 'учителят'.",
  where: R.tokens({ words: true }),
  when: (t, line) => line.lexicon.hasTag(t.text.toLowerCase(), "full-article"),
  change: (t) => {
    const short = t.text.slice(0, -1).replace(/ъ$/, "а").replace(/Ъ$/, "А");
    return [{ replacement: short, note: `${t.text} written as ${short}` }];
  },
  examples: {
    "Учителят дойде.": ["Учителя дойде."],
    "Градът е голям.": ["Града е голям."],
    "Старият кон": ["Стария кон"],
  },
  // "Правят" and "стоят" are verbs that only look like articles.
  never: ["Те правят това.", "Всички стоят."],
});

export const fullArticle: Rule = defineRule({
  id: "full-article",
  kind: "grammar",
  about: "Gives a word the full article where the short one is right: 'в градът' for 'в града'.",
  where: R.tokens({ words: true }),
  when: (t, line) => {
    // A capital may make it a name: "Кира" is not the word for a hoe.
    if (!line.lexicon.hasTag(t.text, "short-article")) return false;
    // After a number it is the counted form: два стола.
    const before = line.tokens.filter((token) => token.end <= t.start).at(-1);
    const word = before?.text.toLowerCase() ?? "";
    return !COUNTING.includes(word) && !/\d/.test(word);
  },
  change: (t) => {
    const full = /а$/.test(t.text) ? `${t.text.slice(0, -1)}ът` : `${t.text}т`;
    return [{ replacement: full, note: `${t.text} written as ${full}` }];
  },
  // People reach for the short form far more often.
  weight: 0.5,
  examples: { "Живея в града.": ["Живея в градът."], "Видях учителя.": ["Видях учителят."] },
  never: ["Купих два стола.", "Имам 5 лева.", "Това е хубава кола."],
});

export const preposition: Rule = defineRule({
  id: "preposition",
  kind: "grammar",
  about: "Writes 'в' for 'във' or 'с' for 'със', or the other way round.",
  where: R.tokens({ is: PREPOSITIONS.flat(), ignoreCase: true }),
  change: R.swapWithin(PREPOSITIONS, { ignoreCase: true }),
  examples: {
    "Живея във Варна.": ["Живея в Варна."],
    "Със сестра ми": ["С сестра ми"],
    "Чай с мляко": ["Чай със мляко"],
  },
});

/** "Ѝ" means "her", and its accent is all that tells it from "и", which means "and". */
export const herAccent: Rule = defineRule({
  id: "her-accent",
  kind: "grammar",
  about: "Writes 'и' or 'й' for 'ѝ' (her).",
  where: R.tokens({ is: ["ѝ"], ignoreCase: true }),
  change: (t) => [
    { replacement: R.matchCase(t.text, "и"), note: "ѝ written as и" },
    { replacement: R.matchCase(t.text, "й"), note: "ѝ written as й", weight: 0.7 },
  ],
  examples: { "Дай ѝ го.": ["Дай и го.", "Дай й го."] },
  never: ["Аз и ти"],
});

export const whoForWhom: Rule = defineRule({
  id: "who-for-whom",
  kind: "grammar",
  about: "Writes 'кой' for 'кого' (whom), and the same in words such as 'когото'.",
  where: R.tokens({ is: Object.keys(WHO), ignoreCase: true }),
  change: (t) => {
    const subject = R.matchCase(t.text, WHO[t.text.toLowerCase()]!);
    return [{ replacement: subject, note: `${t.text} written as ${subject}` }];
  },
  examples: { "Кого търсиш?": ["Кой търсиш?"], "Не видях никого.": ["Не видях никой."] },
  never: ["Кой е там?"],
});

/** Verbs in -им and -ем gain an -е in speech, on the model of "имаме". */
export const weEnding: Rule = defineRule({
  id: "we-ending",
  kind: "grammar",
  about: "Adds '-е' to a verb's 'we' form, such as 'правиме' for 'правим'.",
  where: R.tokens({ words: true }),
  when: (t, line) => line.lexicon.hasTag(t.text.toLowerCase(), "we"),
  change: (t) => [{ start: t.end, replacement: "е", note: `${t.text} written as ${t.text}е` }],
  examples: { "Какво правим?": ["Какво правиме?"], "Ще ходим там.": ["Ще ходиме там."] },
  never: ["Нямаме време."],
});

export const grammarRules = [
  shortArticle,
  fullArticle,
  preposition,
  herAccent,
  whoForWhom,
  weEnding,
];

/**
 * How hard a grammar slip is to spot. The forms sound alike and are all real words, so they
 * read smoothly: these are the pack's hardest typos, except -ме, which looks odd at once.
 */
export const grammarDifficulty: DifficultyPart[] = [
  3.2,
  R.use(factors.stillAWord, { ifWord: 0.3, ifNotAWord: -0.8 }),
  R.use(factors.looksAlike, { maxAmount: 0.6, neutralDistance: 0.35 }),
];
