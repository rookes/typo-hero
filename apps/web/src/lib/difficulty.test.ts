import { describe, expect, it } from "vitest";
import { clipName, DIFFICULTIES, difficultyName, difficultyNote, difficultyOf } from "./difficulty";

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
