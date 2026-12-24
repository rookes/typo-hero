/**
 * The shapes of a session as it is built, played and summed up. These are data only, so the
 * screens, themes and saved logs can all share them.
 */
import type { Range } from "../edits";
import type { Edit } from "./game-pack";

/** The five levels a typo's rating falls in, from 1 (Mango, easiest) to 5 (Plum, hardest). */
export type Level = 1 | 2 | 3 | 4 | 5;

/** One subtitle line in a session, with its typo if it has one. */
export interface SessionLine {
  /** The line's position in its track's subtitles. */
  index: number;
  start: number;
  end: number;
  /** The line as written. */
  original: string;
  /** The line as shown, with the typo planted. */
  shown: string;
  edit: Edit | null;
  /**
   * Seconds to pause after the line, the line kept on screen: 0 for none, otherwise 2 to 3
   * by default (see the game pack's `reading`).
   */
  pause: number;
}

/** A run of whole lines from one track. */
export interface SessionClip {
  /** The id of the track it comes from. */
  track: string;
  start: number;
  end: number;
  lines: SessionLine[];
  /** How fast to play the clip: 1 for normal speed (see the game pack's `reading`). */
  rate: number;
}

/** A built session: everything needed to play it, and to replay it from its seed. */
export interface Session {
  seed: number;
  /** The id of the difficulty it was built for (see `Difficulty`). */
  difficulty: string;
  pack: string;
  /** The id of the standard the session was played by, or null for none. */
  standard: string | null;
  clips: SessionClip[];
}

/** What happened to a typo. */
export type Outcome = "caught" | "missed";

/** One try at a line: the text the player left, and the verdict. */
export interface Attempt {
  text: string;
  result: "catch" | "wrong-spot" | "false-alarm";
}

/** A line while it is played: the session line plus what the player has done to it. */
export interface PlayLine extends SessionLine {
  outcome: Outcome | null;
  attempts: Attempt[];
  /** Seconds from the line appearing to the stop that caught it. */
  reaction: number | null;
  /** Whether a typed fix restored the original; null when the player only marked the typo. */
  fixed: boolean | null;
  /** What the player typed when they caught it, if anything. */
  typed: string | null;
  /** A catch rated at the very top (see `isRareFind`). */
  rare: boolean;
  /** True once the line has been seen again after jumping back, which earns no speed credit. */
  replayed: boolean;
  /** Milliseconds spent on this line (see DESIGN.md, Stats). */
  time: number;
  /** Whether the line was reached at all. */
  played: boolean;
}

/** One entry in a session's log, kept for the results and for tuning difficulty. */
export type LogEntry =
  | {
      type: "catch";
      line: number;
      kind: string;
      rule: string;
      difficulty: number;
      reaction: number;
      window: number;
      rare: boolean;
    }
  | { type: "fix"; line: number; correct: boolean }
  | { type: "miss"; line: number; kind: string; rule: string; difficulty: number }
  | { type: "wrong-spot"; line: number; range: Range }
  | { type: "false-alarm"; line: number }
  | { type: "idle-stop"; line: number | null };

/** The totals shown on the results screen. There are no points. */
export interface Summary {
  caught: number;
  missed: number;
  /** caught ÷ typos that played, or null when none played. */
  percent: number | null;
  rareFinds: number;
  /** Seconds spent playing, stops included. */
  seconds: number;
  /** Characters in the lines that played. */
  characters: number;
  /** seconds ÷ characters, or null with no characters. */
  perCharacter: number | null;
  wrongSpots: number;
  falseAlarms: number;
  idleStops: number;
  correctFixes: number;
  /** correct fixes ÷ typed fixes, or null with none. */
  fixAccuracy: number | null;
  /** Average seconds from a line appearing to catching its typo, or null with no catches. */
  averageReaction: number | null;
  byKind: Record<string, { caught: number; missed: number }>;
}
