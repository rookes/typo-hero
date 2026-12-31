/**
 * Cutting a scene into the segments of a Proof: lines said close together are marked together,
 * and a short line all by itself plays by without a stop. Every way to cut the scene is weighed,
 * and the cheapest is taken. The defaults for `GamePack.segments` are here too.
 */
import type { GamePack, Segments } from "./api/game-pack";

/** What Proof's segments hold and how they are rated, unless the pack says otherwise. */
export const SEGMENTS = {
  sizes: [1.2, 1.5, 1.8],
  ratings: [1, 4.7],
  lowest: 1.5,
  crowd: [2.4, 3.6],
  fewest: 2,
  mostInLine: 4,
  aim: 0.4,
  beside: 0.3,
  near: 2,
  start: 0.3,
  typos: [1.3, 3.3],
  mostTypos: 3.5,
  mostBeside: 0.5,
  besideNear: 1,
  mostSpeed: 1.4,
  mostOverlap: 1,
  length: [0.8, 2],
  mostLength: 0.7,
  mostRarity: 0.5,
  nameShare: 0.2,
  mostHearing: 0.8,
  relief: 0.2,
} as const satisfies Required<Segments>;

/** A pack's `segments`, with the defaults for what it leaves out. */
export const segmentsOf = (pack: Pick<GamePack, "segments">): Required<Segments> => ({
  ...SEGMENTS,
  ...pack.segments,
});

/** A line as this sees it: when it is said, and how much it holds. */
export interface SizedLine {
  start: number;
  end: number;
  /**
   * How many typos its length would bring at the pack's usual density (see `GamePack.density`),
   * which makes lines of any language and script comparable.
   */
  size: number;
}

/** What makes a segment good. Sizes are as in `SizedLine`. */
const CUT = {
  /** How far from the size it aims at costs 1. */
  spread: 0.4,
  /** The most lines, so that they fit on a phone. */
  mostLines: 5,
  /** A silence inside a segment that costs 1, in seconds. */
  silence: 1.5,
  /** What it costs that a segment has just one line, or just two. */
  few: [6, 3],
  /** What it costs to pass a line over, and for each of its size. */
  passed: 0.5,
  passedSize: 12,
} as const;

/** Some of a scene's lines, by their positions in it. */
export interface Cut {
  /** The lines of a segment, first to last. */
  from: number;
  to: number;
}

/**
 * The segments of one scene, in order. Lines in none of them are passed over. There is always at
 * least one segment, unless the scene has no lines. `sizes` is what each should hold, in turn and
 * then over again, so a scene can mix short segments and long ones.
 */
export function cutScene(lines: readonly SizedLine[], sizes: readonly number[] = [1]): Cut[] {
  if (!lines.length) return [];
  interface Step {
    cost: number;
    /** Where the last segment began, or null when the last line was passed over. */
    from: number | null;
  }
  /** The cheapest way to cut the lines up to each position into each number of segments. */
  const best: (Step | undefined)[][] = [[{ cost: 0, from: null }]];
  for (let end = 1; end <= lines.length; end++) {
    const steps: (Step | undefined)[] = [];
    best.push(steps);
    const offer = (count: number, cost: number, from: number | null) => {
      if (cost < (steps[count]?.cost ?? Infinity)) steps[count] = { cost, from };
    };
    const over = CUT.passed + CUT.passedSize * lines[end - 1]!.size;
    best[end - 1]!.forEach((step, count) => step && offer(count, step.cost + over, null));
    let size = 0;
    let silences = 0;
    for (let from = end - 1; from >= 0 && end - from <= CUT.mostLines; from--) {
      const line = lines[from]!;
      size += line.size;
      if (from < end - 1)
        silences += (Math.max(0, lines[from + 1]!.start - line.end) / CUT.silence) ** 2;
      const own = silences + (CUT.few[end - from - 1] ?? 0);
      best[from]!.forEach((step, count) => {
        const wanted = sizes[count % sizes.length]!;
        if (step) offer(count + 1, step.cost + own + ((size - wanted) / CUT.spread) ** 2, from);
      });
    }
  }
  // A scene with next to nothing in it is one segment all the same.
  let count = 1;
  const last = best[lines.length]!;
  last.forEach((step, n) => {
    if (n && step && step.cost < last[count]!.cost) count = n;
  });
  const cuts: Cut[] = [];
  for (let end = lines.length; count > 0;) {
    const { from } = best[end]![count]!;
    if (from === null) end--;
    else {
      cuts.unshift({ from, to: end - 1 });
      end = from;
      count--;
    }
  }
  return cuts;
}
