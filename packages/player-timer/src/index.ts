/**
 * The timer player: plays subtitles that have no media.
 *
 * Its time is a clock that starts, stops and seeks like media, so the game treats a
 * subtitle file on its own exactly like one with audio or video. It draws nothing.
 */
import { API_VERSION, definePlayer, type Player, type PlayerPlugin } from "@typo-hero/core";

export interface TimerOptions {
  /** A clock in milliseconds. Default: performance.now. Tests pass their own. */
  now?: () => number;
}

/** Make a timer player. The app uses the default one, `timerPlayer`. */
export function createTimerPlayer(options: TimerOptions = {}): PlayerPlugin<unknown> {
  // The player runs outside the browser too, so the steady clock is looked up by hand.
  const clock = (globalThis as { performance?: { now(): number } }).performance;
  const now = options.now ?? (() => (clock ? clock.now() : Date.now()));

  return definePlayer<unknown>({
    apiVersion: API_VERSION,
    id: "timer",
    canPlay: (media) => media.kind === "none",
    create(): Player {
      // The time is `base` seconds, plus the time since `since` while playing, at `rate`.
      let base = 0;
      let since: number | null = null;
      let rate = 1;
      const time = () => (since == null ? base : base + ((now() - since) / 1000) * rate);

      return {
        async load(media, start) {
          if (media.kind !== "none")
            throw new Error("The timer player plays subtitles alone, with no media.");
          base = Math.max(0, start);
          since = null;
        },
        async play() {
          since ??= now();
        },
        pause() {
          base = time();
          since = null;
        },
        async seek(seconds) {
          base = Math.max(0, seconds);
          if (since != null) since = now();
        },
        time,
        playing: () => since != null,
        setRate(next) {
          if (since != null) {
            base = time();
            since = now();
          }
          rate = next;
        },
        destroy() {
          since = null;
        },
      };
    },
  });
}

export const timerPlayer = createTimerPlayer();
export default timerPlayer;
