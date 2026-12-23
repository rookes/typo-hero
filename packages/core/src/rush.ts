/**
 * Rush, and the daily climb, which is Rush on a set stretch: the rules of play, with no
 * screen attached.
 *
 * A stretch of lines plays without stopping. Each line shows until two more have started,
 * in one of two fixed slots. The player taps a typo, or the gap where a word is missing,
 * before its line leaves. A miss or a wrong tap costs a life; reaching a new level gives
 * one back. The app calls `tick` with the media's time on every frame and `tap` when the
 * player taps a character.
 */
import { createGameEvents, type GameEvents } from "./api/events";
import type { Edit } from "./api/game-pack";
import type { Level } from "./api/session";
import type { Range } from "./edits";
import { GRACE } from "./game";
import { compose, overlap, tapAt, type PlacedTypo, type WordFinder, wordsOf } from "./marks";
import { EXTRA_TYPOS, type PlannedLine } from "./plan";
import { breakTimes } from "./reading";
import { isRareFind } from "./stats";
import { chars, isLetter } from "./text";

/** How a line ended up. */
export type RushLineState = "waiting" | "showing" | "caught" | "missed" | "clean" | "false-alarm";

/** A typo in a line being played. */
export interface RushTypo extends PlacedTypo {
  hit: boolean;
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
  /** The original line, the typo's edit to it, and the level it played at. */
  original: string;
  edit: Edit;
  level: Level;
  /** Caught; found but not fixed (Hunt); or missed. */
  outcome: "caught" | "found" | "missed";
  /** What the player typed, when they edited the line (Hunt). */
  typed?: string;
}

/** How a run went. */
export interface RushResult {
  startLevel: Level;
  /** The level of the last line that played. */
  reached: Level;
  /** Played every line without running out of lives. */
  cleared: boolean;
  typos: RunTypo[];
  wrongTaps: number;
  /** The most typos caught in a row. */
  streak: number;
  /** Seconds of speech that played, at the speeds it played. */
  seconds: number;
  /** Characters in the lines that played. */
  characters: number;
}

export interface RushOptions {
  /** Default 3. */
  lives?: number;
  /** Give a lost life back at each new level. Default true. */
  lifeBack?: boolean;
  /** The chance of several typos a line, by level, to know where the spike is. */
  extraTypos?: readonly number[];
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
  const most = options.lives ?? 3;
  const { lifeBack = true, extraTypos = EXTRA_TYPOS, words = wordsOf } = options;
  const lines: RushLine[] = planned.map((p, number) => {
    const marks = p.typos.map((edit) => ({ edit, on: true, hit: false }));
    return { ...p, number, marks, ...shownOf(p.original, marks), state: "waiting" };
  });
  const startLevel = lines[0]?.level ?? 1;

  let current = -1;
  let lives = most;
  let level: Level = startLevel;
  // Each level is paced as a whole (see `Planter.run`): its lines share a speed and a pause.
  let rate = lines[0]?.rate ?? 1;
  let streak = 0;
  let best = 0;
  let wrongTaps = 0;
  let over = false;

  function shownOf(original: string, marks: readonly PlacedTypo[]) {
    const { text, zones } = compose(original, marks);
    return { shown: text, zones };
  }

  const hot = (lv: Level) => (extraTypos[lv - 1] ?? 0) > 0;

  function loseLife() {
    streak = 0;
    lives = Math.max(0, lives - 1);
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
    loseLife();
  }

  function levelUp(to: Level, next: number) {
    level = to;
    const faster = next > rate;
    rate = next;
    const back = lifeBack && lives > 0 && lives < most;
    if (back) lives++;
    const spike = hot(to) && !hot((to - 1) as Level);
    events.emit("level-up", { level: to, spike, hot: hot(to), faster, lifeBack: back });
  }

  function advance() {
    current++;
    const line = lines[current]!;
    line.state = "showing";
    settle(lines[current - SLOTS]);
    if (lives > 0 && line.level > level) levelUp(line.level, line.rate);
  }

  /** Lines on screen now, oldest first: at most two. */
  const showing = () => lines.slice(Math.max(0, current - SLOTS + 1), current + 1);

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
    for (const l of played) seconds += Math.max(0, l.end - l.start) / l.rate;
    return {
      startLevel,
      reached: level,
      cleared: lives > 0 && current === lines.length - 1,
      typos: played.flatMap((l) =>
        l.marks.map((m) => ({
          original: l.original,
          edit: m.edit,
          level: l.level,
          outcome: m.hit ? ("caught" as const) : ("missed" as const),
        })),
      ),
      wrongTaps,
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
    Object.assign(line, shownOf(line.original, line.marks));
    if (!line.marks.some((m) => m.on)) line.state = "caught";
    streak++;
    best = Math.max(best, streak);
    const rare = isRareFind(mark.edit.difficulty, line.level);
    events.emit("hit", { line: line.number, range, level: line.level, rare });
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

  /** Typo `k` of `line` drops text at the end of the line (or its start), leaving no letters after it (or before it, at the start). */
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
    get lives() {
      return lives;
    },
    /** The most lives a run can have. */
    maxLives: most,
    get level() {
      return level;
    },
    /** How fast the media should play now. */
    get rate() {
      return rate;
    },
    /** When to pause after each line, in media seconds, and for how long (see `breakTimes`). */
    breaks: breakTimes(lines).map((at, i) => ({ at, seconds: lines[i]!.pause })),
    get streak() {
      return streak;
    },
    /** Out of lives, or past the last line. */
    get over() {
      return over || lives <= 0;
    },
    showing,

    /**
     * The media is at `t` seconds: show lines that have started and settle those that left.
     * Returns true once the run is over (out of lives, or past the last line).
     */
    tick(t: number): boolean {
      if (over || lives <= 0) return true;
      while (current + 1 < lines.length && t >= lines[current + 1]!.start) {
        advance();
        if (lives <= 0) return true;
      }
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
      if (over || lives <= 0 || !line || line.state !== "showing") return "ignored";
      if (!showing().includes(line)) return "ignored";
      const reach = tapAt(line.shown, index, words);
      if (!reach) return "ignored";
      const own = line.marks.findIndex((m, i) => m.on && overlap(line.zones[i]!, reach));
      if (own >= 0) return catchMark(line, own);
      const beside = besideEdge(line, reach);
      if (beside) return catchMark(beside.line, beside.k);
      wrongTaps++;
      events.emit("wrong-tap", { line: number, range: { from: reach.from, to: reach.to } });
      if (!line.marks.length) line.state = "false-alarm";
      loseLife();
      return "wrong";
    },

    finish,
  };
}
