// Each factor's formula is written out for people, and its `rate` is what counts. This runs the
// formula as code, over many numbers and settings, to check that the two agree.
import { clamp, factors, type Factor } from "@typo-hero/core";
import bulgarian from "@typo-hero/pack-bulgarian";
import cantonese from "@typo-hero/pack-cantonese";
import english from "@typo-hero/pack-english";
import { describe, expect, it } from "vitest";

/** Numbers of every sort a factor may read: flags, shares, gaps, lengths and ranks. */
const READ = [0, 1, 2, 3, 0.03, 0.1, 0.25, 0.42, 0.6, 0.8, 1.2, 1.4, 5, 9, 20, 44, 45, 130];
const GAPS = [-0.7, -0.2];

function evaluate(factor: Factor, value: number, settings: Record<string, number>): number {
  const names = Object.keys(factor.settings);
  const run = new Function("clamp", factor.reads!, ...names, `return (${factor.formula});`);
  return run(clamp, value, ...names.map((name) => settings[name])) as number;
}

/** The defaults, then each setting in turn moved most of the way to either end of its range. */
function variations({ settings }: Factor): Record<string, number>[] {
  const own = Object.fromEntries(Object.entries(settings).map(([key, s]) => [key, s.value]));
  const moved = Object.entries(settings).flatMap(([key, { min, max }]) =>
    [0.3, 0.7].map((share) => ({ ...own, [key]: min + (max - min) * share })),
  );
  // Ranges that end before they start mean nothing, and each factor guards against them its own way.
  return [own, ...moved].filter(
    (s) => !(s.fullGap! <= s.noGap!) && !(s.fadesAt! <= s.knownTo!) && !(s.neutralDistance! < 0.02),
  );
}

const all = [
  ...Object.values(factors).map((factor) => ["core", factor] as const),
  ...[english, bulgarian, cantonese].flatMap((pack) =>
    (pack.factors ?? []).map((factor) => [pack.id, factor] as const),
  ),
];

describe("factor formulas", () => {
  it.each(all.map(([from, factor]) => [`${from}: ${factor.id}`, factor] as const))(
    "%s says what it adds",
    (_name, factor) => {
      expect(factor.formula, "every factor here writes out its formula").toBeTruthy();
      // Only a gap can be below 0, and a rank starts at 1.
      const values = factor.reads === "gap" ? [...READ, ...GAPS] : READ;
      for (const value of values) {
        if (factor.reads === "rank" && value < 1) continue;
        for (const settings of variations(factor)) {
          const rated = factor.rate(value, settings);
          const parts = rated == null ? [] : "amount" in rated ? [rated] : rated;
          const added = parts.reduce((sum, part) => sum + part.amount, 0);
          const told = evaluate(factor, value, settings);
          expect(
            Math.abs(added - told),
            `${value} with ${JSON.stringify(settings)}`,
          ).toBeLessThanOrEqual(0.0101);
        }
      }
    },
  );
});
