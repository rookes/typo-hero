/**
 * Playing a session: the frame loop and the player's actions, joining the game, the media
 * player and the subtitle line. The game decides what everything means; this only passes
 * it the media's time on every frame, and each thing the player does.
 *
 * Plain TypeScript, outside Svelte, because it needs exact control of timing. The play
 * screen draws what `state` reports and calls the actions.
 */
import { breakTimes, GRACE, type Mode, type PlayLine, type PlayerPlugin } from "@typo-hero/core";
import { m } from "../../paraglide/messages.js";
import { showsPicture, type Prepared } from "../prepare";
import { createBreaks } from "./breaks";
import type { SubtitleLine } from "./line";

/** How long a theme's feedback keeps the letters it drew on before the line is redrawn. */
const FEEDBACK_MS = 450;

export interface PlayState {
  mode: Mode;
  /** The current clip, counting from 0, and how many there are. */
  clip: number;
  clips: number;
  /** Getting the clip's media ready. */
  loading: boolean;
  /** Ready to start on a press: a video has loaded, or the browser wants a tap before sound. */
  needsTap: boolean;
  /** The stopped line is open for editing. */
  editing: boolean;
  /** Held after a line until the player goes on (see `goOn`). */
  waiting: boolean;
  /** The player opened the menu, and the game waits. */
  held: boolean;
  /** A problem that stops play, in plain words. */
  error: string | null;
}

export interface PlayOptions {
  prepared: Extract<Prepared, { mode: "clips" }>;
  players: readonly PlayerPlugin<HTMLElement>[];
  /** Where the player draws (video), in the stage's media area. */
  mediaHost: HTMLElement;
  line: SubtitleLine;
  onState(state: PlayState): void;
  /** The session is over; the results are ready. */
  onDone(): void;
}

export type PlayController = ReturnType<typeof createPlay>;

