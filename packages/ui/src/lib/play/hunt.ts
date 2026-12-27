/**
 * Playing a Hunt: the clock, the narration and the page, joining the hunt (in the core), the
 * media player and the screen. The narration plays the page's lines on its own and loops;
 * it only jumps when the player asks to hear a line. Editing happens on the screen, which
 * hands each finished line to `submit`.
 *
 * Plain TypeScript, outside Svelte, because it needs exact control of timing.
 */
import {
  compose,
  type HuntLine,
  type HuntResult,
  type HuntVerdict,
  type Level,
  levelOf,
  type PlayerPlugin,
} from "@typo-hero/core";
import { m } from "../../paraglide/messages.js";
import { showsPicture, type Prepared } from "../prepare";
import type { Marks } from "./words";

/** A fixed line's marks: the words each of its typos' fixes restored. */
const restoredMarks = (line: HuntLine): Marks =>
  compose(
    line.original,
    line.typos.map((edit) => ({ edit, on: false })),
  ).zones.map((zone, i) => ({
    ...zone,
    kind: "found" as const,
    level: levelOf(line.typos[i]!.difficulty),
  }));

/** How long a cleared page stays before the next. */
const CLEARED_MS = 750;

export interface HuntRow {
  number: number;
  text: string;
  start: number;
  result: "fixed" | "found" | null;
  /** The words a fix restored, to mark as found. */
  marks: Marks;
}

export interface HuntState {
  loading: boolean;
  /** Ready to start on a press: a video has loaded, or the browser wants a tap before sound. */
  needsTap: boolean;
  error: string | null;
  /** Seconds left, and the share of a full clock they fill. */
  time: number;
  share: number;
  page: number;
  rows: HuntRow[];
  /** Each typo on the page, in order: its fruit, and whether it is hidden, found or fixed. */
  slots: { level: Level; state: "hidden" | "found" | "fixed" }[];
  /** The line the narration is reading, if any. */
  reading: number | null;
  listening: boolean;
  cleared: boolean;
  /** The player opened the menu, and the clock and the narration wait. */
  held: boolean;
}

export interface HuntPlayOptions {
  prepared: Extract<Prepared, { mode: "hunt" }>;
  players: readonly PlayerPlugin<HTMLElement>[];
  mediaHost: HTMLElement;
  onState(state: HuntState): void;
  onDone(result: HuntResult): void;
}

export type HuntPlay = ReturnType<typeof createHuntPlay>;

/** The clock bar is full at this many seconds. */
const FULL = 60;

