/**
 * Rush, and the daily climb and trial, which are Rush on set sections: the rules of play,
 * with no screen attached.
 *
 * A stretch of lines plays from start to end, whatever the player does: nobody can fail. Each
 * line shows until two more have started, in one of two fixed slots. All leave at the end of a
 * scene, once the player goes on to the next. The player taps a typo,
 * or the gap where a word is missing, before its line leaves. A miss or a wrong tap ends the
 * streak and counts against the score. The app calls `tick` with the media's time on every
 * frame and `tap` when the player taps a character.
 */
import { createGameEvents, type GameEvents } from "./api/events";
import type { Edit } from "./api/game-pack";
import { isRareFind, levelOf, type SectionScore } from "./difficulty";
import type { Range } from "./edits";
import { GRACE } from "./game";
import { compose, overlap, tapAt, type PlacedTypo, type WordFinder, wordsOf } from "./marks";
import type { PlannedLine } from "./plan";
import { breakTimes, PADDING } from "./reading";
import { sceneBreaks } from "./scenes";
import { chars, isLetter } from "./text";

/** How a line ended up. */
export type RushLineState = "waiting" | "showing" | "caught" | "missed" | "clean" | "false-alarm";

/** A typo in a line being played. */
export interface RushTypo extends PlacedTypo {
  hit: boolean;
  /** Seconds its line had been on screen when it was hit, pauses included. */
  reaction: number | null;
}

/** A line while it is played. */
export interface RushLine extends PlannedLine {
  /** Its place in the run, from 0. Even lines use the first slot, odd lines the second. */
  number: number;
  marks: RushTypo[];
  /** The text it shows now, and where each typo is in it. */
  shown: string;
  zones: Range[];
  state: RushLineState;
}

/** One typo, as the results show it. */
export interface RunTypo {
  /** The original line, when it is said, and the typo's edit to it. */
  original: string;
  start: number;
  end: number;
  edit: Edit;
  /** Caught; found but not fixed (Hunt); or missed. */
  outcome: "caught" | "found" | "missed";
  /** What the player typed, when they edited the line (Hunt). */
  typed?: string;
  /** Seconds from its line appearing to the catch (Rush). */
  reaction?: number;
}

/** How a run went. */
export interface RushResult {
  /** Every line played: the player did not end the run early. */
  complete: boolean;
  /** The typos in the lines that played, in order, and how many the whole run holds. */
  typos: RunTypo[];
  planted: number;
  /** How each section went, in order. */
  sections: SectionScore[];
  wrongTaps: number;
  /** The most typos caught in a row. */
  streak: number;
  /** Seconds of speech that played. */
  seconds: number;
  /** Characters in the lines that played. */
  characters: number;
}

export interface RushOptions {
  /** How to find the words a tap reaches: the planter's `words`. Default: between spaces. */
  words?: WordFinder;
  events?: GameEvents;
}

/** "Two lines on screen": a line leaves when the one after the next starts. */
const SLOTS = 2;

export type Rush = ReturnType<typeof createRush>;

