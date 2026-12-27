/**
 * Playing one stretch of media, from one time to another, and stopping there. Lines often
 * follow each other with no gap, so a stretch must not run on into the next one. Media does
 * run on a little after it is told to pause, so each stop is measured, and the next is asked
 * for that much sooner.
 */
import type { Player } from "@typo-hero/core";

/** The soonest a stop is asked for before its time, in seconds. */
const MOST_LEAD = 0.3;
/** How long the media may stand still, with nothing left to load, before it is given up, in ms. */
const PATIENCE = 3000;
/** How long after a stop to look where the media ended up, in milliseconds. */
const SETTLE = 150;

export interface Stretch {
  from: number;
  to: number;
  /** Times normal speed, where the player can. */
  rate?: number;
}

export type Stretcher = ReturnType<typeof createStretcher>;

/** `onMove` is called as the media plays and once it stops. */
export function createStretcher(player: Player, onMove: () => void) {
  let frame = 0;
  let guard: ReturnType<typeof setTimeout> | undefined;
  let current: Stretch | null = null;
  let lead = 0;
  /** When the media was last seen playing. */
  let alive = 0;
  /** Counts the stretches asked for, so an older one does not carry on. */
  let turn = 0;

  function end(measure: boolean) {
    cancelAnimationFrame(frame);
    clearTimeout(guard);
    if (!current) return;
    const { rate = 1 } = current;
    const asked = player.time();
    const mine = turn;
    current = null;
    player.pause();
    if (measure)
      setTimeout(() => {
        if (mine === turn) lead = Math.min(MOST_LEAD, Math.max(0, player.time() - asked) / rate);
      }, SETTLE);
    onMove();
  }

  function follow() {
    cancelAnimationFrame(frame);
    clearTimeout(guard);
    if (!current) return;
    const { to, rate = 1 } = current;
    const left = (to - player.time()) / rate - lead;
    if (left <= 0) return end(true);
    // While it loads more it goes on by itself. Otherwise it ended, or the device paused it.
    if (player.playing() || player.waiting?.()) alive = performance.now();
    else if (performance.now() - alive > PATIENCE) return end(false);
    onMove();
    frame = requestAnimationFrame(follow);
    // A hidden page gets no frames, but the stop must still come.
    guard = setTimeout(follow, left * 1000 + 50);
  }

  return {
    get playing() {
      return current !== null;
    },
    /** The stretch has stopped part-way to load more. */
    get waiting() {
      return current !== null && !!player.waiting?.();
    },

    /**
     * Play a stretch, in place of any other. Resolves once it plays; false when another
     * took its place first. Rejects when the browser wants a tap.
     */
    async play(stretch: Stretch): Promise<boolean> {
      const mine = ++turn;
      cancelAnimationFrame(frame);
      clearTimeout(guard);
      current = null;
      if (player.playing()) player.pause();
      player.setRate?.(stretch.rate ?? 1);
      try {
        await player.seek(stretch.from);
        if (mine !== turn) return false;
        await player.play();
      } catch (problem) {
        // An older stretch that failed says nothing about the one that took its place.
        if (mine === turn) throw problem;
      }
      if (mine !== turn) return false;
      current = stretch;
      alive = performance.now();
      follow();
      return true;
    },

    stop() {
      turn++;
      end(false);
    },
  };
}
