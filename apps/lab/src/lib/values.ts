/**
 * The pack's settings that are plain numbers: reading, typo density and Proof's segments. Each
 * is listed with its default and what it does, as the core's interfaces describe it.
 */
import {
  DENSITY,
  type GamePack,
  LEVEL_SHARE,
  MAX_PAUSE,
  MIN_PAUSE,
  MOST_LOAD,
  SEGMENTS,
  TYPO_SHARE,
} from "@typo-hero/core";

/** Numbers by name. Some settings are a few numbers, such as an easy and a hard end. */
export type Values = Record<string, number | number[]>;

/** The parts of a pack that hold such settings, by the pack's own field names. */
export type Field = "reading" | "density" | "segments";
export const FIELDS: readonly Field[] = ["reading", "density", "segments"];

export interface Spec {
  about: string;
  min: number;
  max: number;
  step: number;
  /** What each number is, for a setting with several. */
  names?: readonly string[];
}

const ENDS = ["easy", "hard"] as const;

export const SPECS: Record<Field, Record<string, Spec>> = {
  reading: {
    easy: {
      about: "The reading speed, in units a second, that adds nothing.",
      min: 0.5,
      max: 12,
      step: 0.1,
    },
    hard: {
      about: "The speed that adds all of most. Keep it above easy.",
      min: 1,
      max: 16,
      step: 0.1,
    },
    most: { about: "The most that speed adds to a typo's rating.", min: 0.1, max: 4, step: 0.1 },
    typoShare: {
      about: "How much of a typo's own rating above 1 counts beside its reading.",
      min: 0,
      max: 1,
      step: 0.05,
    },
    levelShare: {
      about: "How much of what the clip's words add to its rating is added to each typo's.",
      min: 0,
      max: 1,
      step: 0.05,
    },
    minPause: {
      about:
        "The shortest pause after a line, in seconds. A line needing under half of it gets none.",
      min: 0,
      max: 5,
      step: 0.5,
    },
    maxPause: { about: "The longest pause after a line, in seconds.", min: 0, max: 10, step: 0.5 },
  },
  density: {
    lettersPerTypo: { about: "About one typo per this many letters.", min: 5, max: 200, step: 1 },
    lettersPerExtraTypo: {
      about: "A line needs this many letters for each typo it holds.",
      min: 1,
      max: 40,
      step: 1,
    },
    fewestLetters: {
      about: "Lines with fewer letters never get a typo.",
      min: 1,
      max: 20,
      step: 1,
    },
    fewestToTopUp: {
      about: "Lines with fewer letters are passed over when a stage needs more typos.",
      min: 1,
      max: 30,
      step: 1,
    },
  },
  segments: {
    sizes: {
      about:
        "How much text a segment aims to hold, in typos' worth at density.lettersPerTypo. A scene takes them in an order of its own.",
      min: 0.4,
      max: 4,
      step: 0.1,
      names: ["first", "second", "third"],
    },
    ratings: {
      about: "The ratings a game's segments are spread over.",
      min: 1,
      max: 5,
      step: 0.1,
      names: ENDS,
    },
    crowd: {
      about: "Typos planted for each one density.lettersPerTypo gives.",
      min: 0.5,
      max: 8,
      step: 0.1,
      names: ENDS,
    },
    fewest: {
      about: "The fewest typos in a segment, where its lines have room.",
      min: 0,
      max: 6,
      step: 1,
    },
    mostInLine: { about: "The most typos in one line.", min: 1, max: 8, step: 1 },
    aim: {
      about: "How closely each typo keeps to the rating it should have. Smaller is closer.",
      min: 0.05,
      max: 2,
      step: 0.05,
    },
    beside: {
      about: "The chance that a typo goes right beside another.",
      min: 0,
      max: 1,
      step: 0.05,
    },
    near: { about: "How near that is, in characters.", min: 0, max: 8, step: 1 },
    start: { about: "What a segment's rating starts from.", min: -1, max: 3, step: 0.1 },
    typos: {
      about:
        "The mean rating of its typos that adds nothing, and the one that adds all of mostTypos.",
      min: 1,
      max: 5,
      step: 0.1,
      names: ENDS,
    },
    mostTypos: { about: "The most its typos add to its rating.", min: 0, max: 5, step: 0.1 },
    mostBeside: {
      about: "How much harder the hardest of some typos side by side is.",
      min: 0,
      max: 2,
      step: 0.1,
    },
    besideNear: {
      about: "The most characters between two typos for them to be side by side.",
      min: 0,
      max: 8,
      step: 1,
    },
    mostSpeed: {
      about:
        "The most that fast speech adds. It counts from halfway between reading.easy and reading.hard.",
      min: 0,
      max: 3,
      step: 0.1,
    },
    mostOverlap: {
      about: "What it adds that everything is said while someone else speaks.",
      min: 0,
      max: 3,
      step: 0.1,
    },
    length: {
      about:
        "How much text adds nothing, and how much adds all of mostLength, in typos' worth at density.lettersPerTypo.",
      min: 0,
      max: 6,
      step: 0.1,
      names: ENDS,
    },
    mostLength: { about: "The most that having much text adds.", min: 0, max: 3, step: 0.1 },
    mostRarity: { about: "The most that rare words add.", min: 0, max: 3, step: 0.1 },
    nameShare: {
      about: "How much the text of a name counts for in a segment's rating.",
      min: 0,
      max: 1,
      step: 0.05,
    },
  },
};

const READING = {
  most: MOST_LOAD,
  typoShare: TYPO_SHARE,
  levelShare: LEVEL_SHARE,
  minPause: MIN_PAUSE,
  maxPause: MAX_PAUSE,
};

/** What each field is when the pack says nothing. A pack without `reading` has none at all. */
export const DEFAULTS: Record<Field, Values> = {
  reading: READING,
  density: { ...DENSITY },
  segments: structuredClone(SEGMENTS) as unknown as Values,
};

const copy = (value: number | readonly number[]) =>
  typeof value === "number" ? value : [...value];

/** A field's settings as the pack has them, in the order listed; null when it does without. */
export function valuesOf(pack: GamePack, field: Field): Values | null {
  const given = pack[field] as Record<string, unknown> | undefined;
  if (field === "reading" && !given) return null;
  return Object.fromEntries(
    Object.keys(SPECS[field]).map((key) => [
      key,
      copy((given?.[key] ?? DEFAULTS[field][key]) as number | number[]),
    ]),
  );
}

export const sameValue = (a: unknown, b: unknown): boolean =>
  JSON.stringify(a) === JSON.stringify(b);

/** The settings that differ from others of the same field, or null when none does. */
export function differing(values: Values, from: Values): Values | null {
  const changed = Object.entries(values).filter(([key, value]) => !sameValue(value, from[key]));
  return changed.length ? Object.fromEntries(changed) : null;
}

const isNumber = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);

/** Whether a value has the shape of another: a number, or as many numbers. */
export const fits = (value: unknown, like: number | number[] | undefined): value is number =>
  Array.isArray(like)
    ? Array.isArray(value) && value.length === like.length && value.every(isNumber)
    : like !== undefined && isNumber(value);
