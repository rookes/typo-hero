/**
 * A game pack on the bench: its ratings as plain data, every factor they can be built from, and
 * a way to turn changed ratings back into an ordinary pack for the real engine.
 */
import {
  defineGamePack,
  factors as coreFactors,
  type DifficultyAmount,
  type DifficultyPart,
  type Factor,
  type FactorUse,
  type GamePack,
  type KindMix,
  likeness,
  type Measure,
  R,
} from "@typo-hero/core";
import { fieldOf, FIELDS, type Values, valuesOf } from "./values";

/** A list of difficulty parts as data: where it starts, and each factor's settings by id. */
export interface Rating {
  start: number;
  factors: Record<string, Record<string, number>>;
}

/** Everything the lab can change about a pack. */
export interface Tuning {
  /** Each kind's rating, by kind id. */
  kinds: Record<string, Rating>;
  /** The rules rated on their own instead of by their kind, by rule id. */
  rules: Record<string, Rating>;
  /** Added to every typo. */
  adjust: Rating;
  /** How likely each kind is at each level, easiest first, or null when the pack has no mix. */
  mix: Record<string, number>[] | null;
  /**
   * The pack's plain numbers, by its field names, such as `density`. Null for a field the pack
   * does without. Anything else in a field, such as a unit, stays the pack's.
   */
  numbers: Record<string, Values | null>;
}

/** The parts of a tuning that rate a typo, whatever else it changes. */
export type Ratings = Pick<Tuning, "kinds" | "rules" | "adjust">;

/** Where a factor comes from: the last is a function in the pack, which has no settings. */
export type Origin = "core" | "pack" | "measure" | "function";

export interface ListedFactor {
  factor: Factor;
  origin: Origin;
  /** For one made from a measure: which, and what it compares. */
  measure?: { id: string; of: "word" | "change" };
  /** For a function: the one list of parts it belongs to (see `groupOf`). */
  group?: string;
}

/** A list of parts' name: "adjust", or a kind or rule by id. */
export const groupOf = (type: "kind" | "rule", id: string) => `${type}:${id}`;
export const ADJUST = "adjust";

/** An id such as "same-sound", written like a variable: "sameSound". */
export const variable = (id: string): string =>
  id
    .replace(/[^A-Za-z0-9]+(.)?/g, (_, ch: string | undefined) => ch?.toUpperCase() ?? "")
    .replace(/^[^A-Za-z]+/, "")
    .replace(/^./, (ch) => ch.toLowerCase());

const isFactor = (part: DifficultyPart): part is FactorUse => typeof part === "object";

const listOf = (parts: DifficultyPart | DifficultyPart[] | undefined): DifficultyPart[] =>
  parts == null ? [] : Array.isArray(parts) ? parts : [parts];

/** The engine's start for a kind with no parts of its own. */
const NO_PARTS = 2.5;

const amountsOf = (
  value: number | DifficultyAmount | readonly DifficultyAmount[] | null,
): readonly DifficultyAmount[] =>
  value == null
    ? []
    : typeof value === "number"
      ? [{ why: "", amount: value }]
      : "amount" in value
        ? [value]
        : value;

/** A function in a list of parts as a factor, so it is read and shown as the others are. */
function functionFactor(part: Exclude<DifficultyPart, number | FactorUse>, id: string): Factor {
  return {
    id,
    about: "A function in the pack, which has no settings to change.",
    settings: {},
    reads: "amount",
    formula: "amount",
    read: (edit, line, ctx) => {
      const amounts = amountsOf(part(edit, line, ctx));
      return amounts.length ? amounts.reduce((sum, a) => sum + a.amount, 0) : null;
    },
    rate: (amount) => ({ why: part.why ?? "the pack's function", amount }),
  };
}

/** Two factors for a measure: one compares the whole word, the other only what changed. */
const measureFactors = (measure: Measure): ListedFactor[] =>
  (["word", "change"] as const).map((of) => ({
    factor: likeness({
      id: `${variable(measure.id)}${of === "word" ? "Word" : "Change"}`,
      measure: measure.id,
      of,
      about: `How alike the ${of === "word" ? "whole word" : "changed text"} stays, by "${measure.id}" (${measure.role}). ${measure.about}`,
      alike: `alike by ${measure.id}`,
      different: `unlike by ${measure.id}`,
    }),
    origin: "measure",
    measure: { id: measure.id, of },
  }));

export type Bench = ReturnType<typeof createBench>;

