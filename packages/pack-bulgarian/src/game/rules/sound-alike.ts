/**
 * Sound-alikes: a word written as another that sounds like it, or by ear, with the letters
 * that blur or harden in speech. The sound measure judges how a spelling sounds, so the
 * rules only say which letters people trade.
 */
import {
  defineRule,
  type DifficultyPart,
  factors,
  type LineView,
  R,
  type Rule,
  type RuleContext,
} from "@typo-hero/core";
import { BLURRED_PAIRS, SPELLED_TWO_WAYS, VOICE_PAIRS, VOICELESS } from "../../language/letters";
import { CONFUSED } from "../data";

type ChangeFn = Rule["change"];

/** Misspellings counted in real subtitles: what people do write, not what a rule guesses. */
export const realMisspelling: Rule = defineRule({
  id: "real-misspelling",
  kind: "sound-alike",
  about: "Misspells a word the way people often do, such as 'каде' for 'къде'.",
  where: R.tokens({ words: true }),
  change: R.misspelled(),
  weight: 2,
  examples: { "Къде е той?": ["Каде е той?"], "Всъщност да.": ["Всъшност да."] },
});

export const sameSound: Rule = defineRule({
  id: "same-sound",
  kind: "sound-alike",
  about:
    "Swaps a word for a common one that sounds the same or nearly, such as 'страна' for 'странна'.",
  where: R.tokens({ words: true }),
  // "и" and "ѝ" have a grammar rule of their own.
  when: (t) => t.end - t.start > 1,
  change: R.believable(R.similarWords({ by: { sound: 0.2 }, limit: 3 }), { maxGap: 0.45 }),
  examples: {
    "Странна жена.": ["Страна жена."],
    "Ти си под стола.": ["Ти си пот стола."],
    "Той се обиди.": ["Той се обеди."],
  },
});

export const confusedWords: Rule = defineRule({
  id: "confused-words",
  kind: "sound-alike",
  about: "Swaps a word for one that is often confused with it, such as 'който' for 'които'.",
  where: R.tokens({ is: CONFUSED.flat(), ignoreCase: true }),
  change: R.swapWithin(CONFUSED, { ignoreCase: true }),
  // Words like "не" and "се" are in nearly every line, so they would crowd out the rest.
  weight: 0.4,
  examples: {
    "Хората, които знам": ["Хората, който знам"],
    "Моите деца": ["Мойте деца"],
  },
});

/**
 * The furthest a word may move when one of its letters is written by ear, on the sound
 * measure times the word's length: a vowel blurs only where the stress is known to be elsewhere.
 */
const BLUR = 0.42;
/** The same for letters that make no difference anyone could hear. */
const UNHEARD = 0.15;

/** Keeps the changes to a word that hardly change its sound. */
const heardAs =
  (change: ChangeFn, most: number): ChangeFn =>
  (t, line, ctx) =>
    change(t, line, ctx).filter((s) => moved(t.start, t.end, s, line, ctx) <= most);

function moved(
  start: number,
  end: number,
  s: { replacement: string; start?: number; end?: number },
  line: LineView,
  ctx: RuleContext,
): number {
  const token = line.tokenAt(start);
  if (!token) return Infinity;
  const [from, to] = [s.start ?? start, s.end ?? end];
  const now =
    line.chars.slice(token.start, from).join("") +
    s.replacement +
    line.chars.slice(to, token.end).join("");
  return ctx.measures.distance("sound", token.text, now) * (token.end - token.start);
}

/** Trades a letter for its partner in a list of pairs. */
const trade =
  (pairs: readonly (readonly [string, string])[]): ChangeFn =>
  (t) =>
    pairs.flatMap(([a, b]) => {
      const ch = t.text.toLowerCase();
      const other = ch === a ? b : ch === b ? a : null;
      const replacement = other && R.matchCase(t.text, other);
      return replacement ? [{ replacement, note: `${t.text} written as ${replacement}` }] : [];
    });

export const blurredVowel: Rule = defineRule({
  id: "blurred-vowel",
  kind: "sound-alike",
  about: "Writes a vowel away from the stress as it sounds, such as 'утивам' for 'отивам'.",
  where: R.eachChar({ is: BLURRED_PAIRS.flat() }),
  // Every schoolchild knows the ending -а, so nobody writes ъ there.
  when: (t, line, ctx) =>
    R.inWord({ minLength: 5 })(t, line, ctx) && !(t.text === "а" && !/\p{L}/u.test(t.after ?? "")),
  change: heardAs(trade(BLURRED_PAIRS), BLUR),
  weight: 0.15,
  examples: { "Аз отивам там.": ["Аз утивам там."], обичам: ["убичам"] },
  // The stress is on о, so nobody hears у.
  never: { "Много хора": ["Мнуго хора"], хубаво: ["хобаво"], жената: ["женатъ"] },
});

/**
 * A consonant's partner, where that is the one people hear: the voiceless one ends a word or
 * comes before another voiceless one, and the voiced one comes before a voiced one.
 */
