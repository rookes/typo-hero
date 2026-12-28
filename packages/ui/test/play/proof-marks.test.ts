// What Proof draws on each line: a segment's marks, shared out between its lines.
import { charSpot, createProof, gapSpot, revealStep, type Edit } from "@typo-hero/core";
import { describe, expect, it } from "vitest";
import { fixText, gradedOn, inLine, marksOn } from "../../src/lib/play/proof-marks";

const edit = (start: number, end: number, replacement: string) =>
  ({ start, end, replacement, kind: "k", rule: "r", note: "", difficulty: 2 }) as Edit;

const line = (index: number, original: string, ...typos: Edit[]) => ({
  track: "t",
  index,
  start: index * 2,
  end: index * 2 + 2,
  original,
  section: 0,
  scene: 0,
  hot: false,
  pause: Infinity,
  typos,
});

/** "go hame now" and "and sty there". */
const begin = () =>
  createProof([
    {
      rating: 3,
      seconds: 4,
      lines: [
        line(0, "go home now", edit(3, 7, "hame")),
        line(1, "and stay there", edit(6, 7, "")),
      ],
    },
  ]);

describe("marks on the lines of a segment", () => {
  const segment = begin().segment!;
  const [first, last] = segment.lines;

  it("count from each line's own start", () => {
    const marks = marksOn(segment, last!, [charSpot(12), charSpot(13), gapSpot(18)], "mark");
    expect(marks).toEqual([
      { from: 0, to: 2, look: "mark" },
      { from: 6, to: 6, look: "mark" },
    ]);
    expect(marksOn(segment, first!, [charSpot(12)], "mark")).toEqual([]);
  });

  it("show the gap between two lines on both", () => {
    const gap = [segment.spots.at(gapSpot(11))];
    expect(marksOn(segment, first!, gap, "mark")).toEqual([{ from: 11, to: 11, look: "mark" }]);
    expect(marksOn(segment, last!, gap, "mark")).toEqual([{ from: 0, to: 0, look: "mark" }]);
    expect(inLine(first!, { from: 12, to: 14 })).toBeNull();
  });
});

describe("marks once they are judged", () => {
  it("say what was right, what was wrong, and what was missed, one after another", () => {
    const proof = begin();
    const marks = [charSpot(4), charSpot(0)];
    proof.mark(marks, true);
    const score = proof.lock(2)!;
    const { segment, grade } = proof;
    const step = revealStep(3);
    const [first, last] = segment!.lines.map((l) =>
      gradedOn(segment!, l, score, grade!, proof.marks),
    );
    expect(first!.filter((m) => m.look === "wrong")).toEqual([
      { from: 0, to: 1, look: "wrong", delay: 2 * step },
    ]);
    expect(first!.some((m) => m.look !== "wrong" && m.fix)).toBe(true);
    expect(last).toEqual([{ from: 6, to: 6, look: "missed", delay: step, fix: "a" }]);
  });

  it("turn a whole word to juice, with the right text over its typo", () => {
    const proof = begin();
    proof.mark([3, 4, 5, 6].map(charSpot), true);
    const score = proof.lock(2)!;
    const { segment, grade, marks } = proof;
    const judged = gradedOn(segment!, segment!.lines[0]!, score, grade!, marks);
    expect(judged.filter((m) => !m.bare)).toEqual([{ from: 3, to: 7, look: "caught", delay: 0 }]);
    expect(judged.filter((m) => m.bare)).toMatchObject([{ look: "caught", fix: "home" }]);
  });

  it("only fade when they touch a typo and are forgiven", () => {
    const lines = [line(0, "我去太平山飲茶", edit(2, 3, "大"))];
    const proof = createProof([{ rating: 3, seconds: 2, lines }], { unit: "character" });
    proof.mark([charSpot(2), charSpot(3)], true);
    const score = proof.lock(2)!;
    const { segment, grade, marks } = proof;
    const judged = gradedOn(segment!, segment!.lines[0]!, score, grade!, marks);
    expect(judged.filter((m) => !m.bare)).toMatchObject([
      { from: 2, to: 3, look: "caught" },
      { from: 3, to: 4, look: "near" },
    ]);
  });

  it("show the right text, a sign for a space, or that text should go", () => {
    const fix = (original: string, e: Edit) =>
      fixText({ original, edit: e } as Parameters<typeof fixText>[0]);
    expect(fix("I went", edit(3, 4, "a"))).toBe("e");
    expect(fix("I went", edit(1, 2, ""))).toBe("␣");
    expect(fix("I went", edit(2, 2, "we "))).toBe("✕");
    expect(fix("into", edit(2, 2, " "))).toBe("‿");
  });
});
