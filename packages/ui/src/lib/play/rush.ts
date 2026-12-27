/**
 * Playing a Rush, a daily climb or the trial: the frame loop, joining the run, the media player and
 * the screen. The run (in the core) decides what everything means; this passes it the
 * media's time on every frame and each tap, pauses the media after lines, and tells the
 * screen what to draw.
 *
 * Plain TypeScript, outside Svelte, because it needs exact control of timing.
 */
import { compose, levelOf, type PlayerPlugin, type RushResult } from "@typo-hero/core";
import { m } from "../../paraglide/messages.js";
import { showsPicture, type Prepared } from "../prepare";
import { createBreaks } from "./breaks";
import type { Marks } from "./words";

/** How long a catch shows the typo, under the theme's splash, before the fixed text. */
const FEEDBACK_MS = 260;
/** Playback starts this long before the first line, so it does not appear with a jump. */
const LEAD_IN = 0.6;
/** How long the picture takes to go dark on the way to the next scene. */
const CUT_MS = 220;

/** A line in one of the two slots, ready to draw. */
export interface Slot {
  number: number;
  text: string;
  /** Ranges to mark: typos found (restored text), and typos missed when the line left. */
  marks: Marks;
  /** The line on screen longest, which leaves next. */
  leaving: boolean;
  done: boolean;
}

export interface RushState {
  loading: boolean;
  /** Ready to start on a press: a video has loaded, or the browser wants a tap before sound. */
  needsTap: boolean;
  paused: boolean;
  /** On the way to the next scene: the picture is dark until it plays. */
  skipping: boolean;
  /** A scene is over, and the next one waits for the player (see `goOn`). */
  sceneOver: boolean;
  error: string | null;
  /** Typos caught, and how many of them in a row. */
  caught: number;
  streak: number;
  /** Held after a line until the player goes on (see `goOn`). */
  waiting: boolean;
  /** The newest line will wait for the player at its end, or does now. */
  waits: boolean;
  /** Lines played, as a share of the run. */
  progress: number;
  /** How many sections the run has, and the one it is in, from 0. */
  sections: number;
  section: number;
  /** The two slots, by number: even lines in the first, odd in the second. */
  slots: [Slot | null, Slot | null];
}

export interface RushPlayOptions {
  prepared: Extract<Prepared, { mode: "rush" | "trial" }>;
  players: readonly PlayerPlugin<HTMLElement>[];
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
  /** The media was asked to play from the start, or by a tap, and does not play yet. */
  let starting = false;
  let needsTap = false;
  let paused = false;
  let error: string | null = null;
  let closed = false;
  let ending = false;
  let expectPlaying = false;
  /** How far the way to the next scene has got. */
  let skipping: "leaving" | "landing" | null = null;
  let current = -1;
  /** Lines whose redraw waits for the theme's feedback, until the time given. */
  const held = new Map<number, { slot: Slot; until: number }>();
  const timers = new Set<ReturnType<typeof setTimeout>>();
  /** Pauses after lines, as the player's difficulty says. */
  const breaks = createBreaks(player);

  /** Takes up a pause that waits for the player, if they paused the game during one. */
  let waitAgain: (() => void) | null = null;

  const later = (fn: () => void, ms: number) => {
    const timer = setTimeout(() => {
      timers.delete(timer);
      fn();
    }, ms);
    timers.add(timer);
  };

