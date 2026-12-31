/**
 * Careless slips: a small word written as another used in the same places, one number as another,
 * or 唔 put in or left out. They neither look nor sound like the right words, but the line still
 * reads well, so only someone who listens can tell.
 */
import {
  chars,
  type DifficultyPart,
  defineRule,
  factors,
  type Lexicon,
  type LineView,
  R,
  type Rule,
  type Target,
} from "@typo-hero/core";
import { SMALL_WORD } from "../../language/lexicon";
import { COUNTERS, PARTICLES } from "../data";
import { digitSlips, NUMBER } from "../numbers";

/** How naturally the line must still read after a slip, from 0 to 1 (see `R.reads`). */
const STILL_READS = 0.6;
/** 唔 is easy to imagine, so the line may read less well with it. */
const WITH_NOT = 0.5;
/**
 * Speech swallows 唔, so it is left out whether or not the line still reads well, as in 有少錢 for
 * 有唔少錢. Only what nobody ever says is no use (該晒 for 唔該晒).
 */
const WITHOUT_NOT = 0.02;

/** The line still reads well, so only someone who listens can tell; better still, harder still. */
const READS = R.use(factors.readsNaturally, { ifOddly: -0.6, ifWell: 0.5 });

/** The meaning turns round, and the line reads well either way. */
const NEGATION: DifficultyPart[] = [
  3.1,
  R.use(factors.readsNaturally, { ifOddly: -0.4, ifWell: 0.2 }),
];

/** 係唔係, 識唔識得: a question that needs both of its halves. */
const isHalfOfQuestion = (t: Target, line: LineView) => {
  const { chars: c } = line;
  return c[t.end] === "唔" || (c[t.start - 1] === "唔" && c[t.start - 2] === c[t.start]);
};

const endsInParticle = (word: string) => PARTICLES.includes(chars(word).at(-1)!);
const isCounter = (word: string) => chars(word).length === 1 && COUNTERS.includes(word);

/**
 * A slip of the mind lands on a word of the same sort: both share a part of speech, and are as long
 * or hold one another (我, 我哋). 我 and 今日 are used alike too, but nobody mixes them up.
 */
export function sameSort(word: string, was: string, lexicon: Lexicon): boolean {
  if (endsInParticle(word) || isCounter(word)) return false;
  const [own, other] = [lexicon.tagsOf(was), lexicon.tagsOf(word)];
  const shared = PARTS_OF_SPEECH.some((tag) => own.has(tag) && other.has(tag));
  const asLong = chars(word).length === chars(was).length;
  return shared && (asLong || word.includes(was) || was.includes(word));
}

/** The dictionary's parts of speech. */
const PARTS_OF_SPEECH = [
  ...["verb", "noun", "adjective", "adverb", "pronoun", "conjunction", "preposition"],
  "measure",
];

export const swappedWord: Rule = defineRule({
  id: "swapped-word",
  kind: "careless",
  about: "Writes a common word as another used in the same places, such as 不過 for 但係.",
  where: R.tokens({ words: true }),
  when: (t, line) => !isHalfOfQuestion(t, line) && !endsInParticle(t.text) && !isCounter(t.text),
  // Both are words people often say, which readers take in at a glance.
  change: R.readsWell(
    R.usedAlike({ minSaid: 200, not: (word, was, lex) => !sameSort(word, was, lex) }),
    {
      min: STILL_READS,
    },
  ),
  // The ear catches it, since the two sound unlike, and two characters give the eye more to see.
  difficulty: [2.9, READS, R.use(factors.biggerChange)],
  examples: { 但係我哋去: ["不過我哋去"], 你會去: ["你要去"] },
  never: { 你會唔會去: ["你要唔會去", "你會唔要去"] },
});

/** Whether a word may be written as one a character longer or shorter. */
const mayGrow = (t: Target, line: LineView) =>
  !isHalfOfQuestion(t, line) && !endsInParticle(t.text);

export const longerWord: Rule = defineRule({
  id: "longer-word",
  kind: "careless",
  about: "Writes a word as a longer one that holds it, such as 亦都 for 都.",
  where: R.tokens({ words: true }),
  when: mayGrow,
  change: R.readsWell(
    // One made with a small word that stands on its own (都 in 都會) has a word added.
    (t, line, ctx) =>
      LONGER(t, line, ctx).filter(
        ({ replacement: ch }) => !line.lexicon.hasTag(ch, SMALL_WORD) && !endsInParticle(ch),
      ),
    { min: 0.72 },
  ),
  weight: 0.5,
  difficulty: [2.7, READS],
  examples: { 我都想去: ["我亦都想去"] },
});
const LONGER = R.longer({ minSaid: 150 });

