import type { Edit } from "@typo-hero/core";
import { describe, expect, it } from "vitest";
import { changeText, markShown, markTypo } from "../src/lib/cards";

const typo = (start: number, end: number, replacement: string) =>
  ({ start, end, replacement }) as Edit;
const line = (original: string, edit: Edit | null = null) => ({ original, edit });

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
