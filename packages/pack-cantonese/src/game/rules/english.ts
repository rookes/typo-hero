/**
 * Slips in English words, which Cantonese subtitles often hold (OK, Doraemon, BB): a letter
 * left out, typed twice, or swapped with its neighbour.
 */
import { type DifficultyPart, defineRule, factors, R, type Rule } from "@typo-hero/core";

/** Letters of the English alphabet, in either case. */
const LATIN = (ch: string) => /^[a-z]$/i.test(ch);

export const englishSwap: Rule = defineRule({
  id: "english-swap",
  kind: "english",
  about: "Types two letters of an English word the wrong way round, such as 'Doraemno'.",
  where: R.eachChar({ is: LATIN }),
  when: R.inWord({ minLength: 3 }),
  change: R.transpose(),
  examples: { 叮噹叫Doraemon: ["叮噹叫Doraemno"] },
  never: ["OK啦"],
});

export const englishDrop: Rule = defineRule({
  id: "english-drop",
  kind: "english",
  about: "Leaves a letter out of an English word, such as 'Doramon'.",
  where: R.eachChar({ is: LATIN }),
  when: R.inWord({ minLength: 4 }),
  change: R.drop(),
  examples: { 叮噹叫Doraemon: ["叮噹叫Doramon"] },
  never: ["OK啦"],
});

export const englishDouble: Rule = defineRule({
  id: "english-double",
  kind: "english",
  about: "Types a letter of an English word twice, such as 'Doraemmon'.",
  where: R.eachChar({ is: LATIN }),
  when: R.inWord({ minLength: 3 }),
  change: R.double(),
  weight: 0.5,
  examples: { 叮噹叫Doraemon: ["叮噹叫Doraemmon"] },
});

export const englishRules = [englishSwap, englishDrop, englishDouble];

/** How hard an English slip is to spot: Latin letters stand out among characters. */
export const englishDifficulty: DifficultyPart[] = [
  1.8,
  R.use(factors.stillAWord, { ifWord: 0.5, ifNotAWord: -0.3 }),
  R.use(factors.wordEdge, { atFirstLetter: -0.5, atLastLetter: -0.25 }),
];