  function slotOf(number: number): Slot | null {
    const line = rush.lines[number];
    if (!line || !rush.showing().includes(line)) return null;
    const hold = held.get(number);
    if (hold && hold.until > performance.now()) return hold.slot;
    // A missed line shows how it should read, with what was missed marked; any other line
    // marks the typos found so far.
    const missed = line.state === "missed";
    const found = line.marks.flatMap((mark, k) =>
      mark.hit
        ? [{ ...line.zones[k]!, kind: "found" as const, level: levelOf(mark.edit.difficulty) }]
        : [],
    );
    return {
      number,
      text: missed ? line.original : line.shown,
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
      level: levelOf(line.marks[k]!.edit.difficulty),
    }));
  }

  const state = (): RushState => {
    const slots: [Slot | null, Slot | null] = [null, null];
    for (const n of [rush.current - 1, rush.current]) {
      const slot = slotOf(n);
      if (slot) slots[n % 2] = slot;
    }
    return {
      loading: loading || starting,
      needsTap,
      paused,
      skipping: skipping !== null,
      error,
      caught: rush.caught,
      streak: rush.streak,
      waiting: breaks.waiting && !atSceneEnd(),
      sceneOver: atSceneEnd(),
      waits: rush.lines[Math.max(0, rush.current)]?.pause === Infinity,
      progress: rush.lines.length ? (rush.current + 1) / rush.lines.length : 0,
      sections: rush.sections,
      section: rush.section,
      slots,
    };
  };
  const changed = () => onState(state());
  const atSceneEnd = () => breaks.resting?.to !== undefined;

  function loop() {
    cancelAnimationFrame(frame);
    const step = () => {
      tick();
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  }

  function tick() {
    if (loading || paused || ending || closed || skipping === "leaving") return;
    let t = player.time();
    if (breaks.resting) {
      // The media is held, but time passes for the player. The line stays, even when the
      // media ran on into the next one before it stopped.
      rush.tick(breaks.resting.at, breaks.rested());
      return;
    }
    // Waiting for the media to start, or start again: nothing moves until it does.
    if (!expectPlaying || player.waiting?.()) return;
    if (!player.playing()) {
      // The media ended, or the device paused it.
      const last = rush.lines.at(-1);
      if (last && t >= last.end - 0.25) t = Infinity;
      else return pause(true);
    }
    if (skipping) {
      skipping = null;
      changed();
    }
    // A pause after the line comes before anything the next one brings.
    const rest = breaks.due(t);
    const asked = t;
    if (rest) t = rest.at;
    const over = rush.tick(t, breaks.rested());
    if (over) return end();
    if (rush.current !== current) {
      current = rush.current;
      changed();
    }
    if (rest) {
      expectPlaying = false;
      player.pause();
      breaks.rest(rest, asked, () => {
        if (paused || ending || closed) return;
        if (rest.to === undefined) void playMedia();
        else void nextScene(rest.to);
      });
      if (breaks.waiting) changed();
    }
  }

  /** Go on to the next scene, behind a dark picture. The last one's lines leave. */
  async function nextScene(to: number) {
    skipping = "leaving";
    rush.leaveScene();
    changed();
    await new Promise<void>((resolve) => later(resolve, CUT_MS));
    if (closed || ending) return;
    try {
      await player.seek(to);
    } catch {
      // It could not get there, so it plays on through what lies between.
    }
    if (closed || ending) return;
    skipping = "landing";
    if (!paused) await playMedia();
  }

  async function playMedia(): Promise<boolean> {
    const back = breaks.ready();
    if (back) {
      await back;
      // Paused meanwhile, or over: playing on asks again.
      if (paused || ending || closed) return false;
    }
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

  /** Start the media, and say that it is loading: a video from a website can take a while. */
  async function begin() {
    starting = true;
    needsTap = false;
    changed();
    const plays = await playMedia();
    starting = false;
    if (closed || ending) return;
    if (plays) loop();
    changed();
  }

  function end() {
    if (ending) return;
    ending = true;
    breaks.cancel();
    expectPlaying = false;
    player.pause();
    cancelAnimationFrame(frame);
    onDone(rush.finish());
  }

  function pause(on: boolean) {
    if (loading || starting || ending || paused === on) return;
    paused = on;
    // The player's own pause replaces a timed pause after a line. One that waits for them comes
    // back when they play on.
    if (on) {
      waitAgain = breaks.hold();
      expectPlaying = false;
      player.pause();
    } else if (waitAgain) waitAgain();
    else void playMedia();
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
      breaks.set(rush.breaks, first?.start ?? 0);
      loading = false;
      if (!showsPicture(media)) return begin();
      needsTap = true;
      changed();
    },

    /** The start button. */
    tapToStart: begin,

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
    },

    pause: () => pause(true),
    resume: () => pause(false),
    toggle: () => pause(!paused),
    /** Go on from a line that waits for the player, or to the next scene. */
    goOn() {
      if (!breaks.waiting) return;
      breaks.goOn();
      changed();
    },

    /** End the run now and go to the results. */
    quit: end,

    destroy() {
      closed = true;
      breaks.cancel();
      cancelAnimationFrame(frame);
      for (const timer of timers) clearTimeout(timer);
      player.destroy();
    },
  };
}
