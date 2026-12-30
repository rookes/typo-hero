/**
 * Playing Last Word: joins the round (in the core), the media player and the screen. Each
 * line's scene plays once by itself and stops where the line ends; after that it plays only
 * when the player asks, from whichever line they choose. The first waits for a press, since the
 * player has just arrived. There is no clock.
 */
import {
  type Blank,
  type LastWordGuess,
  type LastWordLine,
  type LastWordResult,
  PADDING,
  SCENE,
  type PlayerPlugin,
} from "@typo-hero/core";
import { m } from "../../paraglide/messages.js";
import type { Mark } from "../cards";
import type { Prepared } from "../prepare";
import { createStretcher } from "./stretch";

/** How fast the slow replay goes. */
const SLOW = 0.75;
/** How many more lines "Earlier" reaches back. */
const EARLIER = 3;

/** A stretch shorter than this is hard to follow, so it starts sooner, in seconds. */
const LEAST = 2;

/**
 * What to hear: the scene up to the line, from its start or the line last chosen; only what is
 * new in it since the line before; the line alone, or slowly; or the line and what follows it.
 */
export type Heard = "scene" | "new" | "line" | "slow" | "rest";

/** What to play: from one line to another, by position. A line alone needs no silence before it. */
interface Asked {
  first: number;
  last: number;
  alone?: boolean;
  slow?: boolean;
}

/** An ending named earlier in the round, or missed, in a line that shows again. */
export interface PastEnding {
  from: number;
  to: number;
  particles: string[];
  mark: Mark;
}

export interface LastWordState {
  loading: boolean;
  /** Something was asked for, and does not play yet, or has stopped to load more. */
  starting: boolean;
  /** Ready to start on a press: it has loaded, or the browser wants a tap before sound. */
  needsTap: boolean;
  /** Something has played, so the picture is worth showing. */
  begun: boolean;
  error: string | null;
  line: LastWordLine | null;
  blanks: readonly Blank[];
  guessesLeft: number;
  /** The line is finished, and its endings show. */
  done: boolean;
  /** The lines before it that show, in order, each with its endings if it was played. */
  context: { index: number; text: string; endings: PastEnding[] }[];
  /** There are lines before those, in the same scene. */
  more: boolean;
  /** Once it is finished, the lines that end its scene, if it is the last one in it. */
  after: { index: number; text: string }[];
  /** The position of the line being heard, if any. */
  speaking: number | null;
  playing: boolean;
  /** The player opened the menu, and nothing plays. */
  held: boolean;
  /** How each finished line went, in order, and the particles that end it. */
  marks: Mark[];
  ends: string[][];
  total: number;
}

export interface LastWordPlayOptions {
  prepared: Extract<Prepared, { mode: "last-word" }>;
  players: readonly PlayerPlugin<HTMLElement>[];
  mediaHost: HTMLElement;
  onState(state: LastWordState): void;
  onDone(result: LastWordResult): void;
}

export type LastWordPlay = ReturnType<typeof createLastWordPlay>;

/** An ending's mark: caught on the first guess, found later, or missed. */
export const markOf = ({ result }: Pick<Blank, "result">): Mark =>
  result === "first" ? "caught" : result === "later" ? "found" : "missed";

/** A line's mark: that of its worst ending. */
export function lineMark(blanks: readonly Blank[]): Mark {
  const marks = blanks.map(markOf);
  return marks.includes("missed") ? "missed" : marks.includes("found") ? "found" : "caught";
}

