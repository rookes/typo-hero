import { markTypos, type Edit, type GamePack, type ProofScore, type Range } from "@typo-hero/core";
import { describe, expect, it } from "vitest";
import { changeText, fixOf, linesOf, markTypo, segmentPieces } from "../src/lib/cards";

const typo = (start: number, end: number, replacement: string) =>
  ({ start, end, replacement }) as Edit;
const line = (original: string, edit: Edit | null = null) => ({ original, edit });

describe("markTypo", () => {
  it("has what is right, and what was there instead", () => {
    expect(markTypo(line("I went home.", typo(3, 4, "a")), "caught")).toEqual([
      { text: "I w", mark: null },
      { text: "e", was: "a", mark: "caught" },
      { text: "nt home.", mark: null },
    ]);
  });

  it("keeps the place of text that was added, and of text that was dropped", () => {
    expect(markTypo(line("Good night.", typo(5, 5, "x")), "missed")).toEqual([
      { text: "Good ", mark: null },
      { text: "", was: "x", mark: "missed" },
      { text: "night.", mark: null },
    ]);
    expect(markTypo(line("I went home.", typo(0, 2, "")), "found")[0]).toEqual({
      text: "I ",
      was: "",
      mark: "found",
    });
  });

  it("leaves a clean line whole", () => {
    expect(markTypo(line("Hello."), "caught")).toEqual([{ text: "Hello.", mark: null }]);
  });
});

describe("segmentPieces", () => {
  /** A segment whose typos were each answered where they were planted. */
  const segment = (original: string, edits: Edit[], wrong: Range[]) => {
    const { text, typos } = markTypos(original, edits);
    const list = typos.map(({ range }, i) => ({
      edit: edits[i]!,
      outcome: "caught" as const,
      replaced: range,
    }));
    return segmentPieces({ text, original, wrong, typos: list as unknown as ProofScore["typos"] });
  };

  it("changes only the characters that differ, and keeps line breaks", () => {
    expect(segment("we receive\nnow", [typo(3, 10, "recieve")], [])).toEqual([
      { text: "we rec", mark: null },
      { text: "ei", was: "ie", mark: "caught" },
      { text: "ve\nnow", mark: null },
    ]);
  });

  it("shows marks on text that was right, around the typos", () => {
    // "go hame now", marked from the "o" to the end of "hame", and at the gap before "now".
    const wrong = [
      { from: 1, to: 7 },
      { from: 8, to: 8 },
    ];
    expect(segment("go home now", [typo(4, 5, "a")], wrong)).toEqual([
      { text: "g", mark: null },
      { text: "o h", mark: "wrong" },
      { text: "o", was: "a", mark: "caught" },
      { text: "me", mark: "wrong" },
      { text: " ", mark: null },
      { text: "", mark: "wrong" },
      { text: "now", mark: null },
    ]);
  });
});

describe("linesOf", () => {
  it("cuts a text's pieces at its line breaks, and leaves the breaks out", () => {
    expect(
      linesOf([
        { text: "ood n", mark: null },
        { text: "i", mark: "caught" },
        { text: "ght,\nthen ", mark: null },
        { text: "s", mark: "missed", was: "z" },
      ]),
    ).toEqual([
      [
        { text: "ood n", mark: null },
        { text: "i", mark: "caught" },
        { text: "ght,", mark: null },
      ],
      [
        { text: "then ", mark: null },
        { text: "s", mark: "missed", was: "z" },
      ],
    ]);
  });

  it("keeps text that should go, and leaves out empty lines", () => {
    expect(
      linesOf([
        { text: "a\n", mark: null },
        { text: "", mark: "missed", was: "b" },
      ]),
    ).toEqual([[{ text: "a", mark: null }], [{ text: "", mark: "missed", was: "b" }]]);
    expect(linesOf([{ text: "a\n\nb", mark: null }])).toHaveLength(2);
  });
});

describe("fixOf", () => {
  const spaced = { language: { wordBreaks: "spaces" } } as unknown as GamePack;
  const unspaced = { language: { wordBreaks: "segmenter" } } as unknown as GamePack;

  it("gives the whole words where a language has spaces, or else just the change", () => {
    expect(fixOf(spaced, "we receive now", typo(6, 8, "ie"))).toEqual({
      was: "recieve",
      now: "receive",
    });
    expect(fixOf(spaced, "the cat", typo(3, 3, " the"))).toEqual({ was: "the the", now: "the" });
    expect(fixOf(unspaced, "我哋去", typo(1, 2, "地"))).toEqual({ was: "地", now: "哋" });
    expect(fixOf(unspaced, "我哋去", typo(1, 2, ""))).toEqual({ was: "", now: "哋" });
  });
});

describe("changeText", () => {
  it("puts a typo's change into words", () => {
    expect(changeText("cat", { start: 0, end: 1, replacement: "b" })).toBe("c → b");
    expect(changeText("cat", { start: 1, end: 2, replacement: "" })).toBe("−a");
    expect(changeText("cat", { start: 3, end: 3, replacement: "s" })).toBe("+s at the end");
    expect(changeText("cat", { start: 0, end: 0, replacement: "s" })).toBe("+s before c");
    // A repeated word goes in before a space, which would read as nothing.
    expect(changeText("the cat", { start: 3, end: 3, replacement: " the" })).toBe("+the");
  });
});
