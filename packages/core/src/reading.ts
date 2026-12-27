/**
 * The reading load: how much a typo's difficulty grows with how fast its lines must be read,
 * and how long to pause after each line to suit the player's difficulty. A game pack sets the
 * speeds in `GamePack.reading`; a pack without it has no load, and no pauses timed by reading
 * speed. See DESIGN.md, Difficulty and Session builder.
 */
import type { Reading } from "./api/game-pack";
import type { Pace, ReadingPace } from "./difficulty";
import type { WordFinder } from "./marks";
import { chars, clamp, isLetter } from "./text";

/** The shortest pause after a line, in seconds, unless the pack says otherwise. */
export const MIN_PAUSE = 1;
/** The longest pause after a line, in seconds, unless the pack says otherwise. */
export const MAX_PAUSE = 6;
/** The most the reading load adds to a typo's difficulty, unless the pack says otherwise. */
export const MOST_LOAD = 3.5;
/** What counts toward a typo's rating in play: a pack's `reading` holds these. */
export type ReadingShares = Pick<Reading, "typoShare" | "levelShare">;

/** How hard a line is to read, as it adds to the rating of a typo in it. */
export interface ReadingLoad {
  /** From how fast the line and its neighbours go by (see `Reader.loadAt`). */
  speed: number;
  /** From how varied and rare the clip's words are (see `readingLevel`). */
  level: number;
}

/** The slowest reading speed there is, as a share of the pack's easy speed. */
const SLOWEST = 0.2;

/** A reading speed in this pack's units a second (see `ReadingPace`). */
export const paceSpeed = (
  { easy, hard }: Pick<Reading, "easy" | "hard">,
  pace: ReadingPace,
): number => Math.max(SLOWEST * easy, easy + (hard - easy) * pace);

/** A line with its text and the seconds it is on screen. */
export interface TimedText {
  text: string;
  start: number;
  end: number;
}

export type Reader = ReturnType<typeof createReader>;

/** Count and measure reading, and time the pauses for it, as a pack's `reading` says. `words` finds a text's words. */
export function createReader(reading: Reading | undefined, words: WordFinder) {
  const most = reading?.most ?? MOST_LOAD;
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
   * The seconds to pause after a line at a pace: 0 for none, and Infinity to wait until the
   * player goes on. At a reading speed, a line that needs only a moment more is left alone, so
   * no pause is short: the rest last from the pack's shortest to its longest, in half seconds.
   */
  const pauseAfter = (line: TimedText, pace: Pace): number => {
    if (pace === "wait") return Infinity;
    if (pace === "realtime" || !reading) return 0;
    const need = count(line.text) / paceSpeed(reading, pace) - shown(line);
    if (need < minPause / 2 - 1e-9) return 0;
    return clamp(Math.ceil(need * 2 - 1e-9) / 2, minPause, maxPause);
  };

  /** Units a second over some lines, as they are spoken. */
  const speed = (lines: readonly TimedText[]): number => {
    const seconds = lines.reduce((sum, line) => sum + shown(line), 0);
    return seconds > 0 ? lines.reduce((sum, line) => sum + count(line.text), 0) / seconds : 0;
  };

  /** The difficulty reading at this speed adds: 0 at the easy speed, `most` at the hard. */
  const load = (at: number): number => {
    if (!reading) return 0;
    const share = clamp((at - reading.easy) / (reading.hard - reading.easy), 0, 1);
    return Math.round(most * share * 10) / 10;
  };

  return {
    count,
    speed,
    load,
    pauseAfter,

    /** The load of line `k` of a track: the line and those either side. */
    loadAt(lines: readonly TimedText[], k: number): number {
      return load(speed(lines.slice(Math.max(0, k - 1), k + 2)));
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

/** The seconds a line is on screen. */
const shown = ({ start, end }: Pick<TimedText, "start" | "end">) => Math.max(0, end - start);

/** How far before a line's end a pause starts, so the line is still on screen. */
const BEFORE_END = 0.05;

/**
 * The room to leave around a line, in seconds. Subtitles are cut close to the speech, so a line
 * that starts on its first moment sounds clipped.
 */
export const PADDING = 0.2;

/**
 * When to pause after each line, in media seconds, and where to play on `from`. The pause comes
 * just before the line ends, or before the next one starts if that is sooner, so the line is
 * still on screen. Media runs on a little after it is told to pause, so it may have passed
 * `from` by then: go back there, and the next line is heard whole.
 *
 * `tail` lets the media run on for so long after the line, where the next one leaves room. It
 * suits a screen that keeps the line up meanwhile.
 */
export function breakTimes(
  lines: readonly { start: number; end: number }[],
  tail = -BEFORE_END,
): { at: number; from: number }[] {
  return lines.map((line, i) => {
    const next = lines[i + 1]?.start ?? Infinity;
    const at = Math.min(line.end + tail, next - BEFORE_END);
    return { at: Math.max(line.start, at), from: Math.max(line.start, next - PADDING) };
  });
}
