import { describe, expect, it } from "vitest";
import {
  clipName,
  DIFFICULTIES,
  difficultyName,
  difficultyNote,
  difficultyOf,
  PACES,
  paceName,
  readingPace,
  withPace,
} from "../src/lib/difficulty";
import { stageLevel } from "../src/lib/levels";

describe("the words for difficulty", () => {
  it("name and describe every difficulty the core has", () => {
    expect(DIFFICULTIES.map((d) => difficultyName(d.id))).toEqual(["Easy", "Normal", "Hard"]);
    expect(DIFFICULTIES.every((d) => difficultyNote(d.id))).toBe(true);
    expect(difficultyOf("hard")).toBe(DIFFICULTIES[2]);
    expect(difficultyOf("plum")).toBeNull();
    expect(difficultyOf(undefined)).toBeNull();
  });

  it("offer reading speeds that include Normal's, named in the pack's units", () => {
    expect(PACES).toContain(DIFFICULTIES[1].pace);
    expect(paceName({ reading: { easy: 3.5, hard: 6.5 } }, -0.5)).toBe("2 characters a second");
    const words = { reading: { unit: "words", easy: 2.5, hard: 4.5 } } as const;
    expect(paceName(words, 0.5)).toBe("3.5 words a second");
    expect(paceName({}, 0)).toBe("");
  });

  it("use the reading speed the player set, where a difficulty has one", () => {
    const [easy, normal, hard] = DIFFICULTIES;
    expect(withPace(normal, 1)).toEqual({ ...normal, pace: 1 });
    expect(withPace(normal, undefined)).toBe(normal);
    // Easy waits and Hard never pauses, whatever the speed.
    expect(withPace(easy, 1)).toBe(easy);
    expect(withPace(hard, 1)).toBe(hard);
    expect(DIFFICULTIES.map(readingPace)).toEqual([null, 0, null]);
  });

  it("give a run's stages fruits, from the first to the last", () => {
    expect([1, 2, 3, 4, 5].map((stage) => stageLevel(stage, 5))).toEqual([1, 2, 3, 4, 5]);
    expect([1, 2, 3].map((stage) => stageLevel(stage, 3))).toEqual([1, 3, 5]);
    expect(stageLevel(1, 1)).toBe(1);
  });

  it("name a clip's rating", () => {
    expect([1, 2.4, 3.1, 4.2, 5].map((rating) => clipName({ rating }))).toEqual([
      "Gentle",
      "Easygoing",
      "Moderate",
      "Busy",
      "Intense",
    ]);
  });
});
