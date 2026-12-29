import { FRUITS } from "@typo-hero/core";
import { describe, expect, it } from "vitest";
import { blob, brush, inside, oval } from "../src/lib/brush";
import { FRUIT_ART } from "../src/lib/fruit-art";

/** The numbers of a path that has no arcs, as points. */
const pointsOf = (d: string) => {
  const numbers = d.match(/-?\d+(\.\d+)?/g)!.map(Number);
  return numbers.flatMap((x, i) => (i % 2 ? [] : [[x, numbers[i + 1]!] as const]));
};

describe("a brush", () => {
  it("comes to a tip where it has no width, and is round where it has some", () => {
    expect(
      brush([
        [0, 0, 0],
        [10, 0, 4],
        [20, 0, 0],
      ]),
    ).not.toContain("A");
    expect(
      brush([
        [0, 0, 2],
        [20, 0, 4],
      ]).match(/A/g),
    ).toHaveLength(2);
  });

  it("is as wide as it was pressed", () => {
    const d = brush([
      [0, 0, 0],
      [10, 0, 4],
      [20, 0, 0],
    ]);
    const heights = pointsOf(d).map(([, y]) => y);
    expect(Math.max(...heights)).toBeCloseTo(2, 1);
    expect(Math.min(...heights)).toBeCloseTo(-2, 1);
  });
});

describe("an outline", () => {
  const RADIUS = 20;
  const round = oval([0, 0], [RADIUS, RADIUS], 90);

  it("goes smoothly through its points", () => {
    for (const [x, y] of pointsOf(blob(oval([0, 0], [RADIUS, RADIUS], 8))))
      expect(Math.abs(Math.hypot(x, y) - RADIUS)).toBeLessThan(0.3);
  });

  it("is thin in the light, at the upper left, and thick in the shade", () => {
    const skin = inside(round, 0.5, 2);
    const edge = (toward: 1 | -1) =>
      RADIUS - Math.max(...skin.map(([x, y]) => toward * (x * 0.6 + y * 0.8)));
    expect(edge(-1)).toBeCloseTo(0.5, 1);
    expect(edge(1)).toBeCloseTo(2, 1);
  });
});

describe("the drawings", () => {
  it.each(FRUITS)("has a whole %s, in its box", (fruit) => {
    const art = FRUIT_ART[fruit];
    const paints = art.map(({ paint }) => paint);
    expect(paints).toContain("ink");
    expect(paints.indexOf("ink")).toBeLessThan(paints.indexOf("skin"));
    for (const { d } of art) expect(d).toMatch(/^M[-\d.\sMCQAZL]+Z$/);
    const skin = art
      .filter(({ paint, on }) => paint === "ink" && !on)
      .flatMap(({ d }) => pointsOf(d));
    for (const place of skin.flat()) {
      expect(place).toBeGreaterThan(-1.5);
      expect(place).toBeLessThan(49.5);
    }
  });
});
