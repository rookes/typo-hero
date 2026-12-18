import { THEME_TOKENS } from "@typo-hero/core";
import { wcagContrast } from "culori";
import { describe, expect, it } from "vitest";
import plainTheme from "../src/index";
import { colors, levels, onLevel, tokenValues, type Pair } from "../src/tokens";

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
    for (const [token, color] of Object.entries(levels))
      expect(wcagContrast(onLevel, color), token).toBeGreaterThanOrEqual(4.5);
  });

  it("makes borders, focus rings and the main button stand out (3:1)", () => {
    expectContrast(["--th-line"], ["--th-bg", "--th-surface"], 3);
    expectContrast(["--th-focus"], surfaces, 3);
    expectContrast(["--th-accent"], ["--th-bg"], 3);
  });

  it("stops movement when the device asks for reduced motion", () => {
    expect(plainTheme.css).toMatch(/prefers-reduced-motion: reduce[\s\S]*--th-lift: 0px/);
  });
});
