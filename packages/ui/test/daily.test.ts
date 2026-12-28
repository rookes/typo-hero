import { describe, expect, it } from "vitest";
import { dayOf, dayTitle, loadDays, saveDay } from "../src/lib/daily";

const RESULT = { caught: 3, typos: 5 } as const;

function memory() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}

describe("the daily climb", () => {
  it("numbers the days, and gives each one its own seed", () => {
    const store = memory();
    const first = dayOf("climb", "english", new Date(2026, 11, 19, 8), store);
    expect(first).toMatchObject({ key: "2026-12-19", number: 1, practice: false });
    // The same day, later on, is the same climb.
    expect(dayOf("climb", "english", new Date(2026, 11, 19, 23, 59), store).seed).toBe(first.seed);
    const next = dayOf("climb", "english", new Date(2027, 0, 1, 12), store);
    expect(next.number).toBe(14);
    expect(next.seed).not.toBe(first.seed);
  });

  it("counts the first play of a day, and makes later ones practice", () => {
    const store = memory();
    const day = dayOf("climb", "english", new Date(2026, 11, 20), store);
    saveDay(day, { caught: 9, typos: 12, points: 1200 }, store);
    expect(loadDays("climb", "english", store)["2026-12-20"]).toMatchObject({
      caught: 9,
      points: 1200,
    });
    const again = dayOf("climb", "english", new Date(2026, 11, 20), store);
    expect(again.practice).toBe(true);
    saveDay(again, { caught: 12, typos: 12 }, store);
    expect(loadDays("climb", "english", store)["2026-12-20"]!.caught).toBe(9);
  });

  it("keeps the final particle daily apart from the climb", () => {
    const store = memory();
    const at = new Date(2026, 11, 24, 9);
    const day = dayOf("particles", "cantonese", at, store);
    expect(day.number).toBe(1);
    expect(day.seed).not.toBe(dayOf("climb", "cantonese", at, store).seed);
    expect(dayTitle(day)).toBe("Final particle daily #1");
    saveDay(day, { caught: 7, typos: 11 }, store);
    expect(dayTitle(dayOf("particles", "cantonese", at, store))).toBe(
      "Final particle daily #1 · practice",
    );
    expect(dayOf("climb", "cantonese", at, store).practice).toBe(false);
    expect(loadDays("particles", "cantonese", store)["2026-12-24"]).toEqual({
      caught: 7,
      typos: 11,
    });
  });

  it("keeps each language's climb apart", () => {
    const store = memory();
    saveDay(dayOf("climb", "english", new Date(2026, 11, 20), store), RESULT, store);
    expect(dayOf("climb", "english", new Date(2026, 11, 20), store).practice).toBe(true);
    const cantonese = dayOf("climb", "cantonese", new Date(2026, 11, 20), store);
    expect(cantonese.practice).toBe(false);
    expect(loadDays("climb", "cantonese", store)).toEqual({});
  });
});
