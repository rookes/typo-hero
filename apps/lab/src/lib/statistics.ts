/**
 * Every typo a few lines can get: how many there are of each kind at each level, and how
 * likely the game is to plant each one.
 */
import {
  candidates,
  chars,
  createRandom,
  type Cue,
  DENSITY,
  type Edit,
  fitScript,
  isLetter,
  levelOf,
  mixFor,
  pickChances,
  segmentsOf,
  type TrackContext,
  scriptOf,
} from "@typo-hero/core";
import type { GamePack } from "@typo-hero/core";
import type { Bench, Tuning } from "./bench";
import { rerate } from "./rate";
import type { Story } from "./story";

/** A line and every typo it can get. */
export interface ReadLine {
  cue: Cue;
  edits: readonly Edit[];
}

const letters = (text: string) => chars(text).filter((ch) => isLetter(ch)).length;

/** Lines with no times of their own, each on screen as long as the story's usual line would be. */
export function cuesOf(story: Story, texts: readonly string[]): Cue[] {
  let start = 0;
  return texts.map((text) => {
    const cue = { text, start, end: start + Math.max(0.5, letters(text) / story.ctx.medianSpeed) };
    start = cue.end;
    return cue;
  });
}

/** Find every typo of a story's own lines. */
export function readCues(ctx: TrackContext, cues: readonly Cue[]): ReadLine[] {
  const rng = createRandom(1);
  return cues.map((cue) => ({ cue, edits: candidates(cue, ctx, rng) }));
}

/** Find every typo of some lines, with every number the factors can read from them. */
export function readLines(story: Story, lines: readonly Cue[]): ReadLine[] {
  const cues = fitScript(story.setup, lines);
  const script = scriptOf(cues.map((c) => c.text).join("\n"), story.setup.scripts);
  return readCues({ ...story.ctx, script }, cues);
}

export type PlayedAs = "rush" | "proof";

export interface Aim {
  /** The rating each typo aims for: one fruit, all five in turn, or none at all. */
  at: "even" | "none" | 1 | 2 | 3 | 4 | 5;
  as: PlayedAs;
}

/** A typo with its rating and its chance of being the one planted. */
export interface Chance {
  line: number;
  edit: Edit;
  chance: number;
}

export interface Cell {
  /** How many typos are possible. */
  possible: number;
  /** The chance that a planted typo is one of them. */
  chance: number;
}

export interface Tally {
  id: string;
  label: string;
  /** For each level, easiest first. */
  levels: Cell[];
  all: Cell;
}

export interface Statistics {
  kinds: Tally[];
  total: Tally;
  /** The rating a planted typo has on average, or null when none can be planted. */
  mean: number | null;
  /** Every typo, in line order. */
  typos: Chance[];
  /** Lines with nothing to plant, or too short to get a typo. */
  bare: number;
}

/** How likely a line is to be the one that gets a typo, beside the others. */
function weightOf(pack: GamePack, text: string, as: PlayedAs): number {
  const n = letters(text);
  const density = { ...DENSITY, ...pack.density };
  if (n < density.fewestLetters) return 0;
  if (as === "rush") return n;
  const room = Math.max(1, Math.floor(n / density.lettersPerExtraTypo));
  return Math.min(segmentsOf(pack).mostInLine, room);
}

const emptyCell = (): Cell => ({ possible: 0, chance: 0 });
const emptyTally = (id: string, label: string): Tally => ({
  id,
  label,
  levels: Array.from({ length: 5 }, emptyCell),
  all: emptyCell(),
});

/**
 * Count the typos and work out the chance of each: a line is drawn, then a kind, then a typo,
 * as the engine draws them. A run also avoids repeating itself, which is left out here.
 */
export function count(
  bench: Bench,
  tuning: Tuning,
  lines: readonly ReadLine[],
  { at, as }: Aim,
): Statistics {
  // The mix, the density and how close Proof keeps to a rating can be changed too.
  const pack = bench.tuned(tuning);
  // Rated all together, so what the factors add is worked out once.
  const all = rerate(
    bench,
    tuning,
    lines.flatMap(({ edits }) => edits),
  );
  let from = 0;
  const rated = lines.map(({ edits }) => all.slice(from, (from += edits.length)));
  const weights = lines.map(({ cue }) => weightOf(pack, cue.text, as));
  const typos: Chance[] = rated.flatMap((edits, line) =>
    edits.map((edit) => ({ line, edit, chance: 0 })),
  );
  const targets = at === "even" ? [1, 2, 3, 4, 5] : [at === "none" ? null : at];
  const aim = as === "proof" ? { aim: segmentsOf(pack).aim } : {};
  const shares = targets.map((target) => {
    const mix = target == null ? null : mixFor(pack, target);
    const chances = rated.flatMap((edits, i) => {
      const found = pickChances(edits, { target, mix, ...aim });
      return edits.map((edit) => weights[i]! * found.get(edit)!);
    });
    const sum = chances.reduce((a, b) => a + b, 0);
    return sum ? chances.map((c) => c / sum) : null;
  });
  // A rating that nothing here can be planted for is left out, and the others share its part.
  const planted = shares.filter((share) => share != null);
  for (const share of planted)
    for (const [i, c] of share.entries()) typos[i]!.chance += c / planted.length;
  const total = emptyTally("", "Every kind");
  const kinds = new Map(pack.kinds.map(({ id, label }) => [id, emptyTally(id, label)]));
  let sum = 0;
  for (const { edit, chance } of typos) {
    const level = levelOf(edit.difficulty) - 1;
    for (const tally of [total, kinds.get(edit.kind)!])
      for (const cell of [tally.levels[level]!, tally.all]) {
        cell.possible++;
        cell.chance += chance;
      }
    sum += chance * edit.difficulty;
  }
  return {
    kinds: [...kinds.values()],
    total,
    mean: total.all.chance ? sum / total.all.chance : null,
    typos,
    bare: lines.filter((line, i) => !weights[i] || !line.edits.length).length,
  };
}
