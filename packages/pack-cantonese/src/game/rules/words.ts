/**
 * Whole words left out or added. Readers' eyes fill in small words, so these are among the
 * hardest typos to see. Words are the dictionary's: a character inside a longer word, such
 * as 先 in 先生, is never dropped on its own, and nothing is added inside a word.
 */
import { type DifficultyPart, defineRule, factors, R, type Rule } from "@typo-hero/core";
import { ADVERBS, ASPECT, AWKWARD_VERBS, COUNTERS, DOUBLED, DROPPABLE, PARTICLES } from "../data";

export const droppedParticle: Rule = defineRule({
  id: "dropped-particle",
  kind: "dropped",
  about: "Leaves out the particle that ends a sentence, such as 喇 or 㗎.",
  where: R.tokens({ is: PARTICLES }),
  when: (t, line) => line.clauseEndsAt(t.end) && !line.clauseStartsAt(t.start),
  change: R.drop(),
  examples: { 佢嚟咗喇: ["佢嚟咗"], "係㗎，我知。": ["係，我知。"] },
  never: ["喇", "呢個好"],
});

export const droppedWord: Rule = defineRule({
  id: "dropped-word",
  kind: "dropped",
  about: "Leaves out a small word, such as 嘅, 啲, 都 or 咗.",
  where: R.tokens({ is: DROPPABLE }),
  when: (t, line) => !(line.clauseStartsAt(t.start) && line.clauseEndsAt(t.end)),
  change: R.drop(),
  weight: 0.8,
  examples: { 我都想去: ["我想去"], 佢走咗喇: ["佢走喇"] },
  never: ["先生好", "都"],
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

export const addedAspect: Rule = defineRule({
  id: "added-aspect",
  kind: "added",
  about: "Adds an aspect marker after a verb, such as 咗 in 去咗.",
  where: verbs,
  when: (t) => markable(t),
  change: (t) =>
    ASPECT.map((m) => ({ start: t.end, end: t.end, replacement: m, note: `${m} added` })),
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
    ADVERBS.map((a) => ({ start: t.start, end: t.start, replacement: a, note: `${a} added` })),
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
  droppedParticle,
  droppedWord,
  droppedMeasure,
  addedAspect,
  addedAdverb,
  doubledWord,
];

/** How hard a dropped word is to spot: readers' eyes fill the gap, most of all for common ones. */
export const droppedDifficulty: DifficultyPart[] = [
  3.2,
  R.use(factors.commonWord, { maxAmount: 0.5, topRanks: 20 }),
];

/** How hard an added word is to spot: harder across a line break. */
export const addedDifficulty: DifficultyPart[] = [
  2.8,
  R.use(factors.acrossLineBreak, { amount: 1 }),
];
