import { describe, expect, it } from "vitest";
import { nearestLetter, type LetterBox } from "../../src/lib/play/nearest";

/** Letters 10 px wide in rows 20 px tall: "abcd" on the first row, "ef" on the second. */
const boxes: LetterBox[] = [
  ...[0, 1, 2, 3].map((i) => ({ index: i, left: i * 10, right: i * 10 + 10, top: 0, bottom: 20 })),
  ...[4, 5].map((i) => ({
    index: i,
    left: (i - 4) * 10,
    right: (i - 4) * 10 + 10,
    top: 27,
    bottom: 47,
  })),
];

describe("nearestLetter", () => {
  it("picks the letter under the point", () => {
    expect(nearestLetter(boxes, 25, 10)).toBe(2);
  });

  it("picks from the row above or below a click outside the text", () => {
    expect(nearestLetter(boxes, 35, -6)).toBe(3);
    expect(nearestLetter(boxes, 15, 60)).toBe(5);
  });

  it("picks the nearer row for a click between rows", () => {
    expect(nearestLetter(boxes, 5, 22)).toBe(0);
    expect(nearestLetter(boxes, 5, 26)).toBe(4);
  });

  it("picks the row's last letter for a click past its end", () => {
    expect(nearestLetter(boxes, 38, 35)).toBe(5);
  });

  it("finds nothing without letters", () => {
    expect(nearestLetter([], 0, 0)).toBeNull();
  });
});
