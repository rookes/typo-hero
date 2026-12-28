/**
 * A made-up language and pack for the lab's tests, with one of everything a pack can have: a
 * measure and a factor of its own, a rule rated on its own, a rating with a function in it, and
 * a house style. The tests take their exact numbers from here, so tuning a real pack breaks none.
 */
import {
  API_VERSION,
  chars,
  createLexicon,
  defineFactor,
  defineGamePack,
  defineLanguage,
  defineMeasure,
  defineRule,
  defineStandard,
  type KindMix,
  R,
} from "@typo-hero/core";
import { openStory } from "./story";

const FREQUENCIES = { the: 90, a: 60, fox: 9, gray: 5, grey: 5, saw: 8, two: 7, owls: 2, near: 4 };

const language = defineLanguage({
  apiVersion: API_VERSION,
  id: "made-up",
  name: "Made up",
  code: "en",
  loadLexicon: async () =>
    createLexicon({
      words: Object.keys(FREQUENCIES).map((word) => [word, []] as const),
      freq: FREQUENCIES,
    }),
  loadMeasures: () => [
    defineMeasure<number>({
      id: "word-size",
      role: "size",
      about: "How much longer one text is than the other. It knows no word with a z.",
      encode: (text) => (text.includes("z") ? null : chars(text).length),
      compare: (a, b) => Math.min(1, Math.abs(a - b) / 4),
    }),
  ],
});

/** Adds `each` for every character written. */
export const written = defineFactor({
  id: "written",
  about: "How many characters the typo writes.",
  reads: "count",
  formula: "count * each",
  settings: { each: { value: 0.3, min: 0, max: 1, step: 0.1, about: "Added for each one." } },
  read: ({ replacement }) => chars(replacement).length,
  rate: (count, { each }) => ({ why: "characters written", amount: count * each! }),
});

const mix: KindMix = { swapped: 50, dropped: 30, doubled: 20 };

export const madeUp = defineGamePack({
  apiVersion: API_VERSION,
  id: "made-up",
  name: "Made up",
  language,
  kinds: [
    { id: "swapped", label: "Swapped letters", difficulty: [2, R.use(written)] },
    { id: "dropped", label: "Dropped words", difficulty: [4, () => 0.25] },
    { id: "doubled", label: "Doubled words", difficulty: 1 },
  ],
  levelMix: [mix, mix, mix, mix, mix],
  reading: { unit: "words", easy: 2, hard: 5 },
  density: { fewestLetters: 5 },
  factors: [written],
  rules: [
    defineRule({
      id: "swap",
      kind: "swapped",
      about: "Swaps two neighboring letters.",
      where: R.eachChar({ is: { letter: true } }),
      change: R.transpose(),
    }),
    defineRule({
      id: "other-spelling",
      kind: "swapped",
      about: "Writes gray as grey.",
      where: R.text(["gray"]),
      change: R.replace([["gray", "grey"]]),
      difficulty: 3.5,
    }),
    defineRule({
      id: "drop",
      kind: "dropped",
      about: "Leaves out a small word.",
      where: R.tokens({ is: ["the", "a"] }),
      change: R.drop(),
    }),
    defineRule({
      id: "double",
      kind: "doubled",
      about: "Writes a small word twice.",
      where: R.tokens({ is: ["the", "a"] }),
      change: (t) => [
        { start: t.end, end: t.end, replacement: ` ${t.text}`, note: `${t.text} doubled` },
      ],
    }),
  ],
});

/** A style in which both spellings are right. */
export const eitherSpelling = defineStandard({
  apiVersion: API_VERSION,
  id: "either",
  name: "Either spelling",
  language: "made-up",
  about: "Takes gray and grey.",
  accept: [["gray", "grey"]],
});

const LINES = ["the gray fox saw two owls", "a fox saw the owls", "two owls near the fox"];
const time = (s: number) =>
  `00:${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}.000`;

/** Thirty lines, two seconds each. */
export const madeUpStory = (
  standard: typeof eitherSpelling | null = null,
  pack = madeUp,
  names: readonly string[] = [],
) =>
  openStory(pack, standard, {
    id: "made-up",
    title: "Made up",
    language: "en",
    media: { kind: "none" },
    format: "vtt",
    names,
    subtitles: async () =>
      `WEBVTT\n\n${Array.from({ length: 30 }, (_, i) => `${time(i * 2)} --> ${time(i * 2 + 2)}\n${LINES[i % 3]}`).join("\n\n")}\n`,
  });
