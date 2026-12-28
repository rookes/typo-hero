/**
 * Scenes: stretches of a story worth playing, and how a run goes from one to the next.
 *
 * Lines in a row can hold long silences and strings of "Oh!" and "Hey!", but jumping about to
 * avoid them is jarring. A run therefore plays one or two long scenes that hold little of
 * either. It carries straight on where it can. Otherwise it goes ahead to the next scene, once
 * the player asks for it.
 */
import type { Cue } from "./subtitles";

/** How a run treats its scenes, in seconds. */
export const SCENE = {
  /** The longest silence worth sitting through. */
  gap: 5,
  /** How long the media plays on after a scene, and before the next one. */
  tail: 0.4,
  lead: 0.8,
} as const;

/** What a scene may hold at most: a silence, in seconds, and a share of dull lines. */
export interface SceneLimits {
  gap: number;
  dull: number;
}

/** Good scenes, then what to settle for where there are none. */
export const SCENE_LIMITS: readonly SceneLimits[] = [
  { gap: SCENE.gap, dull: 1 / 12 },
  { gap: 2 * SCENE.gap, dull: 1 / 6 },
  { gap: Infinity, dull: 1 },
];

/** The scene a moment falls in: the last to start by then. Null before the first, if any. */
export function sceneAt<S extends { start: number }>(
  scenes: readonly S[] | undefined,
  seconds: number,
): S | null {
  let found: S | null = null;
  for (const scene of scenes ?? [])
    if (scene.start <= seconds && (!found || scene.start >= found.start)) found = scene;
  return found;
}

/** The positions of the first and last line of a scene. */
export interface Span {
  first: number;
  last: number;
}

/**
 * The scene each line is in, for a track that lists its scenes (see `Track.scenes`). Without
 * them, all of its lines are in one.
 */
export function sceneSpans(cues: readonly Cue[], scenes?: readonly { start: number }[]): Span[] {
  const spans: Span[] = [];
  let before: { start: number } | null = null;
  for (const [i, cue] of cues.entries()) {
    const scene = sceneAt(scenes, cue.start);
    const same = i > 0 && scene === before;
    const span: Span = same ? spans[i - 1]! : { first: i, last: i };
    span.last = i;
    spans.push(span);
    before = scene;
  }
  return spans;
}

export interface SceneOptions extends Partial<SceneLimits> {
  /** The lines in each scene the run needs. */
  lengths: readonly number[];
  /** True for a line too short to be worth playing. */
  isDull?: (cue: Cue) => boolean;
  /** The scenes the track lists, for each line (see `sceneSpans`); none is crossed. */
  spans?: readonly Span[];
}

/**
 * Every run of scenes a story has: for each place one can start, the position of the first
 * line of each of its scenes. Each scene is the first to start once the one before has ended.
 */
export function sceneRuns(cues: readonly Cue[], options: SceneOptions): number[][] {
  const { lengths, isDull = () => false, gap = SCENE.gap, dull = 0, spans } = options;
  if (!lengths.length || lengths.some((n) => n < 1)) return [];
  const isDullAt = cues.map(isDull);
  const isScene = (from: number, lines: number) => {
    if (from + lines - 1 > (spans?.[from]?.last ?? cues.length - 1)) return false;
    let dullLines = 0;
    for (let i = from; i < from + lines; i++) {
      if (isDullAt[i]) dullLines++;
      if (i > from && cues[i]!.start - cues[i - 1]!.end > gap) return false;
    }
    return dullLines <= lines * dull;
  };
  /** For scenes of each length, the first to start at each position or after it, or null. */
  const next = new Map(
    lengths.map((lines) => {
      const first: (number | null)[] = Array(cues.length + 1).fill(null);
      for (let i = cues.length - 1; i >= 0; i--) first[i] = isScene(i, lines) ? i : first[i + 1]!;
      return [lines, first];
    }),
  );

  return cues.flatMap((_, start) => {
    const run: number[] = [];
    let from = start;
    for (const lines of lengths) {
      const at = next.get(lines)![from] ?? null;
      if (at === null || (!run.length && at !== start)) return [];
      run.push(at);
      from = at + lines;
    }
    return [run];
  });
}

/**
 * The lines in each scene, for groups of `sizes` lines in at most `parts` scenes: as even as can
 * be without splitting a group, the longer scenes first.
 */
export function shareOut(sizes: readonly number[], parts: number): number[] {
  const scenes = Math.max(1, Math.min(sizes.length, parts));
  const total = sizes.reduce((sum, n) => sum + n, 0);
  const lengths: number[] = [0];
  let before = 0;
  sizes.forEach((size, i) => {
    const full = before * scenes >= total * lengths.length;
    // Each scene still to come needs a group of its own.
    if (i && (full || sizes.length - i <= scenes - lengths.length)) lengths.push(0);
    lengths[lengths.length - 1]! += size;
    before += size;
  });
  return lengths;
}

/** The end of a scene: at `at` the media waits for the player, then goes to `to`, in seconds. */
export interface SceneBreak {
  /** The last line of the scene, by its number in the run. */
  after: number;
  at: number;
  to: number;
}

/** Where one scene of a run ends and the next begins. */
export function sceneBreaks(
  lines: readonly { start: number; end: number; scene: number }[],
): SceneBreak[] {
  return lines.slice(1).flatMap((line, i) => {
    const before = lines[i]!;
    if (line.scene === before.scene) return [];
    // Scenes joined one to the next leave no room to play on.
    const at = Math.min(before.end + SCENE.tail, Math.max(before.start, line.start - 0.05));
    return [{ after: i, at, to: Math.max(at, line.start - SCENE.lead) }];
  });
}