export function createHuntPlay(options: HuntPlayOptions) {
  const { prepared, onState, onDone } = options;
  const { hunt } = prepared;
  const media = prepared.source.media;
  const plugin = options.players.find((p) => p.canPlay(media));
  if (!plugin) throw new Error(m.error_no_player());
  const player = plugin.create(options.mediaHost);

  let frame = 0;
  let last = 0;
  let loading = true;
  /** The media was asked to play from the start, or by a tap, and does not play yet. */
  let starting = false;
  let needsTap = false;
  let error: string | null = null;
  let listening = true;
  let held = false;
  let closed = false;
  let over = false;
  let reading: number | null = null;
  let shownSecond = -1;
  let next: ReturnType<typeof setTimeout> | undefined;
  /** Moving back to the page's first line, so the loop does not ask twice. */
  let restarting = false;
  /** The clock runs, which it does from the first moment the media plays. */
  let running = false;

  function restart(at: number, andPlay = false) {
    restarting = true;
    void player
      .seek(at)
      .then(() => (andPlay && listening && !held ? playMedia() : true))
      .finally(() => (restarting = false));
  }

  const state = (): HuntState => {
    const page = hunt.page;
    return {
      loading: loading || starting,
      needsTap,
      error,
      time: hunt.time,
      share: Math.min(1, hunt.time / FULL),
      page: page.number,
      rows: page.lines.map((l) => ({
        number: l.number,
        text: l.shown,
        start: l.start,
        result: l.result,
        marks: l.result === "fixed" ? restoredMarks(l) : [],
      })),
      slots: page.lines.flatMap((l) =>
        l.typos.map(({ difficulty }) => ({
          level: levelOf(difficulty),
          state: l.result ?? ("hidden" as const),
        })),
      ),
      reading,
      listening,
      cleared: hunt.cleared,
      held,
    };
  };
  const changed = () => onState(state());

  function loop() {
    running = true;
    cancelAnimationFrame(frame);
    last = performance.now();
    const step = (now: number) => {
      tick(now);
      if (!over) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  }

  function tick(now: number) {
    const seconds = (now - last) / 1000;
    last = now;
    if (loading || over || closed || held) return;
    if (hunt.tick(seconds)) return finish();
    // Follow the narration, and loop the page when it ends.
    const lines = hunt.page.lines;
    const first = lines[0];
    const end = lines.at(-1);
    let line = reading;
    if (first && end && player.playing()) {
      const t = player.time();
      if (t > end.end + 1 && !restarting) restart(first.start);
      const at = lines.findLast((l) => t >= l.start - 0.05);
      const until = at ? (lines[at.number + 1]?.start ?? at.end + 0.5) : 0;
      line = at && t < until ? at.number : null;
    } else if (listening && player.waiting?.()) {
      // The narration has stopped to load more, and goes on by itself.
      line = reading;
    } else if (listening && !needsTap && !starting && first && !restarting) {
      // The media ended by itself, or the device paused it: start the page again.
      restart(first.start, true);
    }
    const second = Math.ceil(hunt.time);
    if (line !== reading || second !== shownSecond) {
      reading = line;
      shownSecond = second;
      changed();
    }
  }

  async function playMedia(): Promise<boolean> {
    try {
      await player.play();
      needsTap = false;
      if (!running && !closed && !over) loop();
      return true;
    } catch {
      needsTap = true;
      changed();
      return false;
    }
  }

  /** Start the media, and say that it is loading: a video from a website can take a while. */
  async function begin() {
    starting = true;
    needsTap = false;
    changed();
    await playMedia();
    starting = false;
    if (!closed) changed();
  }

  async function hear(number: number) {
    const line = hunt.page.lines[number];
    if (!line || over) return;
    listening = true;
    await player.seek(line.start);
    await playMedia();
    changed();
  }

  /** Turn a cleared page, once it has shown for a moment. */
  function turnSoon() {
    clearTimeout(next);
    next = setTimeout(() => {
      if (over || closed) return;
      const page = hunt.nextPage();
      changed();
      if (listening && page.lines[0]) void hear(0);
    }, CLEARED_MS);
  }

  function finish() {
    if (over) return;
    over = true;
    clearTimeout(next);
    cancelAnimationFrame(frame);
    player.pause();
    onDone(hunt.finish());
  }

  return {
    hunt,
    get state() {
      return state();
    },

    async start() {
      changed();
      try {
        await player.load(media, hunt.page.lines[0]?.start ?? 0);
      } catch (problem) {
        error = problem instanceof Error ? problem.message : String(problem);
        loading = false;
        return changed();
      }
      if (closed) return;
      loading = false;
      if (!showsPicture(media)) return begin();
      needsTap = true;
      changed();
    },

    /** The start button. */
    tapToStart: begin,

    /** The player left line `number` reading `text`. */
    submit(number: number, text: string): HuntVerdict {
      const verdict = hunt.submit(number, text);
      if (verdict.cleared) turnSoon();
      changed();
      return verdict;
    },

    /** Play the narration from a line. */
    hear,

    /** Space, or the narration button. */
    toggleListening() {
      if (needsTap) return void begin();
      listening = !listening;
      if (listening) void playMedia();
      else player.pause();
      changed();
    },

    /** The menu opened, and everything waits, or it closed, and play goes on as it was. */
    hold(on: boolean) {
      if (held === on || over) return;
      held = on;
      if (on) {
        clearTimeout(next);
        player.pause();
      } else if (hunt.cleared) turnSoon();
      else if (listening) void playMedia();
      changed();
    },

    quit: finish,

    destroy() {
      closed = true;
      clearTimeout(next);
      cancelAnimationFrame(frame);
      player.destroy();
    },
  };
}