export function createPlay(options: PlayOptions) {
  const { prepared, line, onState, onDone } = options;
  const { game } = prepared;
  const media = prepared.source.media;
  const plugin = options.players.find((p) => p.canPlay(media));
  if (!plugin) throw new Error(m.error_no_player());
  const player = plugin.create(options.mediaHost);

  let frame = 0;
  let loading = false;
  /** The clip was asked to play, and does not play yet. */
  let starting = false;
  let needsTap = false;
  /** Something has played. The first video waits for a press; what follows it does not. */
  let begun = false;
  let error: string | null = null;
  let closed = false;
  /** True while the media should be playing, so a stop the app did not ask for is noticed. */
  let expectPlaying = false;
  let showing: PlayLine | null = null;
  let retry: ReturnType<typeof setTimeout> | undefined;
  /** Pauses after lines, as the player's difficulty says. */
  const breaks = createBreaks(player);
  let held = false;
  /** Takes up a pause that waits for the player, if they opened the menu during one. */
  let waitAgain: (() => void) | null = null;

  /**
   * The media's time, for finding the line on screen. During a pause that is when the pause was
   * due, since the media may have run on into the next line before it stopped.
   */
  const now = () => breaks.resting?.at ?? player.time();

  const state = (): PlayState => ({
    mode: game.mode,
    clip: game.clipIndex,
    clips: game.clips.length,
    loading: loading || starting,
    needsTap,
    editing: line.editing,
    waiting: breaks.waiting,
    held,
    error,
  });
  const changed = () => onState(state());

  // ---- The frame loop ----------------------------------------------------------------------

  function runLoop() {
    cancelAnimationFrame(frame);
    const step = () => {
      tick();
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  }

  function tick() {
    if (game.mode !== "playing" || loading || held || breaks.resting) return;
    // It goes on by itself once it has loaded more.
    if (expectPlaying && player.waiting?.()) return;
    let t = player.time();
    if (expectPlaying && !player.playing()) {
      // The media stopped by itself. At the end of the clip, play it out; otherwise (the
      // device paused it, say) treat it as a stop.
      if (t >= game.clip().end - 0.25) t = game.clip().end + GRACE + 0.3;
      else return stop();
    }
    // A pause after the line comes before anything the next one brings.
    const rest = breaks.due(t);
    const asked = t;
    if (rest) t = rest.at;
    const play = game.tick(t);
    if (play.ended) {
      pause();
      line.show("", true);
      showing = null;
      return changed();
    }
    if (play.line !== showing || (play.line && game.textOf(play.line) !== line.shown)) {
      showing = play.line;
      line.show(play.line ? game.textOf(play.line) : "");
    }
    if (rest) {
      pause();
      breaks.rest(rest, asked, () => {
        if (game.mode === "playing" && !closed) void playMedia();
      });
      if (breaks.waiting) changed();
    }
  }

  function pause() {
    expectPlaying = false;
    player.pause();
  }

  async function playMedia(): Promise<boolean> {
    const back = breaks.ready();
    if (back) {
      await back;
      // Stopped meanwhile: playing on asks again.
      if (held || closed || game.mode !== "playing") return false;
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

  // ---- Clips -------------------------------------------------------------------------------

  async function loadClip() {
    loading = true;
    showing = null;
    line.show("", true);
    changed();
    try {
      const clip = game.clip();
      await player.load(media, clip.start);
      const rests = breakTimes(clip.lines);
      breaks.set(
        rests.map((rest, i) => ({ ...rest, seconds: clip.lines[i]!.pause })),
        clip.start,
      );
    } catch (problem) {
      error = problem instanceof Error ? problem.message : String(problem);
      loading = false;
      return changed();
    }
    if (closed) return;
    loading = false;
    if (held || (!begun && showsPicture(media))) {
      needsTap = true;
      return changed();
    }
    await begin();
  }

  /** Start the loaded clip, and say that it is loading: a video from a website can take a while. */
  async function begin() {
    starting = true;
    needsTap = false;
    changed();
    const plays = await playMedia();
    starting = false;
    if (closed) return;
    if (!plays) return changed();
    begun = true;
    game.startClip();
    if (held) {
      game.hold(true);
      pause();
    }
    runLoop();
    changed();
  }

  function finished() {
    cancelAnimationFrame(frame);
    breaks.cancel();
    pause();
    changed();
    onDone();
  }

  // ---- Stopping and editing ----------------------------------------------------------------

  const label = () => m.play_line_label();

  /** Open the stopped line for editing, or just show it if it cannot be changed. */
  function openStopped(select: number | null = null) {
    const st = game.stop;
    if (st?.line && !st.locked) line.edit(game.textOf(st.line), select, label());
    else line.show(st?.line ? game.textOf(st.line) : "", true);
  }

  /** Stop play. `select` is a tapped letter of the line on screen, to select it. */
  function stop(select: number | null = null) {
    if (game.mode !== "playing") return;
    const at = now();
    breaks.cancel();
    pause();
    game.stopAt(at, select === null ? undefined : showing);
    openStopped(select);
    changed();
  }

  /** The menu opened, and everything waits, or it closed, and play goes on as it was. */
  function hold(on: boolean) {
    if (held === on || closed) return;
    held = on;
    game.hold(on);
    if (on) {
      waitAgain = game.mode === "playing" ? breaks.hold() : null;
      if (game.mode === "playing") pause();
    } else if (waitAgain) waitAgain();
    else if (game.mode === "playing") void playMedia();
    changed();
  }

  /** Go on from a line that waits for the player. */
  function goOn() {
    if (!breaks.waiting) return;
    breaks.goOn();
    changed();
  }

  /** Play on. A change to the line that was not confirmed is judged first. */
  async function resume() {
    if (game.mode !== "stopped") return;
    clearTimeout(retry);
    const edited = line.editing ? line.finish() : null;
    line.hold(FEEDBACK_MS);
    game.resume(edited);
    changed();
    if (await playMedia()) changed();
  }

  /** Enter or ✓: judge the line. An untouched line just plays on. */
  function confirm() {
    if (game.mode !== "stopped") return;
    const stopped = game.stop?.line ?? null;
    const { text, marked } = line.read();
    if (!line.editing || !stopped || (text === game.textOf(stopped) && !marked))
      return void resume();
    line.finish();
    line.hold(FEEDBACK_MS);
    const result = game.submit(text, marked);
    if (result === "wrong-spot" || result === "nothing-chosen") {
      // Stay on the line for another try, once the feedback has played.
      retry = setTimeout(() => {
        if (game.mode === "stopped" && game.stop?.line === stopped) openStopped();
        changed();
      }, FEEDBACK_MS);
      changed();
    } else void resume();
  }

  /** Esc: undo the edits, or play on if there were none. */
  function escape() {
    if (line.undo()) changed();
    else void resume();
  }

  /** Space, the Stop button or a tap on the picture. */
  function toggle() {
    if (needsTap) return void tapToStart();
    if (game.mode === "playing") stop();
    else if (game.mode === "stopped") void resume();
    else if (game.mode === "between") void next();
  }

  /** The start button. */
  function tapToStart() {
    if (game.mode === "ready") void begin();
    else if (game.mode === "stopped") void resume();
    else void playMedia().then(changed);
  }

  /** Move to the previous (-1) or next (+1) line. */
  async function jump(direction: -1 | 1) {
    if (game.mode !== "playing" && game.mode !== "stopped") return;
    const at = game.currentIndex(now());
    const target = Number.isInteger(at)
      ? at + direction
      : direction < 0
        ? Math.floor(at)
        : Math.ceil(at);
    if (target < 0 || target >= game.clip().lines.length) return;
    const stopped = game.mode === "stopped";
    const resting = breaks.resting;
    clearTimeout(retry);
    const edited = stopped && line.editing ? line.finish() : null;
    const to = game.jumpTo(target, edited);
    if (!to) return;
    await player.seek(to.start + 0.01);
    breaks.from(to.start + 0.01);
    if (stopped) openStopped();
    else {
      showing = null;
      if (resting) await playMedia();
    }
    changed();
  }

  /** Between clips: on to the next, or to the results after the last. */
  async function next() {
    if (game.mode !== "between") return;
    if (game.nextClip()) await loadClip();
    else finished();
  }

  /** Skip the rest of this clip. */
  async function skip() {
    if (game.mode !== "playing" && game.mode !== "stopped" && game.mode !== "between") return;
    clearTimeout(retry);
    const edited = line.editing ? line.finish() : null;
    breaks.cancel();
    pause();
    if (game.skipClip(edited)) await loadClip();
    else finished();
  }

  /** End the session now and go to the results. */
  function quit() {
    clearTimeout(retry);
    const edited = line.editing ? line.finish() : null;
    game.finish(edited);
    finished();
  }

  return {
    game,
    get state() {
      return state();
    },
    /** Announce the session, then load and play the first clip. */
    async start() {
      game.events.emit("session-start", { session: game.session });
      await loadClip();
    },
    toggle,
    stop,
    resume,
    hold,
    goOn,
    confirm,
    escape,
    tapToStart,
    previousLine: () => jump(-1),
    nextLine: () => jump(1),
    next,
    skip,
    quit,
    /** The line on screen now, if any. */
    get showing() {
      return showing;
    },
    destroy() {
      closed = true;
      cancelAnimationFrame(frame);
      clearTimeout(retry);
      breaks.cancel();
      player.destroy();
    },
  };
}
