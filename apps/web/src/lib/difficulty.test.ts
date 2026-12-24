import { describe, expect, it } from "vitest";
import {
  clipName,
  DIFFICULTIES,
  difficultyName,
  difficultyNote,
  difficultyOf,
  PACES,
  paceName,
  withPace,
} from "./difficulty";
import { stageLevel } from "./levels";

describe("the words for difficulty", () => {
  it("name and describe every difficulty the core has", () => {
    expect(DIFFICULTIES.map((d) => difficultyName(d.id))).toEqual([
      "Easy",
      "Normal",
      "Hard",
      "Expert",
    ]);
    expect(DIFFICULTIES.every((d) => difficultyNote(d.id))).toBe(true);
    expect(difficultyOf("hard")).toBe(DIFFICULTIES[2]);
    expect(difficultyOf("plum")).toBeNull();
    expect(difficultyOf(undefined)).toBeNull();
  });

  it("offer reading speeds that include every difficulty's, named in the pack's units", () => {
    expect(DIFFICULTIES.every((d) => PACES.includes(d.pace))).toBe(true);
    expect(paceName({ reading: { easy: 3.5, hard: 6.5 } }, -0.5)).toBe("2 characters a second");
    const words = { reading: { unit: "words", easy: 2.5, hard: 4.5 } } as const;
    expect(paceName(words, 0.5)).toBe("3.5 words a second");
    expect(paceName({}, 0)).toBe("");
    // A speed the player set replaces the difficulty's; its stages stay.
    expect(withPace(DIFFICULTIES[0], 1)).toEqual({ ...DIFFICULTIES[0], pace: 1 });
    expect(withPace(DIFFICULTIES[0], undefined)).toBe(DIFFICULTIES[0]);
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
