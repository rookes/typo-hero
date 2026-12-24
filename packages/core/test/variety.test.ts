// Keeping a run varied: no repeats, no one word changed over and over, every kind its share.
import { describe, expect, it } from "vitest";
import {
  climb,
  createPlanter,
  createVariety,
  defineGamePack,
  defineRule,
  R,
  sectionsOf,
  wordsOf,
  type Cue,
} from "../src/index";
import { generic } from "./fixtures/generic";

const swap = (start: number, end: number, replacement: string, kind = "a") => ({
  start,
  end,
  replacement,
  kind,
});

describe("variety", () => {
  it("knows a change by the words it touches, wherever it comes", () => {
    const variety = createVariety(wordsOf);
    variety.add("Noby fell over", swap(1, 2, "a"));
    const line = variety.on("poor Noby again");
    expect(line.repeats(swap(6, 7, "a"))).toBe(true);
    expect(line.repeats(swap(6, 7, "i"))).toBe(false);
    // The same letter changed in another word is another typo.
    expect(line.repeats(swap(1, 2, "a"))).toBe(false);
    // Repeats are a last resort, and a word already changed is seldom changed again.
    expect(line.edit(swap(6, 7, "a"))).toBeLessThan(0.001);
    expect(line.edit(swap(6, 7, "i"))).toBeCloseTo(0.2);
    expect(line.edit(swap(1, 2, "a"))).toBe(1);
  });

  it("knows added text by what was added", () => {
    const variety = createVariety(wordsOf);
    variety.add("go home", swap(2, 2, " to"));
    expect(variety.on("come here now").repeats(swap(4, 4, " to"))).toBe(true);
    expect(variety.on("come here now").repeats(swap(4, 4, " by"))).toBe(false);
  });

  it("holds back a kind ahead of its share, and brings on one that is behind", () => {
    const variety = createVariety(wordsOf);
    const mix = { a: 50, b: 50 };
    expect(variety.on("x").kind("a", mix)).toBe(1);
    for (let i = 0; i < 4; i++) variety.add(`word${i}`, swap(0, 1, "z"));
    expect(variety.on("x").kind("a", mix)).toBeLessThan(0.2);
    expect(variety.on("x").kind("b", mix)).toBeGreaterThan(5);
  });

  it("forgets after a while, so an endless game never runs dry", () => {
    const variety = createVariety(wordsOf);
    variety.add("Noby", swap(1, 2, "a"));
    for (let i = 0; i < 40; i++) variety.add(`word${i}`, swap(0, 1, "z"));
    expect(variety.on("Noby").repeats(swap(1, 2, "a"))).toBe(false);
  });
});

describe("a run on lines that repeat a name", () => {
  // Every line can have the same slip in "Noby", and one of its own in its number.
  const pack = defineGamePack({
    ...generic,
    kinds: [
      { id: "name", label: "Name", difficulty: 2 },
      { id: "other", label: "Other", difficulty: 2 },
    ],
    rules: [
      defineRule({
        id: "name",
        kind: "name",
        about: "Writes Noby as Toby.",
        where: R.text(["Noby"]),
        change: R.replace([["Noby", "Toby"]]),
        weight: 50,
      }),
      defineRule({
        id: "other",
        kind: "other",
        about: "Types a letter twice.",
        where: R.eachChar({ is: "abcdefghijklmnopqrstuvwxyz" }),
        change: R.double(),
      }),
    ],
    levelMix: undefined,
  });
  const cues: Cue[] = Array.from({ length: 60 }, (_, i) => ({
    start: i * 3,
    end: i * 3 + 2.5,
    text: `Noby saw ${"abcdefghij"[i % 10]}${"klmnopqrst"[Math.floor(i / 6)]}nder there`,
  }));

  it("does not plant the same change twice", async () => {
    for (let seed = 1; seed <= 5; seed++) {
      const planter = await createPlanter([{ id: "t", cues }], pack, { seed });
      const run = planter.run(sectionsOf(climb(1.5, 3, 0.4), 0));
      const names = run.flatMap((l) => l.typos).filter((e) => e.kind === "name");
      expect(names.length).toBeLessThanOrEqual(1);
    }
  });
});
