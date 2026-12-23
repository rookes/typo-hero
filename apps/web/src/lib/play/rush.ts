/**
 * Playing a Rush or a daily climb: the frame loop, joining the run, the media player and
 * the screen. The run (in the core) decides what everything means; this passes it the
 * media's time on every frame and each tap, keeps the media at the run's speed, and tells
 * the screen what to draw.
 *
 * Plain TypeScript, outside Svelte, because it needs exact control of timing.
 */
import { compose, type Level, type PlayerPlugin, type RushResult } from "@typo-hero/core";
import { m } from "../../paraglide/messages.js";
import type { Prepared } from "../prepare";
import { createBreaks } from "./breaks";

/** How long a catch shows the typo, under the theme's splash, before the fixed text. */
const FEEDBACK_MS = 260;
/** After the last life goes, a moment to see why before the results. */
const OUT_MS = 900;
/** Playback starts this long before the first line, so it does not appear with a jump. */
const LEAD_IN = 0.6;

/** A line in one of the two slots, ready to draw. */
export interface Slot {
  number: number;
  text: string;
  /** The line's own level, which may be below the run's after a level-up. */
  level: Level;
  /** Ranges to mark: typos found (restored text), and typos missed when the line left. */
  marks: { from: number; to: number; kind: "found" | "missed" }[];
  /** The line on screen longest, which leaves next. */
  leaving: boolean;
  done: boolean;
}

export interface RushState {
  loading: boolean;
  needsTap: boolean;
  paused: boolean;
  error: string | null;
  lives: number;
  maxLives: number;
  level: Level;
  /** The media's speed, 1 for normal. */
  rate: number;
  /** Lines played, as a share of the run. */
  progress: number;
  /** The lines at this level, and how many have started. */
  levelLines: number;
  levelDone: number;
  /** The last level of the run. */
  top: Level;
  /** The two slots, by number: even lines in the first, odd in the second. */
  slots: [Slot | null, Slot | null];
}

export interface RushPlayOptions {
  prepared: Extract<Prepared, { mode: "rush" }>;
  players: PlayerPlugin<HTMLElement>[];
  mediaHost: HTMLElement;
  onState(state: RushState): void;
  onDone(result: RushResult): void;
}

export type RushPlay = ReturnType<typeof createRushPlay>;

