// Marking a text: spots, the ways to mark each typo, and judging marks.
import { describe, expect, it } from "vitest";
import {
  canTellApart,
  chars,
  charSpot,
  type Edit,
  gapSpot,
  gradeMarks,
  joinLines,
  markRuns,
  markTypos,
  type Spot,
  spotsOf,
} from "../src/index";

const edit = (start: number, end: number, replacement: string): Edit => ({
  start,
  end,
  replacement,
  kind: "k",
  rule: "r",
  note: "",
  weight: 1,
  features: {},
  difficulty: 3,
  difficultyParts: [],
  factorValues: {},
});

/** Every answer to a line's typos, drawn in its text: [x] is a marked character, ^ a gap. */
function answers(original: string, ...edits: Edit[]): string[][] {
  const { text, typos } = markTypos(original, edits);
  return typos.map((t) => t.answers.map((a) => draw(text, a.need)));
}

function draw(text: string, marks: readonly Spot[]): string {
  const c = chars(text);
  return Array.from({ length: c.length + 1 }, (_, i) => {
    const gap = marks.includes(gapSpot(i)) ? "^" : "";
    if (i === c.length) return gap;
    return gap + (marks.includes(charSpot(i)) ? `[${c[i]}]` : c[i]);
  }).join("");
}

/** Mark a text as it is drawn: characters in brackets, and a ^ for each gap. */
function marksIn(drawing: string): Set<Spot> {
  const marks = new Set<Spot>();
  const text = drawing.replace(/[[\]^]/g, "");
  const { at } = spotsOf(text);
  let i = 0;
  let inside = false;
  for (const ch of chars(drawing)) {
    if (ch === "[") inside = true;
    else if (ch === "]") inside = false;
    else if (ch === "^") marks.add(at(gapSpot(i)));
    else {
      if (inside) marks.add(at(charSpot(i)));
      i++;
    }
  }
  return marks;
}

describe("spots", () => {
  it("are the characters and the gaps between them, the ends included", () => {
    const { all, range } = spotsOf("一二");
    expect(all).toEqual([0, 1, 2, 3, 4]);
    expect(all.map(range)).toEqual([
      { from: 0, to: 0 },
      { from: 0, to: 1 },
      { from: 1, to: 1 },
      { from: 1, to: 2 },
      { from: 2, to: 2 },
    ]);
  });

  it("join a run of spaces, a line break too, and both its sides in one gap", () => {
    const { all, at, range } = spotsOf("a \nb");
    expect(all).toEqual([0, 1, 2, 7, 8]);
    for (const spot of [2, 3, 4, 5, 6]) expect(at(spot)).toBe(2);
    expect(range(2)).toEqual({ from: 1, to: 3 });
    expect(at(99)).toBe(8);
  });

  it("group marks into stretches, over spaces, with each gap apart", () => {
    const runs = (drawing: string) =>
      markRuns(spotsOf(drawing.replace(/[[\]^]/g, "")), marksIn(drawing)).map((r) => [
        r.from,
        r.to,
      ]);
    expect(runs("a [cat] sat")).toEqual([[2, 5]]);
    expect(runs("[a] [cat] s[a]t")).toEqual([
      [0, 5],
      [7, 8],
    ]);
    // A marked gap is a stretch of its own, and parts the letters beside it.
    expect(runs("[ba]^[lo]on")).toEqual([
      [0, 2],
      [2, 2],
      [2, 4],
    ]);
    expect(runs("[a]^ [b]")).toEqual([
      [0, 1],
      [1, 2],
      [2, 3],
    ]);
  });
});

describe("the answers to a typo", () => {
  it("are its new characters, and no more", () => {
    expect(answers("their hat", edit(3, 5, "re"))).toEqual([["the[r][e] hat"]]);
    expect(answers("我係學生", edit(1, 2, "系"))).toEqual([["我[系]學生"]]);
    // What is the same before and after is not wrong.
    expect(answers("abcde", edit(1, 4, "dcb"))).toEqual([["a[d]c[b]e"]]);
  });

  it("are the gap where text is missing", () => {
    expect(answers("喺百忙之中", edit(2, 3, ""))).toEqual([["喺百^之中"]]);
    expect(answers("on the back", edit(3, 7, ""))).toEqual([["on^ back"]]);
    expect(answers("go home now", edit(7, 11, ""))).toEqual([["go home^"]]);
    expect(answers("a lot", edit(1, 2, ""))).toEqual([["a^lot"]]);
  });

  it("are a gap too where only the spaces are wrong", () => {
    expect(answers("today", edit(2, 2, " "))).toEqual([["to^ day"]]);
    expect(answers("frying-pan", edit(6, 7, " "))).toEqual([["frying^ pan"]]);
  });

  it("are either one, where a double lost a letter", () => {
    expect(answers("balloon", edit(2, 3, ""))).toEqual([["ba^loon", "bal^oon"]]);
  });

  it("are either copy, where something was said twice", () => {
    expect(answers("我唔知", edit(0, 0, "我"))).toEqual([["[我]我唔知", "我[我]唔知"]]);
    expect(answers("in the hat", edit(3, 3, "the "))).toEqual([
      ["in [t][h][e] the hat", "in the [t][h][e] hat"],
    ]);
  });

  it("stay clear of other typos", () => {
    // The second l is a typo of its own, so the missing one can only be before the first.
    expect(answers("hello", edit(2, 3, ""), edit(4, 5, "i"))).toEqual([
      ["he^li", "hel^i"],
      ["hel[i]"],
    ]);
    expect(answers("aab", edit(0, 0, "a"), edit(1, 2, "x"))).toEqual([
      ["[a]axb", "a[a]xb"],
      ["aa[x]b"],
    ]);
  });
});

