/**
 * Scenes: stretches of a story worth playing, and how a run goes from one to the next.
 *
 * Lines in a row can hold long silences and strings of "Oh!" and "Hey!". A run therefore plays
 * a scene for each of its sections. It carries straight on where it can, and otherwise skips
 * ahead to the next scene, so it never goes back in the story or jumps further than it must.
 */
import type { Cue } from "./subtitles";

/** What makes a scene, in seconds. */
export const SCENE = {
  /** The longest silence inside one. */
  gap: 3,
  /** How long the media plays on after a scene, and before the next one, around a skip. */
  tail: 0.4,
  lead: 0.8,
} as const;

export interface SceneOptions {
  /** How many scenes a run needs, and the lines in each. */
  scenes: number;
  lines: number;
  /** True for a line too short to be worth playing. A scene has none. */
  dull?: (cue: Cue) => boolean;
}

/**
 * Every run of scenes a story has: for each place one can start, the position of the first
 * line of each of its scenes. Each scene is the first to start once the one before has ended.
 */
export function sceneRuns(cues: readonly Cue[], options: SceneOptions): number[][] {
  const { scenes, lines, dull = () => false } = options;
  if (scenes < 1 || lines < 1) return [];
  const isDull = cues.map(dull);
  const isScene = (from: number) => {
    if (from + lines > cues.length) return false;
    for (let i = from; i < from + lines; i++) {
      if (isDull[i]) return false;
      if (i > from && cues[i]!.start - cues[i - 1]!.end > SCENE.gap) return false;
    }
    return true;
  };
  /** The first scene that starts at each position or after it, or null. */
  const next: (number | null)[] = Array(cues.length + 1).fill(null);
  for (let i = cues.length - 1; i >= 0; i--) next[i] = isScene(i) ? i : next[i + 1]!;

  return cues.flatMap((_, first) => {
    if (next[first] !== first) return [];
    const run = [first];
    while (run.length < scenes) {
      const from = next[run.at(-1)! + lines] ?? null;
      if (from === null) return [];
      run.push(from);
    }
    return [run];
  });
}

/** Media to skip: once it reaches `at`, go to `to`, both in seconds. */
export interface Skip {
  at: number;
  to: number;
}

/** The long stretches between one section's last line and the next section's first. */
export function skipsBetween(
  lines: readonly { start: number; end: number; section: number }[],
): Skip[] {
  return lines.slice(1).flatMap((line, i) => {
    const before = lines[i]!;
    if (line.section === before.section || line.start - before.end <= SCENE.gap) return [];
    return [{ at: before.end + SCENE.tail, to: line.start - SCENE.lead }];
  });
}
