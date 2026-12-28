// What Proof draws on each line: a segment's marks, shared out between its lines.
import {
  charSpot,
  createProof,
  gapSpot,
  revealStep,
  wordsOf,
  type Edit,
  type Spot,
} from "@typo-hero/core";
import { describe, expect, it } from "vitest";
import { gradedOn, inLine, marksOn } from "../../src/lib/play/proof-marks";
import { swapGroups, swapsOn, type Swap } from "../../src/lib/play/swaps";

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

describe("marks on names", () => {
  // "I met Mary thare": the name, and a typo after it.
  const start = () =>
    createProof([
      {
        rating: 3,
        seconds: 2,
        lines: [
          { ...line(0, "I met Mary there", edit(13, 14, "a")), names: [{ from: 6, to: 10 }] },
        ],
      },
    ]);
  const across = [2, 3, 4, 6, 7, 8, 9].map(charSpot);

  it("are drawn apart from the others", () => {
    const segment = start().segment!;
    expect(marksOn(segment, segment.lines[0]!, across, "mark")).toEqual([
      { from: 2, to: 5, look: "mark" },
      { from: 6, to: 10, look: "mark", free: true },
    ]);
  });

  it("stay as they were once the rest is judged", () => {
    const proof = start();
    proof.mark([...across, charSpot(13)], true);
    const score = proof.lock(2)!;
    const { segment, grade, marks } = proof;
    const judged = gradedOn(segment!, segment!.lines[0]!, score, grade!, marks);
    expect(judged.filter((m) => m.free)).toEqual([{ from: 6, to: 10, look: "mark", free: true }]);
    expect(judged.map((m) => m.look).sort()).toEqual(["caught", "mark", "wrong"]);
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
    expect(last).toEqual([{ from: 6, to: 6, look: "missed", delay: step }]);
  });

  it("turn a whole word to juice", () => {
    const proof = begin();
    proof.mark([3, 4, 5, 6].map(charSpot), true);
    const score = proof.lock(2)!;
    const { segment, grade, marks } = proof;
    const judged = gradedOn(segment!, segment!.lines[0]!, score, grade!, marks);
    expect(judged).toEqual([{ from: 3, to: 7, look: "caught", delay: 0 }]);
  });

  it("only fade when they touch a typo and are forgiven", () => {
    const lines = [line(0, "我去太平山飲茶", edit(2, 3, "大"))];
    const proof = createProof([{ rating: 3, seconds: 2, lines }], { unit: "character" });
    proof.mark([charSpot(2), charSpot(3)], true);
    const score = proof.lock(2)!;
    const { segment, grade, marks } = proof;
    const judged = gradedOn(segment!, segment!.lines[0]!, score, grade!, marks);
    expect(judged).toMatchObject([
      { from: 2, to: 3, look: "caught" },
      { from: 3, to: 4, look: "near" },
    ]);
  });
});

describe("putting a segment right", () => {
  /** What each line swaps, once these spots are locked in. */
  function swapped(lines: ReturnType<typeof line>[], marks: Spot[] = []) {
    const proof = createProof([{ rating: 3, seconds: 4, lines }]);
    proof.mark(marks, true);
    const score = proof.lock(2)!;
    return proof.segment!.lines.map((l) => ({ text: l.shown, swaps: swapsOn(l, score, 10) }));
  }
  /** The text with its swaps made. */
  const after = ({ text, swaps }: { text: string; swaps: Swap[] }) =>
    swapGroups(text, swaps, wordsOf)
      .flatMap(({ pieces }) => pieces.map((p) => (typeof p === "number" ? [...text][p] : p.now)))
      .join("");
  const short = ({ from, to, was, now }: Swap) => [from, to, was, now];

  it("swaps only the characters that differ, each on its own line", () => {
    const [first, last] = swapped(
      [line(0, "go home now", edit(3, 7, "hame")), line(1, "and stay there", edit(6, 7, ""))],
      [charSpot(4)],
    );
    expect(first!.swaps).toMatchObject([{ from: 4, to: 5, was: "a", now: "o", look: "caught" }]);
    expect(last!.swaps).toMatchObject([{ from: 6, to: 6, was: "", now: "a", look: "missed" }]);
    expect(last!.swaps[0]!.delay).toBe(10);
    expect([first, last].map((l) => after(l!))).toEqual(["go home now", "and stay there"]);
  });

  it("puts any mix of typos right", () => {
    const cases: [string, ...Edit[]][] = [
      ["they receive it", edit(8, 10, "ie")],
      ["they receive it", edit(4, 5, ""), edit(8, 10, "ie")],
      ["into the woods", edit(2, 2, " "), edit(5, 9, "")],
      ["a long way home", edit(0, 2, ""), edit(11, 15, "")],
      ["their own", edit(3, 5, "re"), edit(9, 9, "s")],
      ["one two", edit(0, 7, "three four five")],
    ];
    for (const [text, ...edits] of cases)
      expect(swapped([line(0, text, ...edits)]).map(after)).toEqual([text]);
  });

  it("goes by the answer the player gave, where several are right", () => {
    // "the the end": either copy may go.
    const doubled = [line(0, "in the end", edit(3, 3, "the "))];
    const [second] = swapped(doubled, [7, 8, 9].map(charSpot));
    const [first] = swapped(doubled, [3, 4, 5].map(charSpot));
    expect(second!.swaps[0]!.from).toBeGreaterThan(first!.swaps[0]!.from);
    expect([first, second].map((l) => after(l!))).toEqual(["in the end", "in the end"]);
    // "baloon": the l goes back on either side of the other.
    const lost = [line(0, "a balloon", edit(4, 5, ""))];
    for (const gap of [4, 5]) {
      const [only] = swapped(lost, [gapSpot(gap)]);
      expect(only!.swaps.map(short)).toEqual([[gap, gap, "", "l"]]);
      expect(after(only!)).toBe("a balloon");
    }
  });

  it("keeps a swap inside its word, so the line never breaks around it", () => {
    const words = (l: ReturnType<typeof line>) => {
      const [{ text, swaps }] = swapped([l]) as [{ text: string; swaps: Swap[] }];
      return swapGroups(text, swaps, wordsOf).map(({ word, pieces }) => [word, pieces.length]);
    };
    // The last letter of "home", and the first.
    const parts = [
      [true, 2],
      [false, 1],
      [true, 4],
      [false, 1],
      [true, 3],
    ];
    expect(words(line(0, "go home now", edit(6, 7, "")))).toEqual(parts);
    expect(words(line(0, "go home now", edit(3, 4, "")))).toEqual(parts);
    // A whole word is a word of its own.
    expect(words(line(0, "go now", edit(2, 6, "")))).toEqual([
      [true, 2],
      [true, 1],
    ]);
  });
});