describe("telling typos apart", () => {
  it("allows typos side by side", () => {
    expect(canTellApart("我係學生", [edit(1, 2, "系"), edit(2, 3, "斈")])).toBe(true);
  });

  it("keeps a missing character away from anything else that is wrong", () => {
    expect(canTellApart("我哋係學生", [edit(1, 2, ""), edit(2, 3, "系")])).toBe(false);
    expect(canTellApart("我哋係學生", [edit(1, 2, ""), edit(3, 4, "斈")])).toBe(true);
    // A word's gap is the space, so the letters on both its sides must be right.
    expect(canTellApart("on the back", [edit(3, 7, ""), edit(7, 8, "p")])).toBe(false);
    expect(canTellApart("on the back", [edit(3, 7, ""), edit(8, 9, "e")])).toBe(true);
  });

  it("allows no two typos with an answer in common", () => {
    expect(canTellApart("go to it", [edit(2, 5, ""), edit(5, 8, "")])).toBe(false);
  });

  it("takes the end of a line and the start of the next for one gap", () => {
    const lines = (a: Edit[], b: Edit[]) =>
      joinLines([
        { original: "go home now", typos: a },
        { original: "and stay there", typos: b },
      ]);
    const [text, edits] = lines([edit(7, 11, "")], []);
    expect(answers(text, ...edits)).toEqual([["go home^\nand stay there"]]);
    expect(answers(...one(lines([], [edit(0, 4, "")])))).toEqual([["go home now^\nstay there"]]);
    expect(canTellApart(...lines([edit(7, 11, "")], [edit(0, 4, "")]))).toBe(false);
  });
});

const one = ([text, edits]: [string, Edit[]]): [string, Edit] => [text, edits[0]!];

describe("judging marks", () => {
  const judge = (original: string, edits: Edit[], drawing: string) => {
    const { text, typos } = markTypos(original, edits);
    expect(drawing.replace(/[[\]^]/g, "")).toBe(text);
    const { typos: grades, wrong, perfect } = gradeMarks(typos, marksIn(drawing));
    return { grades: grades.map((g) => [g.outcome, g.share]), wrong: wrong.length, perfect };
  };

  it("wants every wrong character", () => {
    const theirs = [edit(3, 5, "re")];
    expect(judge("their hat", theirs, "the[re] hat")).toEqual({
      grades: [["caught", 1]],
      wrong: 0,
      perfect: true,
    });
    expect(judge("their hat", theirs, "the[r]e hat")).toEqual({
      grades: [["found", 0.5]],
      wrong: 0,
      perfect: false,
    });
    expect(judge("their hat", theirs, "there hat").grades).toEqual([["missed", 0]]);
  });

  it("counts each mark on what was right, even beside a typo", () => {
    expect(judge("their hat", [edit(3, 5, "re")], "[there] hat")).toEqual({
      grades: [["caught", 1]],
      wrong: 3,
      perfect: false,
    });
  });

  it("takes any one answer, but not two", () => {
    const twice = [edit(3, 3, "the ")];
    for (const drawing of ["in [the] the hat", "in the [the] hat"])
      expect(judge("in the hat", twice, drawing).perfect).toBe(true);
    expect(judge("in the hat", twice, "in [the] [the] hat")).toEqual({
      grades: [["caught", 1]],
      wrong: 3,
      perfect: false,
    });
    expect(judge("balloon", [edit(2, 3, "")], "bal^oon").perfect).toBe(true);
    expect(judge("balloon", [edit(2, 3, "")], "ba^l^oon")).toMatchObject({ wrong: 1 });
  });

  it("forgives a gap beside text of another length", () => {
    expect(judge("enough", [edit(3, 6, "uf")], "eno[uf]^").perfect).toBe(true);
  });

  it("is perfect with no marks where nothing is wrong", () => {
    expect(judge("all right", [], "all right").perfect).toBe(true);
    expect(judge("all right", [], "[a]ll right").perfect).toBe(false);
  });
});
