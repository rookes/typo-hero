// Old console percussion: few levels, each held for a moment, and gone at the end.
import { describe, expect, it } from "vitest";
import { crushed } from "../src/crush";

describe("crushed percussion", () => {
  const c = new OfflineAudioContext(1, 1, 44_100);
  const data = crushed(c, { from: 600, to: 200, dur: 0.1 }).getChannelData(0);

  it("has only a few levels of loudness, and holds each one", () => {
    expect(new Set(data).size).toBeLessThanOrEqual(17);
    const changes = data.filter((v, i) => i > 0 && v !== data[i - 1]).length;
    expect(changes).toBeGreaterThan(50);
    expect(changes).toBeLessThan(data.length / 3.9);
  });

  it("starts at once, stays in range and ends in silence", () => {
    const peak = (from: number, to: number) =>
      data
        .slice(from * data.length, to * data.length)
        .reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    expect(peak(0, 0.2)).toBeGreaterThan(0.4);
    expect(peak(0, 1)).toBeLessThanOrEqual(1);
    expect(peak(0.85, 1)).toBe(0);
  });
});
