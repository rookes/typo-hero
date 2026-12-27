/**
 * Pauses after lines: a clip or Rush holds the media after a line, the line kept on screen, for
 * a moment or until the player goes on, perhaps to another part of the media. The core says
 * when and for how long (`breakTimes`); this keeps track of which pause comes next and times it.
 *
 * Media runs on a little after it is told to pause: a few hundredths of a second in a file, and
 * more in a video from another site or on a slow device. Lines often follow each other with no
 * gap, so that is enough to hear the next one start. Each pause is therefore measured, and the
 * next is asked for that much sooner. The media also goes back, during the pause, to just before
 * the next line, so that one is always heard from its start.
 */
import type { Player } from "@typo-hero/core";

/**
 * A pause: from media time `at`, for `seconds`, or until the player goes on when Infinity. The
 * media then plays on from no later than `from`. With `to`, a scene ends here, and the media goes
 * on from there.
 */
export interface Break {
  at: number;
  seconds: number;
  from?: number;
  to?: number;
}

/** How late a pause may still be taken: a jump past one skips it instead. A scene's end keeps. */
const LATE = 0.5;
/** The soonest a pause is asked for before its time, in seconds. */
const MOST_LEAD = 0.3;
/** How often to look whether the media has stopped, and where, in milliseconds. */
const SETTLE = 150;

/** `player` plays the media: this looks where it really stopped, and moves it back if need be. */
export function createBreaks(player: Pick<Player, "time" | "playing" | "seek">) {
  let list: readonly Break[] = [];
  let next = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** The pause under way, the media time when it was asked for, and what follows it. */
  let current: { rest: Break; asked: number; done: () => void } | null = null;
  /** Its overrun has been measured. After that the media may move back. */
  let measured = false;
  let settling: ReturnType<typeof setTimeout> | undefined;
  /** Where the media must play on from, at the latest, until it has been seen to. */
  let back: number | null = null;
  /** The media is on its way back. */
  let moving: Promise<void> | null = null;
  /** How long before its time to ask for a pause: how far the media ran on after the last. */
  let lead = 0;
  /** Seconds rested in the pauses so far, and when the one under way began. */
  let total = 0;
  let since = 0;

  function measure() {
    if (!current || measured) return;
    measured = true;
    lead = Math.min(MOST_LEAD, Math.max(0, player.time() - current.asked));
  }

  function stop() {
    if (!current) return;
    total += (performance.now() - since) / 1000;
    measure();
    current = null;
  }

  function cancel() {
    clearTimeout(timer);
    clearTimeout(settling);
    stop();
  }

  /** Once the media has really stopped, go back during the pause, so playing on is quick. */
  function settle() {
    if (player.playing()) settling = setTimeout(settle, SETTLE);
    else goBack();
  }

  /** Move the media back to where the next line starts, if it ran past that. */
  function goBack() {
    measure();
    if (back === null || player.time() <= back) return;
    const to = back;
    back = null;
    // If it cannot get there, it plays on from where it is.
    const move = player.seek(to).then(
      () => undefined,
      () => undefined,
    );
    moving = move;
    void move.then(() => {
      if (moving === move) moving = null;
    });
  }

  /** Take a pause, asked for at media time `t`, then call `done` (unless cancelled first). */
  function take(rest: Break, t: number, done: () => void, again = false) {
    cancel();
    current = { rest, asked: t, done };
    measured = again;
    if (!again) back = rest.from ?? null;
    settling = setTimeout(settle, SETTLE);
    since = performance.now();
    if (Number.isFinite(rest.seconds)) timer = setTimeout(finish, rest.seconds * 1000);
  }

  function finish() {
    const done = current?.done;
    cancel();
    done?.();
  }

  const waiting = () => current?.rest.seconds === Infinity;

  return {
    /**
     * The pause under way, or null. The screen shows the time it was due (`at`), when its
     * line was still up, wherever the media stopped.
     */
    get resting(): Break | null {
      return current?.rest ?? null;
    },

    /** Seconds rested so far, the pause under way included. */
    rested: () => total + (current ? (performance.now() - since) / 1000 : 0),

    /** Use these pauses, from media time `t` on. Any pause under way ends. */
    set(breaks: readonly Break[], t: number) {
      cancel();
      back = null;
      list = breaks;
      next = list.findIndex((b) => b.at >= t);
      if (next < 0) next = list.length;
    },

    /** Start again from media time `t`, after a jump. Any pause under way ends. */
    from(t: number) {
      this.set(list, t);
    },

    /** The media is at `t`: the pause to take now, or null. Each pause is given once. */
    due(t: number): Break | null {
      while (next < list.length && t >= list[next]!.at - lead) {
        const rest = list[next++]!;
        const late = rest.to === undefined ? t - rest.at >= LATE : t >= rest.to + LATE;
        if (rest.seconds > 0 && !late) return rest;
      }
      return null;
    },

    rest: (rest: Break, t: number, done: () => void) => take(rest, t, done),

    /**
     * Call this before the media plays on. After a pause it may still have to go back to the
     * start of the next line: then this gives a promise to wait for, and otherwise null.
     */
    ready(): Promise<void> | null {
      clearTimeout(settling);
      goBack();
      back = null;
      return moving;
    },

    /** The pause under way lasts until the player goes on. */
    get waiting(): boolean {
      return waiting();
    },

    /** The player goes on from a pause that waits for them. */
    goOn() {
      if (waiting()) finish();
    },

    /**
     * Cancel the pause under way because the player paused the game. One that waits for them
     * comes back when they play on, by calling what this returns; otherwise it returns null.
     */
    hold(): (() => void) | null {
      const held = waiting() ? current : null;
      cancel();
      return held && (() => take(held.rest, held.asked, held.done, true));
    },

    cancel,
  };
}
