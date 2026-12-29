/**
 * A sight measure for languages written in an alphabet: how alike two spellings look. The
 * language gives its letter shapes as data, and the measure does the rest. See DESIGN.md,
 * Measures.
 */
import type { Measure } from "./api/measure";
import { editDistance, type EditCosts } from "./measures";
import { defineMeasure } from "./pack";

/** What each kind of change costs, from 0 (unseen) to 1 (plain to see). */
export interface SightCosts {
  /** A letter written in the other case: "Tha" for "THA". */
  case: number;
  /** A letter swapped for one that looks like it. */
  lookalike: number;
  /** A letter swapped for one of the same height. */
  sameHeight: number;
  /** A letter typed twice, or one of a pair left out. */
  doubled: number;
  /** Two neighbouring letters swapped. */
  swap: number;
  /** The most letters a change is shared across: longer words count as this long. */
  span: number;
}

/** The costs `sightMeasure` uses unless a language gives its own. */
export const SIGHT_COSTS: SightCosts = {
  case: 0.3,
  lookalike: 0.4,
  sameHeight: 0.7,
  doubled: 0.4,
  swap: 0.5,
  span: 4,
};

/** What a language says about its letters. */
export interface SightOptions {
  /** The measure's id, such as "english-sight". */
  id: string;
  /** What it measures, in a sentence. Default: a general description. */
  about?: string;
  /** Pairs of characters that are easy to mistake for each other at a glance, such as "ce". */
  lookalikes: readonly string[];
  /** The small letters that rise above the others, such as "bdfhklt". */
  rise: string;
  /** The small letters that drop below the line, such as "gjpqy". */
  drop: string;
  /** Costs that differ from `SIGHT_COSTS`. */
  costs?: Partial<SightCosts>;
}

/** Letters below this code (Latin, Greek and Cyrillic) have their costs kept in a table. */
const TABLED = 0x530;

/** True when `list[i]` repeats a neighbour, without making three in a row. */
const doubled = (list: readonly string[], i: number) => {
  const ch = list[i];
  const left = list[i - 1] === ch;
  const right = list[i + 1] === ch;
  return (left || right) && !(left && list[i - 2] === ch) && !(right && list[i + 2] === ch);
};

/**
 * A sight measure: an edit distance where the changes a reader's eye passes over cost less.
 * Those are a letter that looks like the one it replaces ("e" for "c"), a letter of the same
 * height ("n" for "m"), a doubled letter ("buut"), and two letters swapped ("teh"). The cost
 * is a share of the longer text, so the same change counts for more in a short word, but
 * never of more than `span` letters: one wrong letter stands out as much in "beautiful" as
 * in "four".
 */
export function sightMeasure({
  id,
  about = "How alike two spellings look, where lookalike letters, doubles and swaps count less.",
  lookalikes,
  rise,
  drop,
  costs: given,
}: SightOptions): Measure<string[]> {
  const cost = { ...SIGHT_COSTS, ...given };
  const pairs = new Set(
    lookalikes.flatMap((pair) => {
      const [a, b] = [...pair];
      return [a! + b!, b! + a!];
    }),
  );
  const tall = new Set(rise);
  const deep = new Set(drop);
  const height = (ch: string) => {
    const low = ch.toLowerCase();
    if (low !== ch) return "capital";
    return tall.has(low) ? "rise" : deep.has(low) ? "drop" : "middle";
  };
  /** The cost of writing `to` in place of `from`. */
  const changeCost = (from: string, to: string) => {
    if (from.toLowerCase() === to.toLowerCase()) return cost.case;
    if (pairs.has(from + to)) return cost.lookalike;
    return height(from) === height(to) ? cost.sameHeight : 1;
  };
  // Every typo the engine rates is measured, so each cost is kept in a table the first time
  // it is worked out (NaN until then), with a row for each letter met.
  const rows: Float64Array[] = [];
  const changeCostFast = (from: string, to: string) => {
    const x = from.charCodeAt(0);
    const y = to.charCodeAt(0);
    if (x >= TABLED || y >= TABLED || from.length > 1 || to.length > 1) return changeCost(from, to);
    const row = (rows[x] ??= new Float64Array(TABLED).fill(NaN));
    if (Number.isNaN(row[y]!)) row[y] = changeCost(from, to);
    return row[y]!;
  };
  const costs: EditCosts = {
    change: changeCostFast,
    add: (_ch, j, b) => (doubled(b, j) ? cost.doubled : 1),
    remove: (_ch, i, a) => (doubled(a, i) ? cost.doubled : 1),
    swap: () => cost.swap,
  };
  return defineMeasure<string[]>({
    id,
    role: "sight",
    about,
    encode: (text) => [...text],
    compare: (a, b) =>
      a.length || b.length
        ? Math.min(1, editDistance(a, b, costs) / Math.min(cost.span, Math.max(a.length, b.length)))
        : 0,
  });
}
