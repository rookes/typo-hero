import type { Edit } from "@typo-hero/core";
import { describe, expect, it } from "vitest";
import { changeText, markShown, markTypo, piecesOf } from "../src/lib/cards";

const typo = (start: number, end: number, replacement: string) =>
  ({ start, end, replacement }) as Edit;
const line = (original: string, edit: Edit | null = null) => ({ original, edit });

describe("piecesOf", () => {
  it("splits a text at its marks, and keeps gaps, which have no text", () => {
    const marks = [
      { from: 6, to: 6, mark: "missed" as const },
      { from: 3, to: 5, mark: "caught" as const },
      { from: 4, to: 7, mark: "wrong" as const }, // meets the one before it
    ];
    expect(piecesOf("go hame now", marks)).toEqual([
      { text: "go ", mark: null },
      { text: "ha", mark: "caught" },
      { text: "m", mark: null },
      { text: "", mark: "missed" },
      { text: "e now", mark: null },
    ]);
    expect(piecesOf("all well", [])).toEqual([{ text: "all well", mark: null }]);
  });
});

describe("markTypo", () => {
  it("picks out the characters the typo changed", () => {
    expect(markTypo(line("I went home.", typo(3, 4, "a")))).toEqual({
      before: "I w",
      typo: "e",
      after: "nt home.",
      gap: false,
    });
  });

  it("marks a gap where the typo added text", () => {
    expect(markTypo(line("Good night.", typo(5, 5, "x")))).toMatchObject({
      before: "Good ",
      typo: "",
      gap: true,
    });
  });

  it("leaves a clean line whole", () => {
    expect(markTypo(line("Hello."))).toEqual({
      before: "Hello.",
      typo: "",
      after: "",
      gap: false,
    });
  });
});

describe("markShown", () => {
  it("picks out the characters the typo put in", () => {
    expect(markShown(line("I went home.", typo(3, 4, "a")))).toEqual({
      before: "I w",
      typo: "a",
      after: "nt home.",
      gap: false,
    });
  });

  it("marks a gap where the typo dropped text", () => {
    expect(markShown(line("I went home.", typo(2, 7, "")))).toEqual({
      before: "I ",
      typo: "",
      after: "home.",
      gap: true,
    });
  });

  it("shows added text as the typo", () => {
    expect(markShown(line("Good night.", typo(5, 5, "x")))).toMatchObject({
      before: "Good ",
      typo: "x",
      after: "night.",
      gap: false,
    });
  });
});

describe("changeText", () => {
  it("puts a typo's change into words", () => {
    expect(changeText("cat", { start: 0, end: 1, replacement: "b" })).toBe("c → b");
    expect(changeText("cat", { start: 1, end: 2, replacement: "" })).toBe("−a");
    expect(changeText("cat", { start: 3, end: 3, replacement: "s" })).toBe("+s at the end");
    expect(changeText("cat", { start: 0, end: 0, replacement: "s" })).toBe("+s before c");
    // A repeated word goes in before a space, which would read as nothing.
    expect(changeText("the cat", { start: 3, end: 3, replacement: " the" })).toBe("+the");
  });
});
