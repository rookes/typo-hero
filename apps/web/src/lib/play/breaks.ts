/**
 * Pauses after lines: a paced clip, or a paced level of a Rush, stops the media for a moment
 * after each line, the line kept on screen, so there is less to read each second. The core
 * says when and for how long (`breakTimes`); this keeps track of which pause comes next and
 * times it.
 */

/** A pause: from media time `at`, for `seconds`. */
export interface Break {
  at: number;
  seconds: number;
}

/** How late a pause may still be taken: a jump past one skips it instead. */
const LATE = 0.5;

export function createBreaks() {
  let list: readonly Break[] = [];
  let next = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let resting = false;

  function cancel() {
    clearTimeout(timer);
    resting = false;
  }

  return {
    /** A pause is under way. */
    get resting() {
      return resting;
    },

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

    /** The media is at `t`: the seconds to pause now, or 0. Each pause is given once. */
    due(t: number): number {
      while (next < list.length && t >= list[next]!.at) {
        const { at, seconds } = list[next++]!;
        if (seconds > 0 && t - at < LATE) return seconds;
      }
      return 0;
    },

    /** Rest for `seconds`, then call `done` (unless cancelled first). */
    rest(seconds: number, done: () => void) {
      cancel();
      resting = true;
      timer = setTimeout(() => {
        resting = false;
        done();
      }, seconds * 1000);
    },

    cancel,
  };
}
