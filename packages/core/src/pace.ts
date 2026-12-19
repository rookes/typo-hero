/**
 * Pace: how fast to play a stretch of lines at a level. A game pack may ask for a slowest
 * reading speed at each level (`GamePack.pace`); a stretch read more slowly plays faster,
 * up to the pack's limit.
 */
import type { Pace } from "./api/game-pack";
import type { Level } from "./api/session";
import { chars, clamp, isLetter } from "./text";

/** The fastest a pack may play media, unless it says otherwise. */
export const MAX_RATE = 1.25;

/** Letters and digits a second over a stretch of lines, counting only time on screen. */
export function stretchSpeed(
  lines: readonly { text: string; start: number; end: number }[],
): number {
  let letters = 0;
  let seconds = 0;
  for (const line of lines) {
    letters += chars(line.text).filter((ch) => isLetter(ch)).length;
    seconds += Math.max(0, line.end - line.start);
  }
  return seconds > 0 ? letters / seconds : 0;
}

/**
 * The playback rate for lines read at `speed` letters a second, at a level: 1 when the
 * pack sets no pace or the speech is fast enough, else just enough to reach the level's
 * speed, in steps of 0.05 and no faster than the pack's limit.
 */
export function rateFor(pace: Pace | undefined, level: Level, speed: number): number {
  const want = pace?.minSpeed[level - 1] ?? 0;
  if (!want || !(speed > 0) || speed >= want) return 1;
  const rate = clamp(want / speed, 1, pace?.maxRate ?? MAX_RATE);
  return Math.round(rate * 20) / 20;
}
