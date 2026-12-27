import type { Level } from "@typo-hero/core";
import { describe, expect, it } from "vitest";
import { highlightsOf, kindsOf, verdictOf } from "../src/lib/highlights";
import type { Mark, TypoCard } from "../src/lib/cards";

const card = (kind: string, mark: Mark, rating: number, reaction: number | null = null) =>
  ({ kind, mark, rating, reaction, level: Math.round(rating) as Level }) as TypoCard;

describe("highlights", () => {
  it("pick the quickest catch, the hardest catch and the easiest miss", () => {
    const cards = [
      card("a", "caught", 2, 1.4),
      card("a", "caught", 4.4, 3),
      card("b", "caught", 1, 0.62),
      card("b", "missed", 5),
      card("b", "missed", 1.3),
    ];
    const found = highlightsOf(cards);
    expect(found.map((h) => [h.id, h.card])).toEqual([
      ["quickest", cards[2]],
      ["hardest", cards[1]],
      ["away", cards[4]],
    ]);
    expect(found[0]!.value).toBe("0.6 s");
  });

  it("leave out what has nothing to say", () => {
    expect(highlightsOf([])).toEqual([]);
    expect(highlightsOf([card("a", "missed", 2)]).map((h) => h.id)).toEqual(["away"]);
    // One catch is not both the quickest and the hardest.
    expect(highlightsOf([card("a", "caught", 2, 1)]).map((h) => h.id)).toEqual(["quickest"]);
    // Hunt does not time its catches.
    expect(highlightsOf([card("a", "caught", 2)]).map((h) => h.id)).toEqual(["hardest"]);
  });
});

describe("kinds of typo", () => {
  it("are listed best first, with the sharpest and the blind spot named", () => {
    const list = kindsOf([
      card("sound", "missed", 2),
      card("sound", "missed", 2),
      card("spelling", "caught", 2),
      card("spelling", "caught", 2),
      card("spelling", "missed", 2),
      card("capitals", "caught", 2),
    ]);
    expect(list).toEqual([
      // One typo says too little to be the sharpest.
      { kind: "capitals", caught: 1, total: 1, note: null },
      { kind: "spelling", caught: 2, total: 3, note: "sharpest" },
      { kind: "sound", caught: 0, total: 2, note: "blind-spot" },
    ]);
  });

  it("have no blind spot when they all went the same", () => {
    const even = ["a", "a", "b", "b"].map((kind) => card(kind, "caught", 2));
    expect(kindsOf(even).every((k) => k.note === null)).toBe(true);
  });
});

describe("the verdict", () => {
  it("follows the accuracy", () => {
    const words = [1, 0.9, 0.7, 0.5, 0.1, 0].map(verdictOf);
    expect(new Set(words).size).toBe(6);
    expect(words[0]).toBe("Not one got away!");
    expect(verdictOf(null)).toBe("No typos played.");
  });
});