export function createRushPlay(options: RushPlayOptions) {
  const { prepared, onState, onDone } = options;
  const { rush } = prepared;
  const media = prepared.source.media;
  const plugin = options.players.find((p) => p.canPlay(media));
  if (!plugin) throw new Error(m.error_no_player());
  const player = plugin.create(options.mediaHost);

  let frame = 0;
  let loading = true;
  let needsTap = false;
  let paused = false;
  let error: string | null = null;
  let closed = false;
  let ending = false;
  let expectPlaying = false;
  let current = -1;
  /** Lines whose redraw waits for the theme's feedback, until the time given. */
  const held = new Map<number, { slot: Slot; until: number }>();
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const top = (rush.lines.at(-1)?.level ?? 5) as Level;
  /** Pauses after each line, at levels paced to read more slowly. */
  const breaks = createBreaks();

  const later = (fn: () => void, ms: number) => {
    const timer = setTimeout(() => {
      timers.delete(timer);
      fn();
    }, ms);
    timers.add(timer);
  };

  function slotOf(number: number): Slot | null {
    const line = rush.lines[number];
    if (!line || number > rush.current || number < rush.current - 1) return null;
    const hold = held.get(number);
    if (hold && hold.until > performance.now()) return hold.slot;
    // A missed line shows how it should read, with what was missed marked; any other line
    // marks the typos found so far.
    const missed = line.state === "missed";
    const found = line.marks.flatMap((mark, k) =>
      mark.hit ? [{ ...line.zones[k]!, kind: "found" as const }] : [],
    );
    return {
      number,
      text: missed ? line.original : line.shown,
      level: line.level,
      marks: missed ? missedMarks(number) : found,
      leaving: number < rush.current,
      done: line.state !== "showing",
    };
  }

  /** A missed line's marks, on its original text: the words each typo's fix restores. */
  function missedMarks(number: number): Slot["marks"] {
    const line = rush.lines[number]!;
    const { zones } = compose(
      line.original,
      line.marks.map((mark) => ({ edit: mark.edit, on: false })),
    );
    return zones.map((zone, k) => ({
      ...zone,
      kind: line.marks[k]!.hit ? ("found" as const) : ("missed" as const),
    }));
  }

  const state = (): RushState => {
    const level = rush.level;
    const at = rush.lines.filter((l) => l.level === level);
    const slots: [Slot | null, Slot | null] = [null, null];
    for (const n of [rush.current - 1, rush.current]) {
      const slot = slotOf(n);
      if (slot) slots[n % 2] = slot;
    }
    return {
      loading,
      needsTap,
      paused,
      error,
      lives: rush.lives,
      maxLives: rush.maxLives,
      level,
      rate: rush.rate,
      progress: rush.lines.length ? (rush.current + 1) / rush.lines.length : 0,
      levelLines: at.length,
      levelDone: at.filter((l) => l.number <= rush.current).length,
      top,
      slots,
    };
  };
  const changed = () => onState(state());

  function loop() {
    cancelAnimationFrame(frame);
    const step = () => {
      tick();
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  }

  function tick() {
    if (loading || paused || ending || closed || breaks.resting) return;
    let t = player.time();
    if (expectPlaying && !player.playing()) {
      // The media ended, or the device paused it.
      const last = rush.lines.at(-1);
      if (last && t >= last.end - 0.25) t = Infinity;
      else return pause(true);
    }
    const rate = rush.rate;
    const over = rush.tick(t);
    if (rush.rate !== rate) player.setRate?.(rush.rate);
    if (over) return end(rush.lives <= 0 ? OUT_MS : 0);
    if (rush.current !== current) {
      current = rush.current;
      changed();
    }
    // A pause after the line, while it is still on screen; then play on.
    const rest = breaks.due(t);
    if (rest) {
      expectPlaying = false;
      player.pause();
      breaks.rest(rest, () => {
        if (!paused && !ending && !closed) void playMedia();
      });
    }
  }

  async function playMedia(): Promise<boolean> {
    try {
      await player.play();
      needsTap = false;
      expectPlaying = true;
      return true;
    } catch {
      needsTap = true;
      changed();
      return false;
    }
  }

  function end(delay: number) {
    if (ending) return;
    ending = true;
    breaks.cancel();
    expectPlaying = false;
    player.pause();
    changed();
    later(() => {
      cancelAnimationFrame(frame);
      onDone(rush.finish());
    }, delay);
  }

  function pause(on: boolean) {
    if (loading || ending || paused === on) return;
    paused = on;
    // The player's own pause replaces a pause after a line; playing on resumes it.
    breaks.cancel();
    if (on) {
      expectPlaying = false;
      player.pause();
    } else void playMedia();
    changed();
  }

  return {
    rush,
    get state() {
      return state();
    },

    async start() {
      changed();
      const first = rush.lines[0];
      try {
        await player.load(media, Math.max(0, (first?.start ?? 0) - LEAD_IN));
      } catch (problem) {
        error = problem instanceof Error ? problem.message : String(problem);
        loading = false;
        return changed();
      }
      if (closed) return;
      player.setRate?.(rush.rate);
      breaks.set(rush.breaks, first?.start ?? 0);
      loading = false;
      changed();
      if (await playMedia()) loop();
    },

    /** The browser wanted a tap before playing sound. */
    async tapToStart() {
      if (await playMedia()) loop();
      changed();
    },

    /** A tap on character `index` of line `number`. */
    tap(number: number, index: number) {
      if (loading || paused || ending) return;
      // A tap can find a typo in the line beside it (a word dropped at a line's edge).
      const near = [number - 1, number, number + 1];
      const before = near.map((n) => ({ n, slot: slotOf(n), shown: rush.lines[n]?.shown }));
      const result = rush.tap(number, index);
      if (result === "ignored") return;
      // Keep the old text while the theme's feedback plays on it, then show the new.
      if (result === "hit") {
        for (const { n, slot, shown } of before) {
          if (!slot || rush.lines[n]?.shown === shown) continue;
          held.set(n, { slot, until: performance.now() + FEEDBACK_MS });
          later(() => {
            held.delete(n);
            changed();
          }, FEEDBACK_MS);
        }
      }
      changed();
      if (rush.lives <= 0) end(OUT_MS);
    },

    pause: () => pause(true),
    resume: () => pause(false),
    toggle: () => pause(!paused),

    /** End the run now and go to the results. */
    quit: () => end(0),

    destroy() {
      closed = true;
      breaks.cancel();
      cancelAnimationFrame(frame);
      for (const timer of timers) clearTimeout(timer);
      player.destroy();
    },
  };
}
