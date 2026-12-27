/**
 * The game: the rules of play, with no screen attached.
 *
 * The app drives it: it calls `tick` with the media's time on every frame, and `stop`,
 * `submit`, `resume`, `jumpTo` and `skipClip` as the player acts. The game keeps score of
 * what happened to each line, keeps time, and announces events. The screens only draw.
 */
import { createGameEvents, type GameEvents } from "./api/events";
import type { LogEntry, PlayLine, Session, SessionClip, Summary } from "./api/session";
import { isRareFind, levelOf } from "./difficulty";
import { judgeEdit, type Range, type SameLine } from "./edits";
import { summarize } from "./stats";
import { chars } from "./text";

/** A typo counts as missed once playback has passed its line by this many seconds. */
export const GRACE = 1;

/** Where the game is: waiting for a clip, playing, stopped on a line, between clips, or done. */
export type Mode = "ready" | "playing" | "stopped" | "between" | "done";

/** A clip while it is played. */
export interface PlayClip extends Omit<SessionClip, "lines"> {
  lines: PlayLine[];
  /** The furthest time playback has reached, in seconds. */
  reached: number;
  /** Closed early by the player. */
  skipped: boolean;
}

/** The state while stopped. */
export interface StopState {
  /** The line being checked, or null if none was on screen. */
  line: PlayLine | null;
  /** The media time of the stop, in seconds. */
  at: number;
  /** The player did something: submitted, or moved to another line. */
  acted: boolean;
  /** The line can no longer be edited (already fixed, or a false alarm). */
  locked: boolean;
  /** Reached by jumping, which earns no speed credit. */
  navigated: boolean;
}

/** What a submit amounted to. */
export type SubmitResult =
  "catch" | "wrong-spot" | "false-alarm" | "too-late" | "nothing-chosen" | "ignored";

export interface GameOptions {
  events?: GameEvents;
  /** A clock in milliseconds. Default: performance.now or Date.now. */
  now?: () => number;
  /**
   * Whether a typed line counts as the original. Pass the session's standard
   * (`StandardView.same`) so a fix in any accepted form counts. Default: `checkFix`.
   */
  same?: SameLine;
}

export type Game = ReturnType<typeof createGame>;

const toPlayLine = (line: SessionClip["lines"][number]): PlayLine => ({
  ...line,
  outcome: null,
  attempts: [],
  reaction: null,
  fixed: null,
  typed: null,
  rare: false,
  replayed: false,
  time: 0,
  played: false,
});

/** Where two versions of a line first differ, as a one-character range. */
function firstDifference(a: string, b: string): Range {
  const x = chars(a);
  const y = chars(b);
  let i = 0;
  while (i < x.length - 1 && x[i] === y[i]) i++;
  return { from: i, to: i + 1 };
}

