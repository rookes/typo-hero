// Finding the character or gap a point means, and drawing marks around them.
import { charSpot, gapSpot } from "@typo-hero/core";
import { describe, expect, it } from "vitest";
import {
  boxesRight,
  charAt,
  gapPlaces,
  piecesOf,
  rowsOf,
  spotAt,
} from "../../src/lib/play/marking";
import { blob, gapBox, juice, scribble, stroke, wedge } from "../../src/lib/play/shapes";

/** "ab cd" on one row and "ef" on the next. Characters are 10 wide, 2 apart and 20 high. */
const boxes = [..."ab cd"].map((ch, i) => ({
  left: i * 12,
  right: i * 12 + 10,
  top: 0,
  bottom: 20,
  space: ch === " ",
}));
for (const i of [0, 1])
  boxes.push({ left: i * 12, right: i * 12 + 10, top: 30, bottom: 50, space: false });

describe("the spot nearest a point", () => {
  it("is the character in its middle, and the gap at its edges", () => {
    expect(spotAt(boxes, 5, 10)).toBe(charSpot(0));
    expect(spotAt(boxes, 11, 10)).toBe(gapSpot(1));
    expect(spotAt(boxes, 9.5, 10)).toBe(gapSpot(1));
    expect(spotAt(boxes, 13, 10)).toBe(gapSpot(1));
    // Anywhere in a space is a gap, and so are the ends of the line.
    expect(spotAt(boxes, 29, 10)).toBe(gapSpot(2));
    expect(spotAt(boxes, 0.5, 10)).toBe(gapSpot(0));
    expect(spotAt(boxes, 24, 40)).toBe(gapSpot(7));
  });

  it("is on the nearest row, and nothing far from the text", () => {
    expect(spotAt(boxes, 5, 24)).toBe(charSpot(0));
    expect(spotAt(boxes, 5, 27)).toBe(charSpot(5));
    expect(spotAt(boxes, 5, 90)).toBeNull();
    expect(spotAt(boxes, 200, 10)).toBeNull();
    expect(spotAt([], 5, 5)).toBeNull();
  });

  it("while painting is always a character", () => {
    expect(charAt(boxes, 29, 10)).not.toBe(2);
    expect(charAt(boxes, 500, 10)).toBe(4);
    expect(charAt(boxes, 500, 45)).toBe(6);
    expect(charAt([], 0, 0)).toBeNull();
  });
});

describe("where marks are drawn", () => {
  it("puts a stretch on every row it covers, without the spaces at its ends", () => {
    expect(rowsOf(boxes).map((r) => [r.from, r.to])).toEqual([
      [0, 5],
      [5, 7],
    ]);
    const pieces = piecesOf(boxes, { from: 2, to: 6 });
    expect(pieces.map((p) => [p.left, p.right, p.top])).toEqual([
      [36, 58, 0],
      [0, 10, 30],
    ]);
  });

  it("puts a gap between its neighbours, and at both ends of a wrap", () => {
    expect(gapPlaces(boxes, { from: 1, to: 1 })).toEqual([{ x: 11, top: 0, bottom: 20, width: 2 }]);
    expect(gapPlaces(boxes, { from: 2, to: 3 })[0]).toMatchObject({ x: 29, width: 14 });
    expect(gapPlaces(boxes, { from: 5, to: 5 }).map((p) => p.top)).toEqual([0, 30]);
    expect(gapPlaces(boxes, { from: 0, to: 0 })).toHaveLength(1);
    expect(gapPlaces([], { from: 0, to: 0 })).toEqual([]);
  });

  it("has a shape of its own for a character, a stretch and a gap, the same each time", () => {
    const box = { left: 10, right: 30, top: 0, bottom: 40 };
    const place = { x: 20, top: 0, bottom: 40, width: 4 };
    const shapes = [blob(box), stroke(box), wedge(place), juice(box), scribble(box)];
    expect(new Set(shapes).size).toBe(5);
    for (const shape of [...shapes, juice(gapBox(place))]) {
      expect(shape).toMatch(/^M/);
      expect(shape).not.toMatch(/NaN|Infinity/);
    }
    expect(juice(box)).toBe(juice({ ...box }));
  });
});

describe("where the characters are once a line is put right", () => {
  const place = { left: 100, right: 130, top: 0, bottom: 20 };

  it("shares a swap's place between the right characters", () => {
    // "b" gives way to three, one of them a space.
    const right = boxesRight(boxes, [{ from: 1, to: 2, now: "x y" }], [place]);
    expect(right).toHaveLength(boxes.length + 2);
    expect(right[0]).toEqual(boxes[0]);
    expect(right.slice(1, 4)).toEqual([
      { ...place, right: 110, space: false },
      { ...place, left: 110, right: 120, space: true },
      { ...place, left: 120, space: false },
    ]);
    expect(right.slice(4)).toEqual(boxes.slice(2));
  });

  it("gives text that was dropped a place, and takes that of text that was added", () => {
    const right = boxesRight(
      boxes,
      [
        { from: 1, to: 1, now: "x" },
        { from: 3, to: 5, now: "" },
      ],
      [place, { ...place, right: place.left }],
    );
    expect(right).toEqual([
      boxes[0],
      { ...place, space: false },
      boxes[1],
      boxes[2],
      ...boxes.slice(5),
    ]);
  });

  it("changes nothing on a line that was right", () => {
    expect(boxesRight(boxes, [], [])).toEqual(boxes);
  });
});
