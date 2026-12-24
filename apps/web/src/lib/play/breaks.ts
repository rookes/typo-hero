/**
 * Pauses after lines: a paced clip or Rush holds the media for a moment after each line, the
 * line kept on screen, so there is less to read each second. The core says when and for how
 * long (`breakTimes`); this keeps track of which pause comes next and times it.
 *
 * Media runs on a little after it is told to pause: a few hundredths of a second in a file, and
 * more in a video from another site or on a slow device. Lines often follow each other with no
 * gap, so that is enough to hear the next one start. Each pause is therefore measured, and the
 * next is asked for that much sooner.
 */

/** A pause: from media time `at`, for `seconds`. */
export interface Break {
  at: number;
  seconds: number;
}

/** How late a pause may still be taken: a jump past one skips it instead. */
const LATE = 0.5;
/** The soonest a pause is asked for before its time, in seconds. */
const MOST_LEAD = 0.3;

/** `time` gives the media's time, to see where it really stopped. */
export function createBreaks(time: () => number) {
  let list: readonly Break[] = [];
  let next = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** The pause under way, and the media time when it was asked for. */
  let current: { rest: Break; asked: number } | null = null;
  /** How long before its time to ask for a pause: how far the media ran on after the last. */
  let lead = 0;
  /** Seconds rested in the pauses so far, and when the one under way began. */
  let total = 0;
  let since = 0;

  function stop() {
    if (!current) return;
    total += (performance.now() - since) / 1000;
    lead = Math.min(MOST_LEAD, Math.max(0, time() - current.asked));
    current = null;
  }

  function cancel() {
    clearTimeout(timer);
    stop();
  }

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
        if (rest.seconds > 0 && t - rest.at < LATE) return rest;
      }
      return null;
    },

    /** Take a pause, asked for at media time `t`, then call `done` (unless cancelled first). */
    rest(rest: Break, t: number, done: () => void) {
      cancel();
      current = { rest, asked: t };
      since = performance.now();
      timer = setTimeout(() => {
        stop();
        done();
      }, rest.seconds * 1000);
    },

    cancel,
  };
}