/** Start a game for a built session. */
export function createGame(session: Session, options: GameOptions = {}) {
  const events = options.events ?? createGameEvents();
  // The core has no browser types, so the steady clock is looked up by hand.
  const clock = (globalThis as { performance?: { now(): number } }).performance;
  const now = options.now ?? (() => (clock ? clock.now() : Date.now()));
  const clips: PlayClip[] = session.clips.map((c) => ({
    ...c,
    lines: c.lines.map(toPlayLine),
    reached: -Infinity,
    skipped: false,
  }));
  const log: LogEntry[] = [];

  let clipIndex = 0;
  let mode: Mode = "ready";
  let stop: StopState | null = null;
  let lastTime = 0;
  let summary: Summary | null = null;

  // ---- Time ---------------------------------------------------------------------------------
  // Time counts while a clip plays or is stopped, not while loading or between clips. Every
  // moment is also credited to one line: the line stopped on, or else the last line to start
  // before the current time, so a gap after a line counts with that line. The lines' times
  // therefore add up to the total.
  let spent = 0;
  let since: number | null = null;

  const clip = (): PlayClip => clips[clipIndex]!;

  function section(): PlayLine | null {
    if (mode === "stopped" && stop?.line) return stop.line;
    const lines = clip()?.lines ?? [];
    let at = lines[0] ?? null;
    for (const l of lines) if (l.start <= lastTime) at = l;
    return at;
  }

  function credit() {
    if (since == null) return;
    const t = now();
    const ms = t - since;
    since = t;
    spent += ms;
    const line = section();
    if (line) line.time += ms;
  }

  function timing(on: boolean) {
    credit();
    since = on ? now() : null;
  }

  /** The player stepped away (to a menu), or came back. No time is counted meanwhile. */
  function hold(on: boolean) {
    if (mode === "playing" || mode === "stopped") timing(!on);
  }

  // ---- Lines --------------------------------------------------------------------------------

  /** What a line shows now: the original once its typo has been caught. */
  const textOf = (line: PlayLine) => (line.outcome === "caught" ? line.original : line.shown);

  /** The line on screen at time t, or null between lines. */
  const lineShowing = (t: number) => clip().lines.find((l) => t >= l.start && t < l.end) ?? null;

  /** The line to check when stopping at time t: the one on screen, or one that just went. */
  const lineAt = (t: number) =>
    lineShowing(t) ??
    [...clip().lines].reverse().find((l) => t >= l.end && t - l.end < GRACE) ??
    null;

  function record(entry: LogEntry) {
    log.push(entry);
  }

  function miss(line: PlayLine) {
    const edit = line.edit!;
    line.outcome = "missed";
    record({
      type: "miss",
      line: line.index,
      kind: edit.kind,
      rule: edit.rule,
      difficulty: edit.difficulty,
    });
    events.emit("miss", { line, edit });
  }

  /** Note how far the clip has played. Typos passed by more than GRACE count as missed. */
  function progress(t: number) {
    const c = clip();
    c.reached = Math.max(c.reached, t);
    for (const line of c.lines) {
      if (line.start <= c.reached) line.played = true;
      if (line.edit && !line.outcome && c.reached > line.end + GRACE) miss(line);
    }
  }

  // ---- Playing ------------------------------------------------------------------------------

  /** Start the current clip, once its media is loaded and ready at the clip's start. */
  function startClip() {
    if (mode !== "ready") return;
    events.emit("clip-start", { clip: clipIndex });
    play();
  }

  function play() {
    mode = "playing";
    stop = null;
    timing(true);
  }

  /**
   * Call on every frame while playing, with the media's time. Returns the line to show, and
   * whether the clip has ended (which also ends it).
   */
  function tick(t: number): { line: PlayLine | null; ended: boolean } {
    if (mode !== "playing") return { line: null, ended: mode === "between" };
    credit(); // the time since the last frame belongs to the line showing then
    lastTime = t;
    progress(t);
    if (t >= clip().end + GRACE + 0.2) {
      endClip();
      return { line: null, ended: true };
    }
    return { line: lineShowing(t), ended: false };
  }

  /** Stop at time t. `line` is the line the player tapped, if they tapped one. */
  function stopAt(t: number, line?: PlayLine | null): StopState | null {
    if (mode !== "playing") return null;
    credit();
    lastTime = t;
    const chosen = line !== undefined ? line : lineAt(t);
    mode = "stopped";
    stop = { line: null, at: t, acted: false, locked: false, navigated: false };
    focus(chosen);
    events.emit("stop", { line: chosen, at: t });
    return stop;
  }

  function focus(line: PlayLine | null) {
    credit(); // time so far belongs to the line that was on screen
    stop!.line = line;
    stop!.locked = !line || line.outcome === "caught";
  }

  /**
   * Judge the stopped line. `edited` is its text now, and `marked` the selected characters,
   * which count when nothing was typed.
   */
  function submit(edited: string, marked: Range | null = null): SubmitResult {
    const st = stop;
    if (mode !== "stopped" || !st?.line || st.locked) return "ignored";
    const line = st.line;
    if (line.outcome === "missed") {
      st.locked = true;
      events.emit("too-late", { line, edit: line.edit! });
      return "too-late";
    }
    const verdict = judgeEdit(
      { original: line.original, shown: textOf(line), edit: line.outcome ? null : line.edit },
      edited,
      marked,
      options.same,
    );
    if (verdict.result === "none") {
      events.emit("nothing-chosen", { line });
      return "nothing-chosen";
    }
    line.attempts.push({ text: edited, result: verdict.result });
    st.acted = true;

    if (verdict.result === "catch") {
      const edit = line.edit!;
      const window = line.end - line.start + GRACE;
      line.outcome = "caught";
      line.reaction = st.navigated || line.replayed ? window : Math.max(0, st.at - line.start);
      line.fixed = verdict.fixed;
      if (verdict.fixed !== null) line.typed = edited;
      line.rare = isRareFind(edit.difficulty);
      st.locked = true;
      record({
        type: "catch",
        line: line.index,
        kind: edit.kind,
        rule: edit.rule,
        difficulty: edit.difficulty,
        reaction: line.reaction,
        window,
        rare: line.rare,
      });
      events.emit("catch", {
        line,
        edit,
        reaction: line.reaction,
        rare: line.rare,
        level: levelOf(edit.difficulty),
      });
      if (verdict.fixed !== null) {
        record({ type: "fix", line: line.index, correct: verdict.fixed });
        events.emit("fix", { line, edit, correct: verdict.fixed });
      }
    } else if (verdict.result === "wrong-spot") {
      const range =
        marked && marked.to > marked.from ? marked : firstDifference(textOf(line), edited);
      record({ type: "wrong-spot", line: line.index, range });
      events.emit("wrong-spot", { line, range });
    } else {
      st.locked = true;
      record({ type: "false-alarm", line: line.index });
      events.emit("false-alarm", { line });
    }
    return verdict.result;
  }

  /**
   * Leaving a line that was changed but not submitted (by playing on, jumping, skipping or
   * quitting) submits the change, as if the player had pressed Enter.
   */
  function commitPending(edited: string | null) {
    const st = stop;
    if (mode !== "stopped" || !st?.line || st.locked || edited == null) return;
    if (edited !== textOf(st.line)) submit(edited);
  }

  /** Play on after a stop. Pass the line's current text, so a pending change is judged. */
  function resume(edited: string | null = null) {
    if (mode !== "stopped") return;
    commitPending(edited);
    if (!stop!.acted) {
      record({ type: "idle-stop", line: stop!.line?.index ?? null });
      events.emit("idle-stop", { line: stop!.line });
    }
    events.emit("resume", { line: stop!.line });
    play();
  }

  /**
   * Move to line `index` of the clip. The app seeks the media to the returned line's start.
   * Lines seen again after jumping back earn no speed credit. Jumping forward past a typo
   * misses it.
   */
  function jumpTo(index: number, edited: string | null = null): PlayLine | null {
    if (mode !== "playing" && mode !== "stopped") return null;
    const c = clip();
    const line = c.lines[Math.max(0, Math.min(c.lines.length - 1, index))]!;
    commitPending(edited);
    credit();
    for (const l of c.lines) if (l.start >= line.start && l.start < c.reached) l.replayed = true;
    lastTime = line.start;
    progress(line.start + 0.02);
    if (mode === "stopped") {
      stop!.acted = true;
      stop!.navigated = true;
      focus(line);
    }
    return line;
  }

  /** The index of the current line, or a half-way value between two lines. */
  function currentIndex(t: number): number {
    const lines = clip().lines;
    if (mode === "stopped" && stop?.line) return lines.indexOf(stop.line);
    const on = lines.findIndex((l) => t >= l.start && t < l.end);
    if (on >= 0) return on;
    const after = lines.findIndex((l) => l.start > t);
    return after < 0 ? lines.length - 0.5 : after - 0.5;
  }

  function endClip() {
    timing(false);
    mode = "between";
    events.emit("clip-end", { clip: clipIndex });
  }

  /**
   * Close the current clip early. Typos already on screen or passed count as missed; lines
   * that never played are left out of the results.
   */
  function closeClip(edited: string | null) {
    const c = clip();
    commitPending(edited);
    if (mode === "stopped" && !stop!.acted) {
      record({ type: "idle-stop", line: stop!.line?.index ?? null });
      events.emit("idle-stop", { line: stop!.line });
    }
    timing(false);
    c.skipped = c.reached < c.end;
    for (const line of c.lines)
      if (line.edit && !line.outcome && line.start <= c.reached) miss(line);
    stop = null;
  }

  /** Skip the rest of the clip. Returns true if another clip follows. */
  function skipClip(edited: string | null = null): boolean {
    if (mode === "done" || mode === "ready") return false;
    if (mode !== "between") closeClip(edited);
    return nextClip();
  }

  /** Move on from a finished clip. Returns true if another clip follows. */
  function nextClip(): boolean {
    if (clipIndex + 1 < clips.length) {
      clipIndex++;
      mode = "ready";
      stop = null;
      lastTime = 0;
      return true;
    }
    finish();
    return false;
  }

  /** End the session now, and work out the summary. */
  function finish(edited: string | null = null): Summary {
    if (summary) return summary;
    if (mode === "playing" || mode === "stopped") closeClip(edited);
    timing(false);
    mode = "done";
    const characters = played().reduce((n, l) => n + chars(l.original).length, 0);
    summary = summarize(log, { seconds: spent / 1000, characters });
    events.emit("session-end", { summary });
    return summary;
  }

  /** Every line that played, in order. */
  const played = () => clips.flatMap((c) => c.lines.filter((l) => l.played));

  return {
    session,
    events,
    clips,
    log,
    get clipIndex() {
      return clipIndex;
    },
    get mode() {
      return mode;
    },
    get stop() {
      return stop;
    },
    /** Milliseconds spent playing so far. */
    get spent() {
      return spent;
    },
    clip,
    textOf,
    lineShowing,
    lineAt,
    currentIndex,
    startClip,
    tick,
    stopAt,
    hold,
    submit,
    resume,
    jumpTo,
    skipClip,
    nextClip,
    finish,
    played,
  };
}
