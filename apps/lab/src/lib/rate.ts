/**
 * Rating typos from numbers already read, so a change of settings shows at once. It adds up
 * parts exactly as the engine does, which the tests check on real subtitles.
 */
import { clamp, type DifficultyAmount, type Edit, levelOf, type Level } from "@typo-hero/core";
import type { Bench, Rating, Ratings } from "./bench";

/** One factor's share of a rating. */
export interface FactorLine {
  id: string;
  /** The number it read, or null when it does not apply to this typo. */
  value: number | null;
  settings: Record<string, number>;
  /** What it added, in all. */
  amount: number;
  /** Each amount with its reason: a factor may add several. */
  parts: readonly DifficultyAmount[];
}

/** A list of parts, worked out for one typo. */
export interface Sum {
  start: number;
  factors: FactorLine[];
}

export interface Worked {
  /** The typo's own parts: its kind's, or its rule's. */
  own: Sum;
  /** What every typo gets. */
  adjust: Sum;
  /** All of it added up, before it is kept within 1 to 5. */
  total: number;
  difficulty: number;
  level: Level;
}

/** The rating that counts for a typo: its rule's own, or its kind's. */
export const ratingFor = (tuning: Ratings, kind: string, rule: string | null): Rating =>
  (rule != null && tuning.rules[rule]) || tuning.kinds[kind]!;

/** From 1 to 5 in tenths, as the engine rounds. */
const rounded = (total: number) => Math.round(clamp(total, 1, 5) * 10) / 10;

function workOut(bench: Bench, { start, factors }: Rating, values: Edit["factorValues"]): Sum {
  return {
    start,
    factors: Object.entries(factors).map(([id, settings]) => {
      const value = values[id] ?? null;
      const rated = value == null ? null : bench.factors.get(id)!.factor.rate(value, settings);
      const amounts = rated == null ? [] : "amount" in rated ? [rated] : rated;
      return {
        id,
        value,
        settings,
        amount: amounts.reduce((sum, a) => sum + a.amount, 0),
        parts: amounts,
      };
    }),
  };
}

/** Everything a list of parts adds, in the engine's order: a different one may round otherwise. */
const amountsOf = ({ start, factors }: Sum) => [
  start,
  ...factors.flatMap((f) => f.parts.map((part) => part.amount)),
];

/** A typo's rating with every step shown. */
export function explain(
  bench: Bench,
  tuning: Ratings,
  { kind, rule, factorValues }: Pick<Edit, "kind" | "factorValues"> & { rule: string | null },
): Worked {
  const own = workOut(bench, ratingFor(tuning, kind, rule), factorValues);
  const adjust = workOut(bench, tuning.adjust, factorValues);
  const total = [...amountsOf(own), ...amountsOf(adjust)].reduce((sum, amount) => sum + amount, 0);
  const difficulty = rounded(total);
  return { own, adjust, total, difficulty, level: levelOf(difficulty) };
}

/** Only the amounts of a list of parts, for rating many typos: see `amountsOf`. */
function adder(bench: Bench, { start, factors }: Rating) {
  // Many typos share a number, such as a distance, so what it adds is worked out once.
  const list = Object.entries(factors).map(([id, settings]) => ({
    id,
    settings,
    factor: bench.factors.get(id)!.factor,
    known: new Map<number, readonly number[]>(),
  }));
  return (total: number, values: Edit["factorValues"]): number => {
    total += start;
    for (const { id, settings, factor, known } of list) {
      const value = values[id];
      if (value === undefined) continue;
      let amounts = known.get(value);
      if (!amounts) {
        const rated = factor.rate(value, settings);
        const parts = rated == null ? [] : "amount" in rated ? [rated] : rated;
        known.set(value, (amounts = parts.map((part) => part.amount)));
      }
      for (const amount of amounts) total += amount;
    }
    return total;
  };
}

/**
 * The same typos, rated by these settings: as `explain` would, but quickly. One that several kinds
 * make takes its rule's own rating, or else the hardest of theirs, and what the pack adds for each.
 */
export function rerate(bench: Bench, tuning: Ratings, edits: readonly Edit[]): Edit[] {
  const adders = new Map<Rating, ReturnType<typeof adder>>();
  const adderOf = (rating: Rating) => {
    let add = adders.get(rating);
    if (!add) adders.set(rating, (add = adder(bench, rating)));
    return add;
  };
  return edits.map((edit) => {
    const totalFor = ({ kind, rule, factorValues }: Pick<Edit, "kind" | "rule" | "factorValues">) =>
      adderOf(tuning.adjust)(adderOf(ratingFor(tuning, kind, rule))(0, factorValues), factorValues);
    const others = edit.alsoMadeBy ?? [];
    const stands = edit.rule != null && tuning.rules[edit.rule];
    const hardest = Math.max(totalFor(edit), ...(stands ? [] : others.map(totalFor)));
    const several = (bench.pack.severalKinds ?? 0) * others.length;
    return { ...edit, difficulty: rounded(hardest + several) };
  });
}
