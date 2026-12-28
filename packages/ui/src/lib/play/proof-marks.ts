/**
 * What to draw on each line of a Proof: the player's marks while they mark, and once locked in,
 * how each went. A segment is one text; each line gets its part, counted from the line's own
 * start.
 */
import {
  chars,
  isSpace,
  type MarkGrade,
  markRuns,
  type ProofLine,
  type ProofScore,
  type ProofSegment,
  type Range,
  revealStep,
  type Spot,
} from "@typo-hero/core";
import type { LineMark } from "../ui/ProofLine.svelte";

/**
 * A line's part of a range of its segment, or null when it has none. The gap between two lines
 * is part of both: the end of one, and the start of the next.
 */
export function inLine({ from, shown }: ProofLine, range: Range): Range | null {
  const length = chars(shown).length;
  const part = {
    from: Math.max(0, range.from - from),
    to: Math.min(length, range.to - from),
  };
  if (range.from > from + length || range.to < from || part.to < part.from) return null;
  // A stretch of characters that only touches this line's edge is not on it.
  if (part.from === part.to && range.from !== range.to && !spans(range, from, length)) return null;
  return part;
}
/** Whether a gap's spaces, which hold a line break, reach a line that starts at `from`. */
const spans = (range: Range, from: number, length: number) =>
  range.from === from + length || range.to === from;

/** The marks of some spots, on one line. Those in names are apart, as they count for nothing. */
export function marksOn(
  segment: ProofSegment,
  line: ProofLine,
  spots: Iterable<Spot>,
  look: LineMark["look"],
): LineMark[] {
  const all = [...spots];
  const drawn = (list: Spot[], mark: Omit<LineMark, keyof Range>) =>
    markRuns(segment.spots, list).flatMap((run) => {
      const part = inLine(line, run);
      return part && (part.from < part.to || isGapRun(segment, run)) ? [{ ...part, ...mark }] : [];
    });
  return [
    ...drawn(
      all.filter((spot) => !segment.free.has(spot)),
      { look },
    ),
    ...drawn(
      all.filter((spot) => segment.free.has(spot)),
      { look, free: true },
    ),
  ];
}
const isGapRun = ({ spots }: ProofSegment, { from, to }: Range) =>
  spots.chars.slice(from, to).every((ch) => isSpace(ch));

/** How a segment's marks went, on one line. */
export function gradedOn(
  segment: ProofSegment,
  line: ProofLine,
  score: ProofScore,
  grade: MarkGrade,
  marks: ReadonlySet<Spot>,
): LineMark[] {
  const step = revealStep(score.typos.length + score.wrong.length);
  const judged = new Set(grade.typos.flatMap((typo) => typo.marked));
  const put = (range: Range, mark: Omit<LineMark, keyof Range>): LineMark[] => {
    const part = inLine(line, range);
    return part && (part.from < part.to || isGapRun(segment, range)) ? [{ ...part, ...mark }] : [];
  };
  return [
    ...score.typos.flatMap((typo, k) => {
      const { outcome, spots, marked } = grade.typos[k]!;
      const delay = k * step;
      if (outcome === "missed") return put(typo.range, { look: outcome, delay });
      // What was marked is juice, which may be all of its word, or a part, whose rest is dry.
      const rest = outcome === "found" ? spots.filter((spot) => !marks.has(spot)) : [];
      const runs = (list: readonly Spot[]) => markRuns(segment.spots, list);
      return [
        ...runs(marked).flatMap((run) => put(run, { look: outcome, delay })),
        ...runs(rest).flatMap((run) => put(run, { look: "missed", delay })),
      ];
    }),
    ...markRuns(segment.spots, grade.near).flatMap((run) =>
      put(run, { look: "near", delay: score.typos.length * step }),
    ),
    ...score.wrong.flatMap((range, k) =>
      put(range, { look: "wrong", delay: (score.typos.length + k) * step }),
    ),
    // Marks on names stay as they were, neither right nor wrong.
    ...marksOn(
      segment,
      line,
      [...marks].filter((spot) => segment.free.has(spot) && !judged.has(spot)),
      "mark",
    ),
  ];
}
