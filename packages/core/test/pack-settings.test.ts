import { describe, expect, it } from "vitest";
import { defineGamePack, type GamePack, packSettings, type PackSettings } from "../src/index";
import { generic } from "./fixtures/generic";

const fields = Object.entries<PackSettings>(packSettings);
/** A pack with room at both ends of its reading speeds, whichever one is moved. */
const reading = { easy: 0.5, hard: 16 };

describe("the pack settings that tools show", () => {
  it.each(
    fields.flatMap(([field, { settings }]) => Object.keys(settings).map((key) => [field, key])),
  )("%s.%s has a range the core accepts, with its default inside", (field, key) => {
    const { value, min, max, step, about, names } = packSettings[field as "density"].settings[
      key as "lettersPerTypo"
    ] as PackSettings["settings"][string];
    expect(about).toMatch(/[.]$/);
    expect(step).toBeGreaterThan(0);
    const several = Array.isArray(value);
    if (several) expect(names).toHaveLength(value.length);
    for (const n of value === null ? [] : ([value].flat() as number[])) {
      expect(n).toBeGreaterThanOrEqual(min);
      expect(n).toBeLessThanOrEqual(max);
    }
    // The whole range, for a setting with an easy and a hard end; each end, for one number.
    const tries = several ? [value.map((_, i) => (i ? max : min))] : [min, max];
    for (const tried of tries) {
      const given = { ...(field === "reading" && reading), [key]: tried };
      const pack = { ...generic, [field]: given } as GamePack;
      expect(() => defineGamePack(pack), JSON.stringify(given)).not.toThrow();
    }
  });
});
