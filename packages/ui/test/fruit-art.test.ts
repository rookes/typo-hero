import { FRUITS } from "@typo-hero/core";
import { describe, expect, it } from "vitest";
import { blob, brush, inside, oval } from "../src/lib/brush";
import { FINE, fruitArt, OUTLINE, type Paint } from "../src/lib/fruit-art";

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

// The style that docs/draw-a-fruit.md sets out.
describe("the drawings", () => {
  it.each(FRUITS)("give a %s the same outline as the others", (fruit) => {
    const art = fruitArt(fruit);
    const lines = art.filter(({ paint }) => paint === "ink" || paint === "leaf-ink");
    expect(art.findIndex((l) => l.paint === "ink")).toBeLessThan(
      art.findIndex((l) => l.paint === "skin"),
    );
    for (const { paint, line } of lines) {
      // The little star on an orange is ink through and through.
      if (paint === "leaf-ink" && !line) continue;
      const { thin, thick } = paint === "ink" ? OUTLINE : FINE;
      expect(line!.width).toBeCloseTo(thin + thick);
      expect(Math.hypot(line!.x, line!.y)).toBeCloseTo((thick - thin) / 2);
    }
  });

  it.each(FRUITS)("light a %s as they do the others", (fruit) => {
    const art = fruitArt(fruit);
    const bodies = art.filter(({ paint }) => paint === "ink").length;
    const of = (paint: Paint) => art.filter((l) => l.paint === paint);
    expect(of("shadow")).toHaveLength(bodies);
    // A window with its spot, on each.
    expect(of("shine")).toHaveLength(bodies);
    for (const { d } of of("shine")) expect(d.match(/M/g)).toHaveLength(2);
    // The light comes last on the skin, so nothing dulls it.
    expect(art.findLastIndex((l) => l.paint === "shine")).toBeGreaterThan(
      art.findLastIndex((l) => l.paint === "shadow"),
    );
    // What is painted on the skin stops at its edge.
    for (const { on } of of("shadow")) expect(on).toBe(true);
  });

  it.each(FRUITS)("keep a %s in its box, and fill it", (fruit) => {
    const edges = fruitArt(fruit).flatMap(({ d, line }) =>
      line
        ? pointsOf(d.replace(/A\S+ \S+ 0 0 1 /g, " ")).map(([x, y]) => ({
            low: [x + line.x - line.width / 2, y + line.y - line.width / 2],
            high: [x + line.x + line.width / 2, y + line.y + line.width / 2],
          }))
        : [],
    );
    const [left, top] = [0, 1].map((k) => Math.min(...edges.map(({ low }) => low[k]!)));
    const [right, bottom] = [0, 1].map((k) => Math.max(...edges.map(({ high }) => high[k]!)));
    for (const low of [left!, top!]) expect(low).toBeGreaterThan(-1.5);
    for (const high of [right!, bottom!]) expect(high).toBeLessThan(49.5);
    expect(Math.max(right! - left!, bottom! - top!)).toBeGreaterThan(42);
  });
});
