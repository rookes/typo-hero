/**
 * Game events: what happens during play, announced on a typed event bus (mitt).
 *
 * The game announces; stats, themes and screens listen. None of them call each other, so
 * any of them can be replaced on its own.
 */
import mitt, { type Emitter } from "mitt";
import type { Range } from "../edits";
import type { Edit } from "./game-pack";
import type { Level } from "./fruit";
import type { PlayLine, Session, Summary } from "./session";

/** Every game event and the details it carries. */
export type GameEventMap = {
  "session-start": { session: Session };
  "clip-start": { clip: number };
  /** Play stopped. `line` is the line being checked, if any. */
  stop: { line: PlayLine | null; at: number };
  resume: { line: PlayLine | null };
  /** A typo was found. `level` is the level of its own rating; `rare`: at the very top. */
  catch: { line: PlayLine; edit: Edit; reaction: number; rare: boolean; level: Level };
  /** The player typed a fix for a typo they caught. */
  fix: { line: PlayLine; edit: Edit; correct: boolean };
  /** The player changed a correct part of a line that has a typo. */
  "wrong-spot": { line: PlayLine; range: Range };
  /** The player changed a line that had no typo. */
  "false-alarm": { line: PlayLine };
  /** The player tried to fix a typo that had already been missed. */
  "too-late": { line: PlayLine; edit: Edit };
  /** The player submitted without choosing or changing anything. */
  "nothing-chosen": { line: PlayLine };
  /** The player resumed without doing anything at the stop. */
  "idle-stop": { line: PlayLine | null };
  /** Playback passed a typo without it being found. */
  miss: { line: PlayLine; edit: Edit };
  "clip-end": { clip: number };
  "session-end": { summary: Summary };

  // Rush, the daily climb and Hunt show several lines at once. Their events name a line by
  // its number, which the screen puts on the line's element as `data-line`, and give ranges
  // of the characters it shows now.

  /** A typo was found (Rush) or fixed (Hunt). `level` and `rare` are as for `catch`. */
  hit: { line: number; range: Range; level: Level; rare: boolean };
  /** A tap or edit on a correct part of a line. */
  "wrong-tap": { line: number; range: Range };
  /** A line left the screen with typos still in it; `ranges` shows where they were. */
  "line-missed": { line: number; ranges: Range[] };
  /**
   * The run reached a new stage, number `stage` (from 1) of `of`. `hot`: its lines may hold
   * several typos; `spike`: it is the first that does.
   */
  stage: { stage: number; of: number; hot: boolean; spike: boolean };
  /** Proof: the player marked something, or took a mark away; `marks` is how many there are now. */
  mark: { on: boolean; marks: number };
  /**
   * Proof: the player gave up a bonus of this segment, by hearing its lines again (`first`) or by
   * looking up a word (`unaided`). It is said once for each.
   */
  "bonus-lost": { bonus: "first" | "unaided" };
  /**
   * Proof: the player locked in their marks. `line` is a line's place in the segment, from 0. A
   * range is empty for dropped text, which is the place before the character it starts at.
   * `level` is the whole segment's; `perfect`: every typo was marked whole, and nothing else.
   * The screen shows the typos and then the wrong marks one by one, `revealStep` apart.
   */
  answer: {
    level: Level;
    typos: { line: number; range: Range; outcome: "caught" | "found" | "missed" }[];
    wrong: { line: number; range: Range }[];
    perfect: boolean;
    points: number;
  };
  /**
   * Proof: the fruit of a perfect segment reached its place among those the player has collected.
   * The screen says so once it has shown it getting there.
   */
  fruit: { level: Level };
  /** Hunt's page has no typos left; `page` counts the pages cleared so far. */
  "page-clear": { page: number };
  /**
   * Last Word: a line's ending was named; `first`: on the first guess. `blank` is its place
   * among the line's endings, which the screen puts on the blank as `data-blank`.
   */
  named: { line: number; blank: number; first: boolean };
  /**
   * Last Word: the player put particles in a blank, which is not a guess yet. `contours` is
   * how the tone of each moves, as the chart gives it: pitches from 1 (low) to 5.
   */
  picked: { line: number; blank: number; contours: (readonly number[])[] };
  /** Last Word: a guess at an ending was wrong. */
  misheard: { line: number; blank: number };
  /** A run, hunt or round of Last Word ended. */
  "run-end": Record<string, never>;
};

export type GameEventName = keyof GameEventMap;

/** The event bus. Use `on(name, handler)`, `off(name, handler)` and `on("*", handler)`. */
export type GameEvents = Emitter<GameEventMap>;

/** Create an event bus for one game. */
export const createGameEvents = (): GameEvents => mitt<GameEventMap>();
