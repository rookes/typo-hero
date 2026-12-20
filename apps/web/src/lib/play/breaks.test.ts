import { afterEach, describe, expect, it, vi } from "vitest";
import { createBreaks } from "./breaks";

describe("pauses after lines", () => {
  afterEach(() => vi.useRealTimers());

  it("are each given once, in order, and skipped when jumped past", () => {
    const breaks = createBreaks();
    breaks.set(
      [
        { at: 2, seconds: 1 },
        { at: 5, seconds: 0 },
        { at: 8, seconds: 1 },
      ],
      0,
    );
    expect(breaks.due(1)).toBe(0);
    expect(breaks.due(2.01)).toBe(1);
    expect(breaks.due(2.02)).toBe(0); // already given
    expect(breaks.due(5.1)).toBe(0); // a pause of 0 is no pause
    expect(breaks.due(9)).toBe(0); // too late: a jump went past it
    breaks.from(7);
    expect(breaks.due(8)).toBe(1);
  });

  it("rest for their time, unless cancelled", () => {
    vi.useFakeTimers();
    const breaks = createBreaks();
    const done = vi.fn();
    breaks.rest(1.5, done);
    expect(breaks.resting).toBe(true);
    vi.advanceTimersByTime(1400);
    expect(done).not.toHaveBeenCalled();
    vi.advanceTimersByTime(200);
    expect(done).toHaveBeenCalledOnce();
    expect(breaks.resting).toBe(false);
    breaks.rest(1, done);
    breaks.cancel();
    vi.advanceTimersByTime(2000);
    expect(done).toHaveBeenCalledOnce();
  });
});