const asVoiced: ChangeFn = (t, line, ctx) => {
  const next = t.after?.toLowerCase() ?? "";
  const voiced = VOICE_PAIRS.some(([voicedOne]) => voicedOne === next);
  const voiceless = !/\p{L}/u.test(next) || VOICELESS.includes(next);
  return trade(VOICE_PAIRS)(t, line, ctx).filter(({ replacement }) =>
    VOICELESS.includes(replacement.toLowerCase()) ? voiceless : voiced,
  );
};

export const voicedPartner: Rule = defineRule({
  id: "voiced-partner",
  kind: "sound-alike",
  about: "Writes a consonant that hardens or softens as it sounds, such as 'грат' for 'град'.",
  where: R.eachChar({ is: VOICE_PAIRS.flat() }),
  when: R.inWord({ minLength: 4 }),
  change: heardAs(asVoiced, UNHEARD),
  weight: 0.4,
  examples: {
    "Моят град": ["Моят грат"],
    "Голяма сграда": ["Голяма зграда"],
    "Без разказ": ["Без расказ", "Без разкас"],
  },
  // Nobody hears a д at the end of a word, so nobody writes one there for a т.
  never: { "Моята вода": ["Моята вота"], "Малко зает": ["Малко заед"] },
});

export const doubleLetter: Rule = defineRule({
  id: "double-letter",
  kind: "sound-alike",
  about: "Leaves out one of a double 'н' or 'т', such as 'страста' for 'страстта'.",
  where: R.eachChar({ is: "нтд" }),
  when: (t) => t.after === t.text,
  change: R.drop(),
  weight: 2,
  examples: { "Ранна пролет": ["Рана пролет"], "Смъртта дойде.": ["Смърта дойде."] },
  never: ["Рана"],
});

export const extraLetter: Rule = defineRule({
  id: "extra-letter",
  kind: "sound-alike",
  about: "Doubles the 'н' in words such as 'особено', on the model of 'съвременно'.",
  where: R.eachChar({ is: "н" }),
  when: (t, line) => {
    const word = line.tokenAt(t.start);
    if (!word || word.end - word.start < 6) return false;
    const rest = line.chars.slice(t.end, word.end).join("");
    return t.before === "е" && /^(а|о|и|ия|ият|ата|ото|ите)$/.test(rest);
  },
  change: R.double(),
  examples: { "Това е особено важно.": ["Това е особенно важно."] },
  never: ["Жена", "Съвременно"],
});

/** Nobody says the т in "честно", so some leave it out and others put one into "ужасно". */
export const silentLetter: Rule = defineRule({
  id: "silent-letter",
  kind: "sound-alike",
  about:
    "Leaves out a silent 'т' or 'д', or adds one: 'чесно' for 'честно', 'ужастно' for 'ужасно'.",
  where: R.eachChar({ is: "стд" }),
  when: R.inWord({ minLength: 5 }),
  change: (t) => {
    if (t.text === "с")
      return t.after === "н" ? [{ replacement: "ст", note: "a silent т added" }] : [];
    const silent = /[сз]/.test(t.before ?? "") && /[нлск]/.test(t.after ?? "");
    return silent ? [{ replacement: "", note: `the silent ${t.text} left out` }] : [];
  },
  examples: {
    "Много честно.": ["Много чесно."],
    "Щастлив празник": ["Щаслив празник"],
    "Беше ужасно.": ["Беше ужастно."],
  },
  never: ["Сняг", "Стена"],
});

export const spelledOut: Rule = defineRule({
  id: "spelled-out",
  kind: "sound-alike",
  about: "Writes a sound with other letters, such as 'шофйор' for 'шофьор'.",
  where: R.eachChar({ is: SPELLED_TWO_WAYS.map(([right]) => right[0]!) }),
  when: R.inWord({ minLength: 4 }),
  change: (t) =>
    SPELLED_TWO_WAYS.filter(
      ([right]) => right === (t.text + (t.after ?? "")).slice(0, right.length),
    ).map(([right, wrong]) => ({
      end: t.start + right.length,
      replacement: wrong,
      note: `${right} written as ${wrong}`,
    })),
  weight: 0.5,
  examples: { "Моят шофьор": ["Моят шофйор"], "Нова къща": ["Нова къшта"] },
  never: ["Хубава шапка"],
});

export const soundAlikeRules = [
  realMisspelling,
  confusedWords,
  sameSound,
  doubleLetter,
  extraLetter,
  silentLetter,
  voicedPartner,
  blurredVowel,
  spelledOut,
];

/** How hard a sound-alike is to spot: a real word that sounds just the same is the hardest. */
export const soundAlikeDifficulty: DifficultyPart[] = [
  2.8,
  R.use(factors.stillAWord, { ifWord: 0.4, ifNotAWord: -0.2 }),
  R.use(factors.looksAlike, { maxAmount: 0.8, neutralDistance: 0.2 }),
  R.use(factors.soundsAlike, { maxAmount: 0.6, neutralDistance: 0.12 }),
];