export const shorterWord: Rule = defineRule({
  id: "shorter-word",
  kind: "careless",
  about: "Writes a word as a shorter one it holds, such as 我 for 我哋.",
  where: R.tokens({ words: true }),
  when: mayGrow,
  change: R.readsWell(
    // 唔 has a rule of its own, below.
    (t, line, ctx) => R.shorter()(t, line, ctx).filter((s) => line.chars[s.start!] !== "唔"),
    { min: STILL_READS },
  ),
  weight: 0.5,
  difficulty: [2.9, READS],
  examples: { 佢哋都想去: ["佢都想去"] },
});

/** The numbers of a line that stand on their own, not inside a word such as 三文治. */
function numbers(line: LineView): Target[] {
  const text = line.chars.join("");
  return [...text.matchAll(NUMBER)].map((match) => {
    const start = chars(text.slice(0, match.index)).length;
    const end = start + chars(match[0]).length;
    return { start, end, text: match[0], before: line.chars[start - 1], after: line.chars[end] };
  });
}

export const swappedNumber: Rule = defineRule({
  id: "swapped-number",
  kind: "careless",
  about: "Writes a number with one digit wrong, such as 三十四 for 三十二.",
  where: numbers,
  change: (t, line) => {
    const before = line.chars.slice(0, t.start).join("");
    const counts = !!t.after && line.lexicon.hasTag(t.after, "measure");
    // Part of a longer word (三文治, 七嘴八舌) is no number, unless the word counts (星期三, 一個).
    const last = line.tokenAt(t.end - 1);
    if (last && last.end > t.end + (counts ? 1 : 0)) return [];
    return digitSlips(t.text, { before, after: t.after ?? "", counts }).map(({ at, digit }) => ({
      ...{ start: t.start + at, end: t.start + at + 1, replacement: digit },
      note: `${chars(t.text)[at]} written as ${digit}`,
    }));
  },
  weight: 0.6,
  examples: { 我等咗三十二年: ["我等咗三十四年"], 聽日禮拜三: ["聽日禮拜四"] },
  never: { 我食三文治: ["我食四文治"], 十二月: ["十三月"] },
});

export const haveOrNot: Rule = defineRule({
  id: "have-or-not",
  kind: "careless",
  about: "Writes 有 as 冇, or 冇 as 有.",
  where: R.eachChar({ is: ["有", "冇"] }),
  // On its own, or in a word that has its opposite, such as 冇人 and 有人.
  when: (t, line) => {
    const token = line.tokenAt(t.start)!;
    const other = [...line.chars.slice(token.start, t.start), OPPOSITE[t.text]];
    other.push(...line.chars.slice(t.end, token.end));
    return t.after !== "冇" && (token.text === t.text || line.lexicon.has(other.join("")));
  },
  change: (t) => [{ replacement: OPPOSITE[t.text]!, note: `${t.text} written as its opposite` }],
  weight: 1.5,
  examples: { 我冇錢: ["我有錢"], 嗰度有人: ["嗰度冇人"] },
  never: { 你有冇錢: ["你冇冇錢", "你有有錢"], 有啲人: ["冇啲人"] },
});

const OPPOSITE: Record<string, string> = { 有: "冇", 冇: "有" };

export const negated: Rule = defineRule({
  id: "negated",
  kind: "careless",
  about: "Adds 唔 where people say it, such as 唔知 for 知, or 揾唔到 for 揾到.",
  where: R.tokens({ words: true }),
  when: (t, line) => !isHalfOfQuestion(t, line) && !(t.before && "唔冇未咪別".includes(t.before)),
  change: R.readsWell(
    // Before the word, or inside one that says how something turned out (揾到).
    (t) =>
      (chars(t.text).length === 2 ? [t.start, t.start + 1] : [t.start]).map((at) => ({
        ...{ start: at, end: at, replacement: "唔", note: "唔 added" },
      })),
    { min: WITH_NOT },
  ),
  difficulty: NEGATION,
  examples: { 佢係學生: ["佢唔係學生"], 我知點做: ["我唔知點做"], 我揾到你: ["我揾唔到你"] },
  never: { 你係唔係學生: ["你唔係唔係學生"], 我知咗: ["我唔知咗"] },
});

export const unNegated: Rule = defineRule({
  id: "un-negated",
  kind: "careless",
  about: "Leaves out 唔 where people still say what is left, such as 知 for 唔知.",
  where: R.eachChar({ is: ["唔"] }),
  // Not in 係唔係, a question that needs both of its halves.
  when: (t) => !!t.after && t.before !== t.after,
  change: R.readsWell(R.drop(), { min: WITHOUT_NOT, likely: false }),
  difficulty: NEGATION,
  examples: { 我唔知點做: ["我知點做"], 我揾唔到你: ["我揾到你"], 有唔少錢: ["有少錢"] },
  never: { 唔該晒: ["該晒"], 你係唔係學生: ["你係係學生"] },
});

export const carelessRules = [haveOrNot, swappedNumber, negated, unNegated, swappedWord];

/** These come last, so that a slip another rule also makes is that rule's. */
export const wordLengthRules = [longerWord, shorterWord];

/** What these rate, but for the rules with ratings of their own. */
export const carelessDifficulty: DifficultyPart[] = [3.2, READS];
