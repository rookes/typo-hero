// The player's difficulty: the ladder, its stages, and the trial that suggests a step of it.
import { describe, expect, it } from "vitest";
import {
  accuracyOf,
  climb,
  DIFFICULTIES,
  isRareFind,
  levelOf,
  sectionsOf,
  stageAt,
  suggestDifficulty,
  trialSections,
} from "../src/index";

describe("the ladder of difficulties", () => {
  it("waits for the player, then pauses to suit their reading, then plays in real time", () => {
    expect(DIFFICULTIES.map((d) => [d.id, d.pace])).toEqual([
      ["easy", "wait"],
      ["normal", 0],
      ["hard", "realtime"],
    ]);
  });

  it("has harder typos at every step", () => {
    for (let i = 1; i < DIFFICULTIES.length; i++)
      DIFFICULTIES[i]!.stages.forEach((stage, k) =>
        expect(stage.rating).toBeGreaterThan(DIFFICULTIES[i - 1]!.stages[k]!.rating),
      );
  });

  it("climbs through its stages, with several typos a line only in the last two", () => {
    const stages = climb(1, 3, 0.5);
    expect(stages.map((s) => s.rating)).toEqual([1, 1.5, 2, 2.5, 3]);
    expect(stages.map((s) => s.extra)).toEqual([0, 0, 0, 0.3, 0.5]);
    for (let i = 1; i < stages.length; i++)
      expect(stages[i]!.crowd).toBeGreaterThan(stages[i - 1]!.crowd);
  });

  it("finds the stage a share of the way through", () => {
    const stages = climb(1, 5, 0);
    expect([0, 0.5, 1, 7].map((x) => stageAt(stages, x).rating)).toEqual([1, 3, 5, 5]);
  });

  it("gives every section of a run the same pace", () => {
    const { stages, pace } = DIFFICULTIES[2];
    expect(sectionsOf(stages, pace).every((s) => s.pace === pace)).toBe(true);
  });
});

describe("the trial", () => {
  const score = (caught: number, typos: number, wrongTaps = 0) => ({ caught, typos, wrongTaps });
  const suggested = (...scores: ReturnType<typeof score>[]) =>
    suggestDifficulty(scores, DIFFICULTIES).id;

  it("has one section for each difficulty, at its pace", () => {
    expect(trialSections().map((s) => s.pace)).toEqual(DIFFICULTIES.map((d) => d.pace));
  });

  it("suggests the hardest difficulty passed, along with every easier one", () => {
    expect(suggested(score(4, 4), score(3, 4), score(1, 4))).toBe("normal");
    expect(suggested(score(4, 4), score(4, 4), score(4, 4))).toBe("hard");
    // A lucky hard section after a failed one does not count.
    expect(suggested(score(4, 4), score(1, 4), score(4, 4))).toBe("easy");
    expect(suggested(score(0, 4), score(0, 4))).toBe("easy");
    expect(suggested()).toBe("easy");
  });

  it("counts wrong taps, so tapping everything does not pass", () => {
    expect(accuracyOf(score(4, 4, 12))).toBe(0.25);
    expect(suggested(score(4, 4), score(4, 4, 12), score(4, 4))).toBe("easy");
    // A section with nothing to catch decides nothing.
    expect(accuracyOf(score(0, 0))).toBeNull();
    expect(suggested(score(4, 4), score(0, 0), score(4, 4))).toBe("hard");
  });
});

describe("a typo's fruit", () => {
  it("is its rating rounded to the nearest level, from 1 to 5", () => {
    expect([0.2, 1.4, 2.5, 4.6, 7].map(levelOf)).toEqual([1, 1, 3, 5, 5]);
  });

  it("is a rare find at the very top", () => {
    expect([4.7, 4.8, 5].map(isRareFind)).toEqual([false, false, true]);
  });
});