/** Put a pack on the bench, with the measures its language has loaded. */
export function createBench(pack: GamePack, measures: readonly Measure[]) {
  const listed = new Map<string, ListedFactor>();
  const list = (entry: ListedFactor) => listed.set(entry.factor.id, entry);
  for (const factor of Object.values(coreFactors)) list({ factor, origin: "core" });
  for (const factor of pack.factors ?? []) list({ factor, origin: "pack" });

  /** A list of parts as data. Its factors are listed, in case the pack does not list them. */
  function read(parts: DifficultyPart[], group: string): Rating {
    const rating: Rating = { start: 0, factors: {} };
    let functions = 0;
    for (const part of parts) {
      if (typeof part === "number") rating.start += part;
      else if (isFactor(part)) {
        if (!listed.has(part.factor.id)) list({ factor: part.factor, origin: "pack" });
        rating.factors[part.factor.id] = { ...part.settings };
      } else {
        const id = `${variable(group)}Function${++functions}`;
        list({ factor: functionFactor(part, id), origin: "function", group });
        rating.factors[id] = {};
      }
    }
    return rating;
  }

  const own: Tuning = {
    kinds: Object.fromEntries(
      pack.kinds.map(({ id, difficulty }) => {
        const parts = listOf(difficulty);
        return [id, read(parts.length ? parts : [NO_PARTS], groupOf("kind", id))];
      }),
    ),
    rules: Object.fromEntries(
      pack.rules
        .filter((rule) => listOf(rule.difficulty).length)
        .map(({ id, difficulty }) => [id, read(listOf(difficulty), groupOf("rule", id))]),
    ),
    adjust: read(pack.adjust ?? [], ADJUST),
    // Every kind has a share, so one at 0 can be raised.
    mix:
      pack.levelMix?.map((level) =>
        Object.fromEntries(pack.kinds.map(({ id }) => [id, level[id] ?? 0])),
      ) ?? null,
    numbers: Object.fromEntries(Object.keys(FIELDS).map((field) => [field, valuesOf(pack, field)])),
  };
  for (const entry of measures.flatMap(measureFactors))
    if (!listed.has(entry.factor.id)) list(entry);

  const parts = ({ start, factors }: Rating): DifficultyPart[] => [
    start,
    ...Object.entries(factors).map(([id, settings]) => R.use(listed.get(id)!.factor, settings)),
  ];

  /** The pack with these settings. It shares the pack's language, so nothing loads again. */
  const tuned = ({ kinds, rules, adjust, mix, numbers }: Tuning): GamePack => ({
    ...pack,
    ...(mix && { levelMix: mix as unknown as [KindMix, KindMix, KindMix, KindMix, KindMix] }),
    ...Object.fromEntries(
      Object.entries(numbers).flatMap(([field, values]) =>
        values ? [[field, { ...fieldOf(pack, field), ...values }]] : [],
      ),
    ),
    kinds: pack.kinds.map((kind) => ({ ...kind, difficulty: parts(kinds[kind.id]!) })),
    rules: pack.rules.map(({ difficulty: _, ...rule }) => ({
      ...rule,
      ...(rules[rule.id] && { difficulty: parts(rules[rule.id]!) }),
    })),
    adjust: parts(adjust),
  });

  /** Every factor that can read a typo of this group, at its default settings. */
  const readers = (...groups: string[]): DifficultyPart[] =>
    [...listed.values()]
      .filter(({ group }) => !group || group === ADJUST || groups.includes(group))
      .map(({ factor }) => R.use(factor));

  return {
    pack,
    /** The ratings as the pack has them. */
    own,
    /** Every factor, by id: the core's, the pack's, then two for each measure. */
    factors: listed as ReadonlyMap<string, ListedFactor>,
    tuned,
    /**
     * The pack with every factor in use, so each typo's `factorValues` hold all there is to
     * read. The numbers never depend on the settings, so typos read once can be rated again.
     */
    reading: {
      ...pack,
      kinds: pack.kinds.map((kind) => ({
        ...kind,
        difficulty: readers(groupOf("kind", kind.id)),
      })),
      rules: pack.rules.map((rule) => ({
        ...rule,
        difficulty: readers(groupOf("kind", rule.kind), groupOf("rule", rule.id)),
      })),
      adjust: [],
    } satisfies GamePack,
  };
}

/** Why the core would refuse a pack with these settings, or "" when it would not. */
export function problemOf(bench: Bench, tuning: Tuning): string {
  try {
    defineGamePack(bench.tuned(tuning));
    return "";
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}
