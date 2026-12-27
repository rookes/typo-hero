import type { ParticleChart } from "@typo-hero/core";
import { describe, expect, it } from "vitest";
import { contourPath, CONTOUR, lastTone, toneNumber } from "../src/lib/tones";

const p = (text: string, tone: string) => ({ text, syllable: "a", tone });
const chart: ParticleChart = { particles: [p("三", "3"), p("一", "1"), p("六", "6")] };

describe("tones", () => {
  it("colors a tone by its column, and an ending by its last particle", () => {
    expect(["1", "3", "6"].map((t) => toneNumber(chart, t))).toEqual([1, 2, 3]);
    expect(lastTone(chart, ["三", "六"])).toBe(3);
    expect(lastTone(chart, [])).toBeNull();
  });

  it("uses the colors again when there are more tones than colors", () => {
    const many = { particles: Array.from({ length: 8 }, (_, i) => p(`${i}`, `${i + 1}`)) };
    expect(toneNumber(many, "7")).toBe(1);
  });

  it("draws a high tone above a low one, and a rising one upwards", () => {
    const ys = (pitch: number[]) =>
      [...contourPath(pitch).matchAll(/,([\d.]+)/g)].map((m) => Number(m[1]));
    expect(ys([5, 5])[0]).toBeLessThan(ys([3, 3])[0]!);
    const [start, end] = ys([2, 5]);
    expect(end).toBeLessThan(start!);
    for (const y of ys([1, 5])) expect(y).toBeGreaterThan(0);
    expect(Math.max(...ys([1, 5]))).toBeLessThan(CONTOUR.height);
  });
});
