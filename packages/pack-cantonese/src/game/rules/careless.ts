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
import {
  ASPECT,
  COUNTERS,
  NEVER_NEGATED,
  PARTICLES,
  RESULTS,
  SMALL_WORDS,
  GRAMMAR_TAGS,
} from "../data";
import { saidClearly } from "../factors";
import { digitSlips, NUMBER } from "../numbers";

/** 係唔係, 識唔識得: a question that needs both of its halves. */
const isHalfOfQuestion = (t: Target, line: LineView) => {
  const { chars: c } = line;
  return c[t.end] === "唔" || (c[t.start - 1] === "唔" && c[t.start - 2] === c[t.start]);
};

const endsInParticle = (word: string) => PARTICLES.includes(chars(word).at(-1)!);
const isCounter = (word: string) => chars(word).length === 1 && COUNTERS.includes(word);

/**
 * How alike two words must be used to take each other's place. Little will do for the commonest
 * characters (係, 就, 會, 又, 有), which go with nearly everything. Two adverbs, pronouns or the like
 * need more. Any others need much, since a girl is no place (女仔, 地方), and so do words of
 * different lengths (我, 我哋).
 */
function alikeEnough(was: string, now: string, lexicon: Lexicon): number {
  if (SMALL_WORDS.includes(was) && SMALL_WORDS.includes(now)) return 0.04;
  const [own, other] = [lexicon.tagsOf(was), lexicon.tagsOf(now)];
  const both = GRAMMAR_TAGS.some((tag) => own.has(tag) && other.has(tag));
  return both && chars(was).length === chars(now).length ? 0.15 : 0.25;
}

/** How hard a careless slip is to spot: hard, since the line still reads well. */
const LINE_READS_WELL = 3.2;
/** Harder still where the new word goes with the words on both sides. */
const FITS = R.use(factors.fitsBothSides, { ifOneSide: -0.6, ifBoth: 0.7, fullFit: 0.4 });

export const swappedWord: Rule = defineRule({
  id: "swapped-word",
  kind: "careless",
  about: "Writes a common word as another used in the same places, such as 不過 for 但係.",
  where: R.tokens(),
  when: (t, line) => !isHalfOfQuestion(t, line) && !endsInParticle(t.text) && !isCounter(t.text),
  change: R.usedAlike({
    minAlike: alikeEnough,
    // Both are among the few hundred commonest words, which readers take in at a glance.
    minFreq: 300,
    limit: 8,
    not: (word) => endsInParticle(word) || isCounter(word),
  }),
  difficulty: [LINE_READS_WELL, FITS, R.use(saidClearly)],
  examples: { 但係我哋去: ["不過我哋去"], 你會去: ["你要去"] },
  never: { 你會唔會去: ["你要唔會去", "你會唔要去"] },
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

/** 唔 goes with what follows: they make a word, or often stand side by side. */
const takesNot = (word: string, line: LineView) =>
  !NEVER_NEGATED.includes(word) &&
  !word.startsWith("好") &&
  (line.lexicon.has(`唔${word}`) || line.lexicon.collocation("唔", word) > 0);

/** The verb of a word that says how it turned out, such as 揾 in 揾到, or null. */
function resultOf(word: string, line: LineView): string | null {
  const [verb, result, more] = chars(word);
  return result && !more && RESULTS.includes(result) && line.lexicon.hasTag(verb!, "verb")
    ? verb!
    : null;
}

export const negated: Rule = defineRule({
  id: "negated",
  kind: "careless",
  about: "Adds 唔 before a word that often follows it, such as 唔知 for 知, or inside 揾到.",
  where: R.tokens(),
  when: (t, line) =>
    (resultOf(t.text, line) != null ||
      (line.lexicon.hasTag(t.text, "verb") && takesNot(t.text, line))) &&
    !isHalfOfQuestion(t, line) &&
    !(t.before && "唔冇未咪別".includes(t.before)) &&
    !ASPECT.includes(t.after || " "),
  change: (t, line) => {
    const at = t.start + (resultOf(t.text, line) == null ? 0 : 1);
    return [
      {
        ...{ start: at, end: at, replacement: "唔", note: "唔 added" },
        keeps: { from: t.start, to: t.end },
      },
    ];
  },
  examples: { 佢係學生: ["佢唔係學生"], 我知點做: ["我唔知點做"], 我揾到你: ["我揾唔到你"] },
  never: { 你係唔係學生: ["你唔係唔係學生"], 我知咗: ["我唔知咗"] },
});

export const unNegated: Rule = defineRule({
  id: "un-negated",
  kind: "careless",
  about: "Leaves out 唔, such as 知 for 唔知.",
  where: R.eachChar({ is: ["唔"] }),
  when: (t, line) => {
    const token = line.tokenAt(t.start)!;
    if (token.start !== t.start || !t.after) return false;
    const next = token.end > t.end ? token : line.tokenAt(t.end);
    if (!next || t.before === t.after) return false;
    const word = line.chars.slice(t.end, next.end).join("");
    return line.lexicon.has(word) && takesNot(word, line);
  },
  change: R.drop(),
  examples: { 我唔知點做: ["我知點做"], 我揾唔到你: ["我揾到你"] },
  never: { 唔該晒: ["該晒"], 你係唔係學生: ["你係係學生"], 唔好走: ["好走"] },
});

export const carelessRules = [haveOrNot, swappedNumber, negated, unNegated, swappedWord];

/** What these rate, but for a swapped word, which has a rule of its own. */
export const carelessDifficulty: DifficultyPart[] = [LINE_READS_WELL, FITS];
