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
  it("gets harder at every step, in reading and in typos", () => {
    for (let i = 1; i < DIFFICULTIES.length; i++) {
      const [easier, harder] = [DIFFICULTIES[i - 1]!, DIFFICULTIES[i]!];
      expect(harder.load[1]).toBeGreaterThan(easier.load[1]);
      expect(harder.load[0]).toBeGreaterThanOrEqual(easier.load[0]);
      harder.stages.forEach((stage, k) =>
        expect(stage.rating).toBeGreaterThan(easier.stages[k]!.rating),
      );
    }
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

  it("gives every section of a run the same load", () => {
    const { stages, load } = DIFFICULTIES[2];
    expect(sectionsOf(stages, load).every((s) => s.load === load)).toBe(true);
  });
});

describe("the trial", () => {
  const score = (caught: number, typos: number, wrongTaps = 0) => ({ caught, typos, wrongTaps });
  const suggested = (...scores: ReturnType<typeof score>[]) =>
    suggestDifficulty(scores, DIFFICULTIES).id;

  it("has one section for each difficulty, read at its load", () => {
    expect(trialSections().map((s) => s.load)).toEqual(DIFFICULTIES.map((d) => d.load));
  });

  it("suggests the hardest difficulty passed, along with every easier one", () => {
    expect(suggested(score(4, 4), score(3, 4), score(1, 4), score(0, 4))).toBe("normal");
    expect(suggested(score(4, 4), score(4, 4), score(4, 4), score(4, 4))).toBe("expert");
    // A lucky hard section after a failed one does not count.
    expect(suggested(score(4, 4), score(1, 4), score(4, 4), score(4, 4))).toBe("easy");
    expect(suggested(score(0, 4), score(0, 4))).toBe("easy");
    expect(suggested()).toBe("easy");
  });

  it("counts wrong taps, so tapping everything does not pass", () => {
    expect(accuracyOf(score(4, 4, 12))).toBe(0.25);
    expect(suggested(score(4, 4), score(4, 4, 12), score(4, 4))).toBe("easy");
    // A section with nothing to catch decides nothing.
    expect(accuracyOf(score(0, 0))).toBeNull();
    expect(suggested(score(4, 4), score(0, 0), score(4, 4), score(0, 4))).toBe("hard");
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
