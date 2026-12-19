// Difficulty by kind: a kind rates every typo it holds, unless a rule brings its own parts.
import { describe, expect, it } from "vitest";
import {
  API_VERSION,
  candidates,
  createLexicon,
  createRandom,
  defineGamePack,
  editDistance,
  prepareTrack,
  R,
  rateChange,
  setupPack,
  type DifficultyPart,
  type GamePack,
  type Rule,
} from "../src/index";
import { anyLanguage } from "./fixtures/generic";

const drop: Rule = {
  id: "drop",
  kind: "omit",
  about: "Leaves out a letter.",
  where: R.eachChar({ is: { letter: true } }),
  change: R.drop(),
};

const packWith = (rules: Rule[], difficulty?: DifficultyPart | DifficultyPart[]): GamePack =>
  defineGamePack({
    apiVersion: API_VERSION,
    id: "test",
    name: "Test",
    language: anyLanguage,
    kinds: [{ id: "omit", label: "Dropped letter", ...(difficulty != null && { difficulty }) }],
    rules,
  });

// A slow cue, so the pack's reading speed adds nothing.
const cue = (text: string) => ({ text, start: 0, end: 30 });
const rated = (pack: GamePack, text = "abcd") =>
  candidates(cue(text), prepareTrack(setupPack(pack, createLexicon()), []), createRandom(1));

describe("difficulty by kind", () => {
  it("rates a rule's typos by its kind when the rule has no difficulty", () => {
    const edits = rated(packWith([drop], 4));
    expect(edits.length).toBeGreaterThan(0);
    expect(edits.every((e) => e.difficulty === 4)).toBe(true);
  });

  it("lets a rule's own difficulty replace its kind's", () => {
    const edits = rated(packWith([{ ...drop, difficulty: 1.5 }], 4));
    expect(edits.every((e) => e.difficulty === 1.5)).toBe(true);
  });

  it("falls back to 2.5 when neither the kind nor the rule rates", () => {
    expect(rated(packWith([drop])).every((e) => e.difficulty === 2.5)).toBe(true);
  });

  it("accepts a function that gives several reasons at once", () => {
    const byPlace: DifficultyPart = (edit) => [
      { why: "base", amount: 2 },
      { why: "first letter", amount: edit.start === 0 ? -1 : 0 },
      { why: "inside", amount: edit.start > 0 ? 1 : 0 },
    ];
    const [first, second] = rated(packWith([drop], byPlace));
    expect(first!.difficultyParts).toEqual([
      { why: "base", amount: 2 },
      { why: "first letter", amount: -1 },
    ]);
    expect(second!.difficulty).toBe(3);
  });

  it("adds the pack's shared parts to every kind", () => {
    const pack = { ...packWith([drop], 2), adjust: [R.part("everywhere", () => 0.5)] };
    expect(rated(pack).every((e) => e.difficulty === 2.5)).toBe(true);
  });

  it("rejects a kind whose difficulty is not made of numbers and functions", () => {
    expect(() => packWith([drop], ["hard"] as unknown as DifficultyPart[])).toThrow(
      /kind "omit": each "difficulty" part/,
    );
  });

  it("rates any change by its kind, whether or not a rule makes it", () => {
    const pack = packWith([drop], (edit) => (edit.replacement.length > 1 ? 4 : 2));
    const ctx = prepareTrack(setupPack(pack, createLexicon()), []);
    const change = { start: 1, end: 2, replacement: "xyz", kind: "omit" };
    expect(rateChange(cue("abcd"), change, ctx).difficulty).toBe(4);
    expect(rateChange(cue("abcd"), { ...change, replacement: "x" }, ctx).difficulty).toBe(2);
  });
});

describe("edit distance with costs", () => {
  const ch = (s: string) => [...s];

  it("counts every change as one by default", () => {
    expect(editDistance(ch("but"), ch("bust"))).toBe(1);
    expect(editDistance(ch("the"), ch("teh"))).toBe(1);
    expect(editDistance(ch(""), ch("abc"))).toBe(3);
  });

  it("uses the costs given for each kind of change", () => {
    const costs = {
      change: () => 0.5,
      add: (c: string) => (c === "u" ? 0.25 : 1),
      remove: () => 2,
      swap: () => 0.1,
    };
    expect(editDistance(ch("but"), ch("bat"), costs)).toBe(0.5);
    expect(editDistance(ch("but"), ch("buut"), costs)).toBe(0.25);
    expect(editDistance(ch("buut"), ch("but"), costs)).toBe(2);
    expect(editDistance(ch("the"), ch("teh"), costs)).toBe(0.1);
    expect(editDistance(ch("ab"), ch(""), costs)).toBe(4);
  });
});