/** Start a run of planned lines (see `Planter.run`). */
export function createRush(planned: readonly PlannedLine[], options: RushOptions = {}) {
  const events = options.events ?? createGameEvents();
  const { words = wordsOf } = options;
  const lines: RushLine[] = planned.map((p, number) => {
    const marks = p.typos.map((edit) => ({ edit, on: true, hit: false, reaction: null }));
    return { ...p, number, marks, ...shownOf(p.original, marks), state: "waiting" };
  });
  const sceneEnds = new Map(sceneBreaks(lines).map((b) => [b.after, b]));
  const sectionCount = (lines.at(-1)?.section ?? 0) + 1;
  const scores: SectionScore[] = Array.from({ length: sectionCount }, () => ({
    typos: 0,
    caught: 0,
    wrongTaps: 0,
  }));

  let current = -1;
  let section = 0;
  /** The last line of the scene that ended last: it and those before it have left. */
  let cleared = -1;
  /** The media's time, and the seconds it has been held at pauses, as of the last tick. */
  let clock = { at: 0, held: 0 };
  /** The seconds held when each line on screen appeared, by line number. */
  const heldAt = new Map<number, number>();
  let streak = 0;
  let best = 0;
  let over = false;

  function shownOf(original: string, marks: readonly PlacedTypo[]) {
    const { text, zones } = compose(original, marks);
    return { shown: text, zones };
  }

  /** A line leaving the screen: a typo still in it is missed. */
  function settle(line: RushLine | undefined) {
    if (!line || line.state !== "showing") return;
    const left = line.marks.flatMap((m, k) => (m.on ? [line.zones[k]!] : []));
    if (!left.length) {
      line.state = line.marks.length ? "caught" : "clean";
      return;
    }
    line.state = "missed";
    events.emit("line-missed", { line: line.number, ranges: left });
    streak = 0;
  }

  function newSection(line: RushLine) {
    section = line.section;
    const before = lines[line.number - 1];
    events.emit("stage", {
      stage: section + 1,
      of: sectionCount,
      hot: line.hot,
      spike: line.hot && !before?.hot,
    });
  }

  function advance() {
    current++;
    const line = lines[current]!;
    if (sceneEnds.has(current - 1)) clearUpTo(current - 1);
    line.state = "showing";
    heldAt.set(current, clock.held);
    settle(lines[current - SLOTS]);
    if (line.section > section) newSection(line);
  }

  /** Lines on screen now, oldest first: at most two. */
  const showing = () => lines.slice(Math.max(cleared + 1, current - SLOTS + 1), current + 1);

  /** Every line up to this one leaves the screen. */
  function clearUpTo(number: number) {
    for (const line of showing()) if (line.number <= number) settle(line);
    cleared = Math.max(cleared, number);
  }

  function finish(): RushResult {
    if (!over) {
      over = true;
      for (const line of showing())
        if (line.state === "showing")
          line.state = line.marks.some((m) => m.on)
            ? "missed"
            : line.marks.length
              ? "caught"
              : "clean";
      events.emit("run-end", {});
    }
    const played = lines.slice(0, current + 1);
    let seconds = 0;
    for (const l of played) seconds += Math.max(0, l.end - l.start);
    return {
      complete: current === lines.length - 1,
      typos: played.flatMap((l) =>
        l.marks.map((m) => ({
          original: l.original,
          start: l.start,
          end: l.end,
          edit: m.edit,
          outcome: m.hit ? ("caught" as const) : ("missed" as const),
          ...(m.reaction !== null && { reaction: m.reaction }),
        })),
      ),
      planted: lines.reduce((sum, l) => sum + l.marks.length, 0),
      sections: scores.map((score, i) => {
        const marks = played.flatMap((l) => (l.section === i ? l.marks : []));
        return { ...score, typos: marks.length, caught: marks.filter((m) => m.hit).length };
      }),
      wrongTaps: scores.reduce((sum, s) => sum + s.wrongTaps, 0),
      streak: best,
      seconds,
      characters: played.reduce((sum, l) => sum + chars(l.original).length, 0),
    };
  }

  /** The player found typo `k` of `line`. */
  function catchMark(line: RushLine, k: number): "hit" {
    const mark = line.marks[k]!;
    const range = line.zones[k]!;
    mark.on = false;
    mark.hit = true;
    const shownFor = clock.at - line.start;
    const held = clock.held - (heldAt.get(line.number) ?? 0);
    mark.reaction = Math.max(0, shownFor + held);
    Object.assign(line, shownOf(line.original, line.marks));
    if (!line.marks.some((m) => m.on)) line.state = "caught";
    streak++;
    best = Math.max(best, streak);
    const { difficulty } = mark.edit;
    events.emit("hit", {
      line: line.number,
      range,
      level: levelOf(difficulty),
      rare: isRareFind(difficulty),
    });
    return "hit";
  }

  /**
   * A word dropped at the end of a line sits just before the next line's first word, and one
   * dropped at the start sits just after the last word of the line before, so a tap on that
   * word finds it too. The typo's line must still be on screen.
   */
  function besideEdge(tapped: RushLine, reach: Range): { line: RushLine; k: number } | null {
    const word = words(tapped.shown);
    const first = word[0];
    const last = word.at(-1);
    const onScreen = showing();
    for (const [other, atEnd, edge] of [
      [lines[tapped.number - 1], true, first],
      [lines[tapped.number + 1], false, last],
    ] as const) {
      if (!other || !edge || !onScreen.includes(other) || other.state !== "showing") continue;
      if (!overlap(edge, reach)) continue;
      const k = other.marks.findIndex((m, i) => m.on && droppedAtEdge(other, i, atEnd));
      if (k >= 0) return { line: other, k };
    }
    return null;
  }

  /** Whether typo `k` of `line` dropped the last word of the line (or the first). */
  function droppedAtEdge(line: RushLine, k: number, atEnd: boolean): boolean {
    const { start, end, replacement } = line.marks[k]!.edit;
    if (replacement !== "") return false;
    const c = chars(line.original);
    const rest = atEnd ? c.slice(end) : c.slice(0, start);
    return !rest.some((ch) => isLetter(ch));
  }

  return {
    events,
    lines,
    get current() {
      return current;
    },
    /** Sections the run has, and the one it is in, from 0. */
    sections: sectionCount,
    get section() {
      return section;
    },
    /** Typos caught so far. */
    get caught() {
      return lines.reduce((sum, l) => sum + l.marks.filter((m) => m.hit).length, 0);
    },
    /**
     * When to pause after each line, in media seconds (see `breakTimes`), and for how long:
     * Infinity to wait until the player goes on. The media goes back to `from` if it has passed
     * it. The last line of a scene has `to` instead, where the next scene starts: once the
     * player goes on, call `leaveScene` and seek there.
     */
    breaks: breakTimes(lines, PADDING).map(
      (rest, i): { at: number; seconds: number; from?: number; to?: number } => {
        const end = sceneEnds.get(i);
        return end
          ? { at: end.at, seconds: Infinity, to: end.to }
          : { ...rest, seconds: lines[i]!.pause };
      },
    ),
    /** The player goes on to the next scene, so the lines on screen leave. */
    leaveScene() {
      if (!over && sceneEnds.has(current)) clearUpTo(current);
    },
    get streak() {
      return streak;
    },
    showing,

    /**
     * The media is at `t` seconds: show lines that have started and settle those that left.
     * `held` is how long, in seconds, the media has been held at pauses so far, so reactions
     * count them. Returns true once the run is past its last line.
     */
    tick(t: number, held = 0): boolean {
      if (over) return true;
      clock = { at: t, held };
      while (current + 1 < lines.length && t >= lines[current + 1]!.start) advance();
      const last = lines.at(-1);
      if (!last) return true;
      if (current === lines.length - 1 && t > last.end + GRACE) {
        for (const line of showing()) settle(line);
        return true;
      }
      return false;
    },

    /** The player tapped character `index` of line `number`. */
    tap(number: number, index: number): "hit" | "wrong" | "ignored" {
      const line = lines[number];
      if (over || !line || line.state !== "showing") return "ignored";
      if (!showing().includes(line)) return "ignored";
      const reach = tapAt(line.shown, index, words);
      if (!reach) return "ignored";
      const own = line.marks.findIndex((m, i) => m.on && overlap(line.zones[i]!, reach));
      if (own >= 0) return catchMark(line, own);
      const beside = besideEdge(line, reach);
      if (beside) return catchMark(beside.line, beside.k);
      scores[line.section]!.wrongTaps++;
      events.emit("wrong-tap", { line: number, range: { from: reach.from, to: reach.to } });
      if (!line.marks.length) line.state = "false-alarm";
      streak = 0;
      return "wrong";
    },

    finish,
  };
}