export function createLastWordPlay(options: LastWordPlayOptions) {
  const { prepared, onState, onDone } = options;
  const { round, cues } = prepared;
  const media = prepared.source.media;
  const plugin = options.players.find((p) => p.canPlay(media));
  if (!plugin) throw new Error(m.error_no_player());
  const player = plugin.create(options.mediaHost);

  let loading = true;
  let starting = false;
  let needsTap = false;
  let begun = false;
  let error: string | null = null;
  let closed = false;
  let over = false;
  let from = round.line?.context ?? 0;
  /** Where a replay starts: the first line that shows, or the one the player chose. */
  let replay = from;
  let speaking: number | null = null;
  let playing = false;
  let waiting = false;
  let held = false;
  /** What was asked for last, and whether the menu cut it off. */
  let asked: Asked = { first: from, last: round.line?.index ?? 0 };
  let cut = false;

  const stretcher = createStretcher(player, () => {
    if (closed) return;
    const line = round.line;
    let now: number | null = null;
    if (stretcher.playing && line) {
      const t = player.time();
      // Only the lines asked for, as the lead-in may touch the one before them.
      for (let i = asked.first; i <= asked.last; i++)
        if (t >= cues[i]!.start - 0.05 && t < cues[i]!.end) now = i;
    }
    if (now === speaking && stretcher.playing === playing && stretcher.waiting === waiting) return;
    speaking = now;
    playing = stretcher.playing;
    waiting = stretcher.waiting;
    changed();
  });

  const state = (): LastWordState => {
    const line = round.line;
    return {
      loading,
      starting: starting || waiting,
      needsTap,
      begun,
      error,
      line,
      // Copies: the round updates its own blanks in place, which the screen cannot notice.
      blanks: round.blanks.map((b) => ({ ...b, guesses: [...b.guesses] })),
      guessesLeft: round.guessesLeft,
      done: round.done,
      context: line
        ? cues.slice(from, line.index).map(({ text }, i) => ({
            index: from + i,
            text,
            endings: endingsPlayed(from + i),
          }))
        : [],
      more: from > (line?.scene ?? 0),
      after:
        line && round.done
          ? cues
              .slice(line.index + 1, line.until + 1)
              .map(({ text }, i) => ({ index: line.index + 1 + i, text }))
          : [],
      speaking,
      playing,
      held,
      marks: round.finished.map((f) => lineMark(f.blanks)),
      ends: round.finished.map((f) => f.line.endings.at(-1)?.particles ?? []),
      total: round.lines.length,
    };
  };
  const changed = () => onState(state());

  function endingsPlayed(index: number): PastEnding[] {
    const blanks = round.finished.find((f) => f.line.index === index)?.blanks ?? [];
    return blanks.map((blank) => ({ ...blank.ending, mark: markOf(blank) }));
  }

  function askedOf(what: Heard, { index, until }: LastWordLine): Asked {
    if (what === "scene") return { first: replay, last: index };
    if (what === "rest") return { first: index, last: until, alone: true };
    if (what !== "new") return { first: index, last: index, alone: true, slow: what === "slow" };
    // The lines up to the last one played were heard then.
    const heard = round.finished.at(-1)?.line.index ?? -1;
    return { first: Math.max(from, heard + 1), last: index };
  }

  /**
   * Where to play from: a little before the first line, and sooner if there is little to hear. A
   * line by itself starts at once, but what leads up to one takes in the silence before it.
   */
  function startAt({ first, alone }: Asked, line: LastWordLine): number {
    const { start } = cues[first]!;
    const silence = start - Math.max(line.earliest, cues[first - 1]?.end ?? 0);
    const lead = alone ? PADDING : Math.min(silence, SCENE.lead);
    return Math.max(line.earliest, Math.min(start - Math.max(PADDING, lead), line.end - LEAST));
  }

  /** Where to stop: as the line ends, before it gives away the next, or a little after a scene. */
  function endAt({ last }: Asked, line: LastWordLine): number {
    if (last === line.index) return line.end;
    return Math.min(cues[last]!.end + SCENE.tail, cues[last + 1]?.start ?? Infinity);
  }

  const hear = async (what: Heard) => {
    if (round.line) await run(askedOf(what, round.line));
  };

  async function run(what: Asked) {
    const line = round.line;
    if (!line || over || closed || loading) return;
    asked = what;
    const [start, to] = [startAt(what, line), endAt(what, line)];
    starting = true;
    needsTap = false;
    changed();
    try {
      // False when something else was asked for meanwhile, which is then what is starting.
      if (!(await stretcher.play({ from: start, to, rate: what.slow ? SLOW : 1 }))) return;
      begun = true;
    } catch {
      needsTap = true;
    }
    starting = false;
    if (!closed) changed();
  }

  /** Show a line that was just finished, and play it whole, with the end of its scene if it is next. */
  function reviewed() {
    changed();
    void hear("rest");
  }

  return {
    round,
    get state() {
      return state();
    },

    async start() {
      changed();
      try {
        await player.load(media, round.line ? startAt(asked, round.line) : 0);
      } catch (problem) {
        if (closed) return;
        error = problem instanceof Error ? problem.message : String(problem);
        loading = false;
        return changed();
      }
      if (closed) return;
      loading = false;
      needsTap = true;
      changed();
    },

    hear,

    /** Play from a line that shows, or stop if it is the one being heard. */
    async hearFrom(index: number) {
      const { line } = round;
      if (!line) return;
      if (stretcher.playing && speaking === index) return stretcher.stop();
      if (index > line.index) return run({ first: index, last: line.until });
      replay = index;
      await hear("scene");
    },

    /** Stop what is playing, or play the scene again. */
    toggle() {
      if (stretcher.playing) stretcher.stop();
      else void hear("scene");
    },

    /** Reach a few lines further back, and play from there. */
    earlier() {
      from = replay = Math.max(round.line?.scene ?? 0, from - EARLIER);
      changed();
      void hear("scene");
    },

    /** Guess the open blanks: one list of particles for each blank, in order. */
    guess(guesses: readonly (readonly string[])[]): LastWordGuess {
      const guess = round.guess(guesses);
      if (guess.done && guess.result !== "ignored") reviewed();
      else changed();
      return guess;
    },

    reveal() {
      round.reveal();
      reviewed();
    },

    /**
     * Go on to the next line, or to the results after the last. Lines that were just heard show
     * again, and can be played, but only what comes after them plays by itself.
     */
    next() {
      const line = round.next();
      if (!line) return this.quit();
      from = replay = line.context;
      speaking = null;
      changed();
      void hear("new");
    },

    /** The menu opened, and what plays stops, or it closed, and that plays again. */
    hold(on: boolean) {
      if (held === on || over) return;
      held = on;
      if (on) {
        cut = starting || stretcher.playing;
        starting = false;
        stretcher.stop();
      } else if (cut) void run(asked);
      changed();
    },

    quit() {
      if (over) return;
      over = true;
      stretcher.stop();
      onDone(round.finish());
    },

    destroy() {
      closed = true;
      stretcher.stop();
      player.destroy();
    },
  };
}
