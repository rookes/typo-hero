/**
 * Game events: what happens during play, announced on a typed event bus (mitt).
 *
 * The game announces; stats, themes and screens listen. None of them call each other, so
 * any of them can be replaced on its own.
 */
import mitt, { type Emitter } from "mitt";
import type { Range } from "../edits";
import type { Edit } from "./language-pack";
import type { Level, PlayLine, Session, Summary } from "./session";

/** Every game event and the details it carries. */
export type GameEventMap = {
  "session-start": { session: Session };
  "clip-start": { clip: number };
  /** Play stopped. `line` is the line being checked, if any. */
  stop: { line: PlayLine | null; at: number };
  resume: { line: PlayLine | null };
  /** A typo was found. A rare find is at least one level above the session's. */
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
};

export type GameEventName = keyof GameEventMap;

/** The event bus. Use `on(name, handler)`, `off(name, handler)` and `on("*", handler)`. */
export type GameEvents = Emitter<GameEventMap>;

/** Create an event bus for one game. */
export const createGameEvents = (): GameEvents => mitt<GameEventMap>();
