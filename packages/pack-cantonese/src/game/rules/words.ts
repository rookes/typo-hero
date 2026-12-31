/**
 * Whole words left out or added. Readers' eyes fill in small words, so these are among the
 * hardest typos to see. Words are the dictionary's: a character inside a longer word, such
 * as 先 in 先生, is never dropped on its own, and nothing is added inside a word.
 */
import { chars, type DifficultyPart, defineRule, factors, R, type Rule } from "@typo-hero/core";
import { ADVERBS, ASPECT, AWKWARD_VERBS, COUNTERS, DOUBLED, DROPPABLE, PARTICLES } from "../data";

export const droppedWord: Rule = defineRule({
  id: "dropped-word",
  kind: "dropped",
  about: "Leaves out a small word, such as 嘅, 啲, 都 or 咗.",
  where: R.tokens({ is: DROPPABLE }),
  // A particle that ends a clause (係我嘅) is never dropped: speakers are often so vague about
  // them that nobody could say one is missing.
  when: (t, line) =>
    !line.clauseEndsAt(t.end) || !(PARTICLES.includes(t.text) || line.clauseStartsAt(t.start)),
  change: R.drop(),
  weight: 0.8,
  examples: { 我都想去: ["我想去"], 佢走咗喇: ["佢走喇"], 我嘅書: ["我書"] },
  never: { 先生好: ["生好"], 都: [""], 係我嘅: ["係我"], "係我嘅，走啦": ["係我，走啦"] },
});

export const droppedMeasure: Rule = defineRule({
  id: "dropped-measure",
  kind: "dropped",
  about: "Leaves out a measure word after a number or pointer, such as 隻 in 三隻貓.",
  where: R.eachChar({ is: { tag: "measure", han: true }, after: COUNTERS, before: { han: true } }),
  change: R.drop(),
  weight: 0.5,
  examples: { 三隻貓: ["三貓"] },
});

/** A verb word the dictionary knows, where a marker could follow. */
const verbs = R.tokens({ tag: "verb" });
const markable = (t: { text: string; after?: string }) =>
  !AWKWARD_VERBS.includes(t.text) && !ASPECT.includes(t.after ?? "") && !!t.after;

/** A final particle, or a word that ends in one (𠺢啦). 嘅 also joins words, so it is no other. */
const endsClause = (word: string) => PARTICLES.includes(chars(word).at(-1)!) && word !== "嘅";

export const addedCollocate: Rule = defineRule({
  id: "added-collocate",
  kind: "added",
  about:
    "Adds a short word that often goes with the one beside it, such as 淨 before 係, or 咪 after it.",
  where: R.gaps({ at: "word-edge" }),
  change: R.collocates({
    // Particles are left alone where a clause ends, as when words are dropped. 唔 has a rule of
    // its own (see ./careless.ts).
    not: (word, t, line) =>
      word === "唔" ||
      chars(word).length > 2 ||
      endsClause(word) ||
      (word === "嘅" && line.clauseEndsAt(t.end)),
  }),
  examples: {
    佢係學生: ["佢係咪學生"],
    我為佢做: ["我因為佢做"],
    係為佢做: ["係因為佢做"],
  },
  never: { 我哋去: ["我唔哋去"], 係我: ["係我嘅", "係我啦"] },
});

export const addedAspect: Rule = defineRule({
  id: "added-aspect",
  kind: "added",
  about: "Adds an aspect marker after a verb, such as 咗 in 去咗.",
  where: verbs,
  when: (t) => markable(t),
  change: (t) =>
    ASPECT.map((m) => ({
      ...{ start: t.end, end: t.end, replacement: m, note: `${m} added` },
      keeps: { from: t.start, to: t.end },
    })),
  weight: 0.3,
  examples: { 我聽日去學校: ["我聽日去咗學校"] },
  never: ["我係學生"],
});

export const addedAdverb: Rule = defineRule({
  id: "added-adverb",
  kind: "added",
  about: "Adds a short adverb between a pronoun and its verb, such as 都 in 我都去.",
  where: verbs,
  when: (t, line) =>
    !!line.tokenAt(t.start - 1)?.tags.has("pronoun") && !AWKWARD_VERBS.includes(t.text),
  change: (t) =>
    ADVERBS.map((a) => ({
      ...{ start: t.start, end: t.start, replacement: a, note: `${a} added` },
      keeps: { from: t.start, to: t.end },
    })),
  weight: 0.3,
  examples: { 我去: ["我都去", "我就去"] },
});

export const doubledWord: Rule = defineRule({
  id: "doubled-word",
  kind: "added",
  about: "Types a small word twice, such as 我我.",
  where: R.tokens({ is: DOUBLED }),
  change: R.double(),
  weight: 0.5,
  // A doubled character stands out more than a missing or added one.
  difficulty: [2, R.use(factors.acrossLineBreak, { amount: 1 })],
  examples: { 我想去: ["我我想去"] },
  never: ["我哋"],
});

export const wordRules = [
  droppedWord,
  droppedMeasure,
  // First, since it knows how well a marker or adverb fits where it is added.
  addedCollocate,
  addedAspect,
  addedAdverb,
  doubledWord,
];

/**
 * How hard a dropped word is to spot: among the hardest, since there is nothing wrong to see. Only
 * the sound tells, and readers' eyes fill the gap, most of all for common words.
 */
export const droppedDifficulty: DifficultyPart[] = [
  3.7,
  R.use(factors.commonWord, { maxAmount: 0.5, topRanks: 20 }),
];

/**
 * How hard an added word is to spot: harder across a line break, and where it goes with the
 * words on both sides. 因 is easy to miss in 係因為佢, since 係因為 is a pair readers know, and
 * less so in 我因為佢.
 */
export const addedDifficulty: DifficultyPart[] = [
  2.8,
  R.use(factors.fitsBothSides, { ifOneSide: -0.5, ifBoth: 0.7 }),
  R.use(factors.acrossLineBreak, { amount: 1 }),
];
