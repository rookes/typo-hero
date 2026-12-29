import { describe, expect, it } from "vitest";
import { addFruit, countFruit, DEFAULT_FRUITS, fruitOf, FRUITS, NO_FRUIT } from "../src";

describe("the fruit a player keeps", () => {
  it("is one for each perfect segment, by its level", () => {
    const counts = fruitOf([
      { level: 1, perfect: true },
      { level: 5, perfect: true },
      { level: 5, perfect: true },
      { level: 3, perfect: false },
    ]);
    expect(counts).toEqual([1, 0, 0, 0, 2]);
    expect(countFruit(counts)).toBe(3);
    expect(fruitOf([])).toEqual(NO_FRUIT);
  });

  it("adds up from game to game", () => {
    expect(addFruit([1, 0, 0, 0, 2], [0, 3, 0, 0, 1])).toEqual([1, 3, 0, 0, 3]);
  });

  it("has five different fruits unless a pack chooses its own", () => {
    expect(new Set(DEFAULT_FRUITS).size).toBe(5);
    for (const fruit of DEFAULT_FRUITS) expect(FRUITS).toContain(fruit);
  });
});
