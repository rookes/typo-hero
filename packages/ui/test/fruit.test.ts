import { DEFAULT_FRUITS, NO_FRUIT } from "@typo-hero/core";
import { afterEach, describe, expect, it } from "vitest";
import { loadFruit, saveFruit } from "../src/lib/fruit-kept";
import { fruitAt, useFruits } from "../src/lib/fruits";
import { levelName } from "../src/lib/levels";
import type { Store } from "../src/lib/settings";

function memory(start: Record<string, string> = {}): Store {
  const kept = new Map(Object.entries(start));
  return {
    getItem: (key) => kept.get(key) ?? null,
    setItem: (key, value) => void kept.set(key, value),
  };
}

describe("the fruits in use", () => {
  afterEach(() => useFruits(null));

  it("are a pack's own, or the default ones", () => {
    expect([1, 5].map((level) => levelName(level as 1 | 5))).toEqual(["Cherry", "Watermelon"]);
    useFruits({ fruits: ["kumquat", "lychee", "mangosteen", "mango", "durian"] });
    expect([1, 5].map((level) => levelName(level as 1 | 5))).toEqual(["Kumquat", "Durian"]);
    useFruits({});
    expect(fruitAt(1)).toBe(DEFAULT_FRUITS[0]);
  });

  it("give the page's level colors", () => {
    const set: Record<string, string> = {};
    const root = { style: { setProperty: (name: string, value: string) => (set[name] = value) } };
    useFruits(
      { fruits: ["kumquat", "lychee", "mangosteen", "mango", "durian"] },
      root as unknown as HTMLElement,
    );
    expect(set["--th-level-5"]).toBe("var(--th-fruit-durian)");
    expect(set["--th-on-level-1"]).toBe("var(--th-on-fruit-kumquat)");
  });
});

describe("the fruit kept on the device", () => {
  it("is each language's own", () => {
    const store = memory();
    expect(loadFruit("english", store)).toEqual(NO_FRUIT);
    saveFruit("english", [1, 0, 0, 0, 2], store);
    saveFruit("cantonese", [0, 3, 0, 0, 0], store);
    expect(loadFruit("english", store)).toEqual([1, 0, 0, 0, 2]);
    expect(loadFruit("cantonese", store)).toEqual([0, 3, 0, 0, 0]);
  });

  it("starts from nothing when what is stored makes no sense", () => {
    for (const text of ["{", "null", '{"languages":{"english":[1,2]}}', '{"languages":7}'])
      expect(loadFruit("english", memory({ "typo-hero:fruit": text }))).toEqual(NO_FRUIT);
    expect(loadFruit("english", null)).toEqual(NO_FRUIT);
  });
});
