import { afterEach, describe, expect, it, vi } from "vitest";
import { createBreaks } from "../../src/lib/play/breaks";

describe("pauses after lines", () => {
  afterEach(() => vi.useRealTimers());

  it("are each given once, in order, and skipped when jumped past", () => {
    const breaks = createBreaks(() => 0);
    const [first, none, last] = [
      { at: 2, seconds: 1 },
      { at: 5, seconds: 0 },
      { at: 8, seconds: 1 },
    ];
    breaks.set([first!, none!, last!], 0);
    expect(breaks.due(1)).toBe(null);
    expect(breaks.due(2.01)).toBe(first);
    expect(breaks.due(2.02)).toBe(null); // already given
    expect(breaks.due(5.1)).toBe(null); // a pause of 0 is no pause
    expect(breaks.due(9)).toBe(null); // too late: a jump went past it
    breaks.from(7);
    expect(breaks.due(8)).toBe(last);
  });

  it("are asked for sooner once the media is seen to run on, but never far too soon", () => {
    vi.useFakeTimers();
    let time = 0;
    const breaks = createBreaks(() => time);
    breaks.set(
      [2, 4, 6, 8].map((at) => ({ at, seconds: 1 })),
      0,
    );
    const take = (t: number, stopped: number) => {
      const rest = breaks.due(t)!;
      breaks.rest(rest, t, () => undefined);
      time = stopped;
      vi.advanceTimersByTime(1100);
    };
    take(2, 2.12); // ran on for 0.12
    expect(breaks.due(3.87)).toBe(null);
    take(3.88, 5); // ran on for far longer
    expect(breaks.due(5.69)).toBe(null);
    take(5.7, 5.7); // stopped at once
    expect(breaks.due(7.99)).toBe(null);
    expect(breaks.due(8)).not.toBe(null);
  });

  it("rest for their time, unless cancelled", () => {
    vi.useFakeTimers();
    const breaks = createBreaks(() => 0);
    const done = vi.fn();
    const rest = { at: 3, seconds: 1.5 };
    breaks.rest(rest, 3, done);
    expect(breaks.resting).toBe(rest);
    vi.advanceTimersByTime(1400);
    expect(breaks.rested()).toBeCloseTo(1.4);
    expect(done).not.toHaveBeenCalled();
    vi.advanceTimersByTime(200);
    expect(done).toHaveBeenCalledOnce();
    expect(breaks.resting).toBe(null);
    expect(breaks.rested()).toBeCloseTo(1.5);
    breaks.rest({ at: 5, seconds: 1 }, 5, done);
    vi.advanceTimersByTime(500);
    breaks.cancel();
    vi.advanceTimersByTime(2000);
    expect(breaks.rested()).toBeCloseTo(2); // a pause cut short counts what it took
    expect(done).toHaveBeenCalledOnce();
  });

  it("wait for the player when they have no end, and come back after the player's own pause", () => {
    vi.useFakeTimers();
    const breaks = createBreaks(() => 3.1);
    const done = vi.fn();
    const rest = { at: 3, seconds: Infinity };
    breaks.rest(rest, 3, done);
    vi.advanceTimersByTime(60_000);
    expect(breaks.waiting).toBe(true);
    expect(breaks.rested()).toBeCloseTo(60);
    // The time the game is paused for does not count.
    const again = breaks.hold()!;
    expect(breaks.waiting).toBe(false);
    vi.advanceTimersByTime(30_000);
    again();
    expect(breaks.resting).toBe(rest);
    expect(breaks.rested()).toBeCloseTo(60);
    expect(done).not.toHaveBeenCalled();
    breaks.goOn();
    expect(done).toHaveBeenCalledOnce();
    expect(breaks.resting).toBe(null);
    // A timed pause ends by itself, so it neither goes on early nor comes back.
    breaks.rest({ at: 5, seconds: 1 }, 5, done);
    breaks.goOn();
    expect(done).toHaveBeenCalledOnce();
    expect(breaks.hold()).toBe(null);
  });
});
