import { describe, expect, it } from "vitest";
import { keyNeighbours, SIGHT_COSTS, sightMeasure } from "../src";

describe("sightMeasure", () => {
  const cyrillic = sightMeasure({ id: "test", lookalikes: ["шщ"], rise: "бй", drop: "рф" });
  const compare = (a: string, b: string) => cyrillic.compare([...a], [...b]);

  it("charges less for what the eye passes over, in any alphabet", () => {
    expect(compare("нощ", "нощ")).toBe(0);
    expect(compare("нощи", "ноши")).toBeCloseTo(SIGHT_COSTS.lookalike / 4);
    expect(compare("нощи", "нощн")).toBeCloseTo(SIGHT_COSTS.sameHeight / 4);
    expect(compare("нощи", "нощр")).toBeCloseTo(1 / 4);
    expect(compare("нощи", "нощщи")).toBeCloseTo(SIGHT_COSTS.doubled / 4);
    expect(compare("нощи", "онщи")).toBeCloseTo(SIGHT_COSTS.swap / 4);
    expect(compare("Нощи", "нощи")).toBeCloseTo(SIGHT_COSTS.case / 4);
  });

  it("gives the same answer from its table as the first time", () => {
    expect(compare("нощи", "ноши")).toBe(compare("нощи", "ноши"));
  });

  it("shares a change across no more letters than the span", () => {
    expect(compare("нощите", "нощира")).toBeCloseTo(1.7 / 4);
  });

  it("takes a language's own costs", () => {
    const strict = sightMeasure({
      id: "strict",
      lookalikes: ["шщ"],
      rise: "",
      drop: "",
      costs: { lookalike: 1, span: 1 },
    });
    expect(strict.compare(["ш"], ["щ"])).toBe(1);
  });
});

describe("keyNeighbours", () => {
  it("finds the keys that touch each letter", () => {
    const near = keyNeighbours(["qwe", "asd", "zxc"]);
    expect([...near.s!].sort().join("")).toBe("adewxz");
    expect([...near.q!].sort().join("")).toBe("aw");
  });

  it("keeps the place of a key with no letter, without offering it", () => {
    const near = keyNeighbours([" уе", "ьяа"]);
    expect(near[" "]).toBeUndefined();
    expect(near.ь).toBe("яу");
  });
});
