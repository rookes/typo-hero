/**
 * Rating typos from numbers already read, so a change of settings shows at once. It adds up
 * parts exactly as the engine does, which the tests check on real subtitles.
 */
import { clamp, type DifficultyAmount, type Edit, levelOf, type Level } from "@typo-hero/core";
import type { Bench, Rating, Tuning } from "./bench";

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
export const ratingFor = (tuning: Tuning, kind: string, rule: string | null): Rating =>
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
  tuning: Tuning,
  { kind, rule, factorValues }: Pick<Edit, "kind" | "factorValues"> & { rule: string | null },
): Worked {
  const own = workOut(bench, ratingFor(tuning, kind, rule), factorValues);
  const adjust = workOut(bench, tuning.adjust, factorValues);
  const total = [...amountsOf(own), ...amountsOf(adjust)].reduce((sum, amount) => sum + amount, 0);
  const difficulty = rounded(total);
  return { own, adjust, total, difficulty, level: levelOf(difficulty) };
}

/** The same typos, rated by these settings. */
export const rerate = (bench: Bench, tuning: Tuning, edits: readonly Edit[]): Edit[] =>
  edits.map((edit) => ({ ...edit, difficulty: explain(bench, tuning, edit).difficulty }));
