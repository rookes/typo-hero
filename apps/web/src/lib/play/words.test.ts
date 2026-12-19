import { describe, expect, it } from "vitest";
import { runsOf } from "./words";

describe("runsOf", () => {
  it("splits a line into words and the spaces between them", () => {
    expect(runsOf(" My  aunt ").map((r) => [r.from, r.to, r.word])).toEqual([
      [0, 1, false],
      [1, 3, true],
      [3, 5, false],
      [5, 9, true],
      [9, 10, false],
    ]);
  });

  it("marks each word a found or missed typo touches; missed wins", () => {
    const runs = runsOf("the cat sat here", [
      { from: 5, to: 6, kind: "found" },
      { from: 9, to: 12, kind: "found" },
      { from: 10, to: 14, kind: "missed" },
    ]);
    expect(runs.filter((r) => r.word).map((r) => r.mark)).toEqual([
      null,
      "found",
      "missed",
      "missed",
    ]);
  });

  it("counts characters as code points", () => {
    expect(runsOf("😀 ok").map((r) => [r.from, r.to])).toEqual([
      [0, 1],
      [1, 2],
      [2, 4],
    ]);
  });
});
