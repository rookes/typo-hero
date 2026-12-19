import { describe, expect, it } from "vitest";
import { dayOf, loadDays, saveDay } from "./daily";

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
    const first = dayOf(new Date(2026, 11, 19, 8), store);
    expect(first).toMatchObject({ key: "2026-12-19", number: 1, practice: false });
    // The same day, later on, is the same climb.
    expect(dayOf(new Date(2026, 11, 19, 23, 59), store).seed).toBe(first.seed);
    const next = dayOf(new Date(2027, 0, 1, 12), store);
    expect(next.number).toBe(14);
    expect(next.seed).not.toBe(first.seed);
  });

  it("counts the first play of a day, and makes later ones practice", () => {
    const store = memory();
    const day = dayOf(new Date(2026, 11, 20), store);
    saveDay(day, { reached: 4, cleared: false, caught: 9, typos: 12 }, store);
    expect(loadDays(store)["2026-12-20"]).toMatchObject({ reached: 4, caught: 9 });
    const again = dayOf(new Date(2026, 11, 20), store);
    expect(again.practice).toBe(true);
    saveDay(again, { reached: 5, cleared: true, caught: 12, typos: 12 }, store);
    expect(loadDays(store)["2026-12-20"]!.reached).toBe(4);
  });
});
