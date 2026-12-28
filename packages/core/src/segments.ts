/**
 * Cutting a scene into the segments of a Proof: lines said close together are marked together,
 * and a short line all by itself plays by without a stop. Every way to cut the scene is weighed,
 * and the cheapest is taken.
 */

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
  /** The size to aim at, and how far from it costs 1: more is much to take in, less is dull. */
  size: 1,
  spread: 0.45,
  /** The most lines, so that they fit on a phone. */
  mostLines: 5,
  /** A silence inside a segment that costs 1, in seconds. */
  silence: 1.5,
  /** What it costs that a segment has just one line. */
  alone: 1.5,
  /** What it costs to pass a line over, and for each of its size. */
  passed: 0.5,
  passedSize: 6,
} as const;

/** Some of a scene's lines, by their positions in it. */
export interface Cut {
  /** The lines of a segment, first to last. */
  from: number;
  to: number;
}

/**
 * The segments of one scene, in order. Lines in none of them are passed over. There is always at
 * least one segment, unless the scene has no lines.
 */
export function cutScene(lines: readonly SizedLine[]): Cut[] {
  if (!lines.length) return [];
  /** The cheapest way to cut the lines up to each position: its cost, and its last step. */
  const best: { cost: number; from: number; cut: boolean }[] = [{ cost: 0, from: 0, cut: false }];
  for (let end = 1; end <= lines.length; end++) {
    const last = lines[end - 1]!;
    let choice = {
      cost: best[end - 1]!.cost + CUT.passed + CUT.passedSize * last.size,
      from: end - 1,
      cut: false,
    };
    let size = 0;
    let silences = 0;
    for (let from = end - 1; from >= 0 && end - from <= CUT.mostLines; from--) {
      const line = lines[from]!;
      size += line.size;
      if (from < end - 1)
        silences += (Math.max(0, lines[from + 1]!.start - line.end) / CUT.silence) ** 2;
      const own = ((size - CUT.size) / CUT.spread) ** 2 + silences;
      const cost = best[from]!.cost + own + (end - from === 1 ? CUT.alone : 0);
      if (cost < choice.cost) choice = { cost, from, cut: true };
    }
    best.push(choice);
  }
  const cuts: Cut[] = [];
  for (let end = lines.length; end > 0; end = best[end]!.from)
    if (best[end]!.cut) cuts.unshift({ from: best[end]!.from, to: end - 1 });
  // A scene with next to nothing in it is one segment all the same.
  return cuts.length ? cuts : [{ from: 0, to: lines.length - 1 }];
}
