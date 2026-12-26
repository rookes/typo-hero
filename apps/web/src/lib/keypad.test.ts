import type { ParticleChart } from "@typo-hero/core";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { keypadOf, liveKeys } from "./keypad";

const chart = JSON.parse(
  readFileSync(
    new URL("../../../../packages/pack-cantonese/data/particles.json", import.meta.url),
    "utf8",
  ),
) as ParticleChart;

describe("the keypad", () => {
  const pad = keypadOf(chart);

  it("has just the letters and tones the chart uses, where a keyboard has them", () => {
    expect(pad.tones).toEqual(["1", "2", "3", "4", "5", "6"]);
    expect(pad.letters.map((row) => row.join(""))).toEqual(["wetuio", "aghklzbm"]);
  });

  it("types every particle in the chart, on keys that are live", () => {
    for (const { syllable, tone } of chart.particles) {
      let typed = "";
      for (const key of syllable + tone) {
        expect(liveKeys(pad, typed, chart), `${typed} then ${key}`).toContain(key);
        typed += key;
      }
    }
  });

  it("switches off keys that lead nowhere", () => {
    const live = liveKeys(pad, "laa", chart);
    expect(live).toContain("3");
    expect(live).toContain("k");
    expect(live).not.toContain("i");
    // Another particle can follow, so a compound can be typed in one go.
    expect(liveKeys(pad, "gaa", chart)).toContain("l");
  });

  it("puts letters no keyboard row has at the end", () => {
    const odd = keypadOf({ particles: [{ text: "x", syllable: "éa", tone: "1" }] });
    expect(odd.letters).toEqual([["a", "é"]]);
  });
});
