import { DEFAULT_FRUITS, FRUITS, THEME_TOKENS, TONE_TOKENS } from "@typo-hero/core";
import { differenceEuclidean, wcagContrast } from "culori";
import { describe, expect, it } from "vitest";
import plainTheme from "../src/index";
import { colors, fruits, night, onFruit, tokenValues, tones, type Pair } from "../src/tokens";

type Color = keyof typeof colors;
const schemes = ["light", "dark"] as const;

/** Check that each color reads against each background, in both schemes. */
function expectContrast(fronts: Color[], backs: Color[], least: number) {
  for (const scheme of schemes)
    for (const front of fronts)
      for (const back of backs) {
        const ratio = wcagContrast((colors[front] as Pair)[scheme], (colors[back] as Pair)[scheme]);
        expect(ratio, `${front} on ${back}, ${scheme}`).toBeGreaterThanOrEqual(least);
      }
}

const surfaces: Color[] = ["--th-bg", "--th-surface", "--th-raised"];

describe("the Plain theme", () => {
  it("sets every design token", () => {
    expect(Object.keys(tokenValues()).sort()).toEqual([...THEME_TOKENS].sort());
    expect(plainTheme.id).toBe("plain");
  });

  it("keeps text readable on every surface (4.5:1)", () => {
    expectContrast(["--th-text", "--th-muted"], surfaces, 4.5);
    expectContrast(["--th-good", "--th-bad"], ["--th-bg", "--th-surface"], 4.5);
    expectContrast(["--th-on-accent"], ["--th-accent"], 4.5);
  });

  it("keeps text readable on every fruit color (4.5:1)", () => {
    for (const [fruit, color] of Object.entries(fruits))
      expect(wcagContrast(onFruit, color), fruit).toBeGreaterThanOrEqual(4.5);
  });

  it("tells the fruits of a set apart by color, and from a mistake", () => {
    const apart = differenceEuclidean("oklab");
    // The other set is a pack's own. A theme may not import a pack, so it is what the first is not.
    const others = FRUITS.filter((fruit) => !DEFAULT_FRUITS.includes(fruit));
    for (const set of [DEFAULT_FRUITS, others])
      for (const fruit of set) {
        for (const other of set)
          if (other !== fruit)
            expect(apart(fruits[fruit], fruits[other]), `${fruit} and ${other}`).toBeGreaterThan(
              0.12,
            );
        expect(apart(fruits[fruit], colors["--th-bad"].dark), fruit).toBeGreaterThan(0.1);
      }
  });

  it("makes borders, focus rings and the main button stand out (3:1)", () => {
    expectContrast(["--th-line"], ["--th-bg", "--th-surface"], 3);
    expectContrast(["--th-focus"], surfaces, 3);
    expectContrast(["--th-accent"], ["--th-bg"], 3);
  });

  it("gives every tone a neon color that reads at night, apart from the others and the fruits", () => {
    expect(Object.keys(tones)).toEqual([...TONE_TOKENS]);
    const apart = differenceEuclidean("oklab");
    const neon = Object.entries(tones);
    for (const [token, color] of [...neon, ["accent", night["--th-accent"]] as const]) {
      for (const back of surfaces)
        expect(
          wcagContrast(color, (colors[back] as Pair).dark),
          `${token} on ${back}`,
        ).toBeGreaterThan(4.5);
      expect(wcagContrast(night["--th-on-accent"], color), token).toBeGreaterThan(4.5);
    }
    for (const [token, color] of neon) {
      for (const [fruit, other] of Object.entries(fruits))
        expect(apart(color, other), `${token} and ${fruit}`).toBeGreaterThan(0.1);
      for (const [other, second] of neon)
        if (other !== token)
          expect(apart(color, second), `${token} and ${other}`).toBeGreaterThan(0.15);
    }
  });

  it("stops movement when the device asks for reduced motion", () => {
    expect(plainTheme.css).toMatch(/prefers-reduced-motion: reduce[\s\S]*--th-lift: 0px/);
  });
});
