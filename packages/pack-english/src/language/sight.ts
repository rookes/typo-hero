/**
 * The English sight measure: how alike two spellings look. It is an edit distance where the
 * changes a reader's eye passes over cost less: a letter that looks like the one it replaces
 * ("e" for "c"), a letter of the same height ("n" for "m"), a doubled letter ("buut"), and two
 * letters swapped ("teh"). The cost is a share of the longer text, so the same change counts
 * for more in a short word, but never of more than four letters: one wrong letter stands out
 * as much in "beautiful" as in "four".
 *
 * The letter shapes are facts about the Latin alphabet, kept here as data.
 */
import { defineMeasure, editDistance, type EditCosts, type Measure } from "@typo-hero/core";

/** Letters by height: those that rise above the others, those that drop below, the rest. */
const RISE = new Set("bdfhklt");
const DROP = new Set("gjpqy");

/** Pairs of characters that are easy to mistake for each other at a glance. */
// prettier-ignore
const LOOKALIKE = [
  "ce", "co", "eo", "ae", "ao", "un", "uv", "vw", "nm", "nh", "hb", "bd", "pq", "gq",
  "il", "ij", "lt", "ft", "rn", "Il", "O0", "l1", "S5", "B8",
];

/** What each kind of change costs, from 0 (unseen) to 1 (plain to see). */
export const SIGHT_COSTS = {
  /** A letter written in the other case: "Tha" for "THA". */
  case: 0.3,
  /** A letter swapped for one that looks like it. */
  lookalike: 0.4,
  /** A letter swapped for one of the same height. */
  sameHeight: 0.7,
  /** A letter typed twice, or one of a pair left out. */
  doubled: 0.4,
  /** Two neighbouring letters swapped. */
  swap: 0.5,
  /** The most letters a change is shared across: longer words count as this long. */
  span: 4,
};

const pairs = new Set(LOOKALIKE.flatMap(([a, b]) => [a! + b!, b! + a!]));
const height = (ch: string) => {
  const low = ch.toLowerCase();
  if (low !== ch) return "capital";
  return RISE.has(low) ? "rise" : DROP.has(low) ? "drop" : "middle";
};
/** The cost of writing `to` in place of `from`. */
const changeCost = (from: string, to: string) => {
  if (from.toLowerCase() === to.toLowerCase()) return SIGHT_COSTS.case;
  if (pairs.has(from + to)) return SIGHT_COSTS.lookalike;
  return height(from) === height(to) ? SIGHT_COSTS.sameHeight : 1;
};
// Every typo the engine rates is measured, so each cost between two ASCII characters is
// kept in a table the first time it is worked out (NaN until then).
const ASCII = 128;
const table = new Float32Array(ASCII * ASCII).fill(NaN);
const changeCostFast = (from: string, to: string) => {
  const x = from.charCodeAt(0);
  const y = to.charCodeAt(0);
  if (x >= ASCII || y >= ASCII || from.length > 1 || to.length > 1) return changeCost(from, to);
  const k = x * ASCII + y;
  let cost = table[k]!;
  if (Number.isNaN(cost)) table[k] = cost = changeCost(from, to);
  return cost;
};
/** True when `list[i]` repeats a neighbour, without making three in a row. */
const doubled = (list: readonly string[], i: number) => {
  const ch = list[i];
  const left = list[i - 1] === ch;
  const right = list[i + 1] === ch;
  return (left || right) && !(left && list[i - 2] === ch) && !(right && list[i + 2] === ch);
};

const costs: EditCosts = {
  change: changeCostFast,
  add: (_ch, j, b) => (doubled(b, j) ? SIGHT_COSTS.doubled : 1),
  remove: (_ch, i, a) => (doubled(a, i) ? SIGHT_COSTS.doubled : 1),
  swap: () => SIGHT_COSTS.swap,
};

export const sightMeasure: Measure<string[]> = defineMeasure<string[]>({
  id: "english-sight",
  role: "sight",
  about: "How alike two spellings look, where lookalike letters, doubles and swaps count less.",
  encode: (text) => [...text],
  compare: (a, b) =>
    a.length || b.length
      ? Math.min(
          1,
          editDistance(a, b, costs) / Math.min(SIGHT_COSTS.span, Math.max(a.length, b.length)),
        )
      : 0,
});
