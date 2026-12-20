/**
 * The reading load: how much a typo's difficulty grows with how fast its lines must be read,
 * and how a stretch of lines is paced to suit a level. A game pack sets the speeds in
 * `GamePack.reading`; a pack without it has no load, and plays every clip at normal speed.
 * See DESIGN.md, Difficulty and Session builder.
 */
import type { Reading } from "./api/game-pack";
import type { Level } from "./api/session";
import type { WordFinder } from "./marks";
import { chars, clamp, isLetter } from "./text";

/** The fastest a pack may play media, unless it says otherwise. */
export const MAX_RATE = 1.25;
/** The shortest pause after a line, in seconds, unless the pack says otherwise. */
export const MIN_PAUSE = 2;
/** The longest pause after a line, in seconds, unless the pack says otherwise. */
export const MAX_PAUSE = 3;
/** The most the reading load adds to a typo's difficulty, unless the pack says otherwise. */
export const MOST_LOAD = 3.5;
/** The ratings typos themselves span, before the load, unless the pack says otherwise. */
export const TYPO_RANGE = [1.5, 3.5] as const;

/**
 * How a stretch of lines plays: its speed, and the reading speed its pauses aim for. A line
 * read faster than `aim` (units a second) is followed by a pause that brings it down to
 * `aim`; a slower line is not. 0 means no pauses.
 */
export interface Pacing {
  rate: number;
  aim: number;
}

/** Normal speed, with no pauses. */
export const NORMAL: Pacing = { rate: 1, aim: 0 };

/** A line with its text and the seconds it is on screen. */
export interface TimedText {
  text: string;
  start: number;
  end: number;
}

export type Reader = ReturnType<typeof createReader>;

/** Count, measure and pace reading as a pack's `reading` says. `words` finds a text's words. */
export function createReader(reading: Reading | undefined, words: WordFinder) {
  const most = reading?.most ?? MOST_LOAD;
  const [easiest, hardest] = reading?.typos ?? TYPO_RANGE;
  const maxRate = reading?.maxRate ?? MAX_RATE;
  const maxPause = reading?.maxPause ?? MAX_PAUSE;
  const minPause = Math.min(reading?.minPause ?? MIN_PAUSE, maxPause);

  const weigh = weigher(reading?.weights);

  /** The units a reader takes in from a text: letters and digits, weighed, or words. */
  const count = (text: string): number => {
    const c = chars(text);
    if (reading?.unit !== "words")
      return c.reduce((sum, ch) => (isLetter(ch) ? sum + weigh(ch) : sum), 0);
    return words(text).filter((w) => c.slice(w.from, w.to).some((ch) => isLetter(ch))).length;
  };

  /**
   * The seconds to pause after a line, or 0. A line that needs only a moment more is left
   * alone, so no pause is short: the rest last from the pack's shortest to its longest, in
   * half seconds.
   */
  const pauseAfter = (line: TimedText, pacing: Pacing): number => {
    if (!(pacing.aim > 0)) return 0;
    const shown = Math.max(0, line.end - line.start) / pacing.rate;
    const need = count(line.text) / pacing.aim - shown;
    if (need < minPause / 2 - 1e-9) return 0;
    return clamp(Math.ceil(need * 2 - 1e-9) / 2, minPause, maxPause);
  };

  /** Units and seconds to read them, with each line on screen as it plays and its pause. */
  const measure = (lines: readonly TimedText[], pacing: Pacing) => {
    let units = 0;
    let seconds = 0;
    for (const line of lines) {
      units += count(line.text);
      seconds += Math.max(0, line.end - line.start) / pacing.rate + pauseAfter(line, pacing);
    }
    return { units, seconds };
  };

  /** Units a second over some lines, as they play. */
  const speed = (lines: readonly TimedText[], pacing: Pacing = NORMAL): number => {
    const { units, seconds } = measure(lines, pacing);
    return seconds > 0 ? units / seconds : 0;
  };

  /** The difficulty reading at this speed adds: 0 at the easy speed, `most` at the hard. */
  const load = (at: number): number => {
    if (!reading) return 0;
    const share = clamp((at - reading.easy) / (reading.hard - reading.easy), 0, 1);
    return Math.round(most * share * 10) / 10;
  };

  /** The speed that adds this load: the other way round from `load`. */
  const speedFor = (wanted: number): number =>
    reading ? reading.easy + ((reading.hard - reading.easy) * wanted) / most : 0;

  return {
    count,
    speed,
    load,
    pauseAfter,

    /**
     * How to play a stretch of lines at a level, the same for every line in it. The level is
     * the load plus the typo's own rating. When the load alone leaves no room for the
     * pack's easiest typos, the lines read too fast for it are followed by a pause (see
     * `pauseAfter`), and the rest are left alone; when the typos would have to be harder
     * than its hardest, the stretch plays faster.
     */
    pace(lines: readonly TimedText[], level: Level): Pacing {
      if (!reading || !lines.length) return NORMAL;
      const natural = speed(lines);
      if (!(natural > 0)) return NORMAL;
      const now = load(natural);
      const ceiling = Math.max(0, level - easiest);
      const floor = Math.min(most, level - hardest);
      if (now > ceiling) return { rate: 1, aim: speedFor(ceiling) };
      if (now < floor) {
        const rate = clamp(speedFor(floor) / natural, 1, maxRate);
        return { rate: Math.round(rate * 20) / 20, aim: 0 };
      }
      return NORMAL;
    },

    /** The load of line `k` of a track: the line and those either side, as they play. */
    loadAt(lines: readonly TimedText[], k: number, pacing: Pacing): number {
      return load(speed(lines.slice(Math.max(0, k - 1), k + 2), pacing));
    },
  };
}

/** A pattern for one Unicode script, such as "Han", or null if there is no such script. */
export function scriptPattern(script: string): RegExp | null {
  if (!/^[A-Za-z_]+$/.test(script)) return null;
  try {
    return new RegExp(`\\p{Script=${script}}`, "u");
  } catch {
    return null;
  }
}

/** How much one letter counts, by `Reading.weights`. */
function weigher(weights: Readonly<Record<string, number>> | undefined): (ch: string) => number {
  if (!weights) return () => 1;
  const other = weights.other ?? 1;
  const scripts = Object.entries(weights).flatMap(([script, weight]) => {
    const pattern = script === "other" ? null : scriptPattern(script);
    return pattern ? [{ pattern, weight }] : [];
  });
  return (ch) => scripts.find((s) => s.pattern.test(ch))?.weight ?? other;
}

/** How far before a line's end a pause starts, so the line is still on screen. */
const BEFORE_END = 0.05;

/**
 * When to pause after each line but the last, in media seconds: just before the line ends,
 * or before the next one starts if that is sooner, so the line is still on screen.
 */
export function breakTimes(lines: readonly { start: number; end: number }[]): number[] {
  return lines.slice(0, -1).map((line, i) => {
    const until = Math.min(line.end, lines[i + 1]!.start);
    return Math.max(line.start, until - BEFORE_END);
  });
}
