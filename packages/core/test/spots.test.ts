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
  type MarkUnit,
  markUnitOf,
  markTypos,
  type Spot,
  spotsInside,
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

describe("spots inside a stretch", () => {
  it("are its characters and the gaps between them, not those at its ends", () => {
    const inside = (from: number, to: number) => [
      ...spotsInside(spotsOf("我係大雄呀"), [{ from, to }]),
    ];
    expect(inside(2, 4)).toEqual([charSpot(2), gapSpot(3), charSpot(3)]);
    expect(inside(2, 3)).toEqual([charSpot(2)]);
    expect(inside(2, 2)).toEqual([]);
  });
});

describe("the answers to a typo", () => {
  it("are its new characters, and no more", () => {
    expect(answers("then hat", edit(3, 4, "m"))).toEqual([["the[m] hat"]]);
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

  it("are also what is missing and what is extra, around characters it shares", () => {
    // 朝早 as 早上: both are wrong, or 朝 is missing before 早, and 上 is extra after it.
    expect(answers("你朝早去", edit(1, 3, "早上"))).toEqual([["你[早][上]去", "你^早[上]去"]]);
    expect(answers("their hat", edit(3, 5, "re"))).toEqual([["the[r][e] hat", "the^r[e] hat"]]);
    // Two characters the wrong way round: either one is out of place.
    expect(answers("我鍾意你", edit(1, 3, "意鍾"))).toEqual([
      ["我[意][鍾]你", "我[意]鍾^你", "我^意[鍾]你"],
    ]);
    // Nothing shared, so there is one way.
    expect(answers("我冇去", edit(1, 2, "沒有"))).toEqual([["我[沒][有]去"]]);
    // A way that takes more marks is not one: b kept would leave d, c and a gap to mark.
    expect(answers("abcde", edit(1, 4, "dcb"))[0]).toHaveLength(1);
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

  it("allows a typo beside one that may be missing a character", () => {
    // 食 as 蝕 and then 朝早 as 早上: the gap between them goes with the 上.
    expect(canTellApart("食朝早", [edit(0, 1, "蝕"), edit(1, 3, "早上")])).toBe(true);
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

/** Judge a text's typos as marked in a drawing, by the word or the character. */
const judged = (unit: MarkUnit) => (original: string, edits: Edit[], drawing: string) => {
  const { text, typos } = markTypos(original, edits);
  expect(drawing.replace(/[[\]^]/g, "")).toBe(text);
  const grade = gradeMarks(spotsOf(text), typos, marksIn(drawing), unit);
  const { mistakes, perfect, near } = grade;
  return { went: grade.typos.map((t) => t.outcome), mistakes, perfect, near: near.length, grade };
};

describe("judging marks by the character", () => {
  const judge = judged("character");
  // 學 shown as 斈, and 生 as 牲.
  const two = [edit(3, 4, "斈"), edit(4, 5, "牲")];

  it("counts each wrong character, caught or missed, whichever typo it is in", () => {
    const { grade, went } = judge("我係大學生呀", [edit(3, 5, "斈牲")], "我係大[斈]牲呀");
    expect(went).toEqual(["found"]);
    expect(grade).toMatchObject({ total: 2, caught: 1, found: 0, missed: 1, clean: 4 });
    expect(judge("我係大學生呀", two, "我係大[斈牲]呀")).toMatchObject({
      went: ["caught", "caught"],
      perfect: true,
    });
  });

  it("takes the missing character and the extra one, as much as the two wrong ones", () => {
    const morning = [edit(1, 3, "早上")];
    for (const drawing of ["你[早上]去", "你^早[上]去"])
      expect(judge("你朝早去", morning, drawing)).toMatchObject({
        ...{ went: ["caught"], mistakes: 0, perfect: true },
        grade: { total: 2, caught: 2 },
      });
    // Half of either is half.
    for (const drawing of ["你早[上]去", "你^早上去", "你[早]上去"])
      expect(judge("你朝早去", morning, drawing)).toMatchObject({
        ...{ went: ["found"], mistakes: 0, perfect: false },
        grade: { total: 2, caught: 1 },
      });
    // Both at once is one mark too many, which touches the typo.
    expect(judge("你朝早去", morning, "你^[早上]去")).toMatchObject({ near: 1, perfect: false });
  });

  it("counts each other character marked as a mistake", () => {
    expect(judge("我係大學生呀", two, "[我係]大[斈牲]呀")).toMatchObject({
      mistakes: 2,
      perfect: false,
      near: 0,
    });
  });

  it("forgives marks that touch a typo, but such an answer is not perfect", () => {
    expect(judge("我係大學生呀", two, "我係[大斈牲呀]")).toMatchObject({
      went: ["caught", "caught"],
      mistakes: 0,
      near: 2,
      perfect: false,
    });
    // One that is further away, and they all count.
    expect(judge("我係大學生呀", two, "我[係大斈牲呀]")).toMatchObject({ mistakes: 3, near: 0 });
    // Beside a gap, that is the character on each side.
    expect(judge("我哋去飲茶", [edit(2, 3, "")], "我[哋]^飲茶")).toMatchObject({ near: 1 });
    expect(judge("我哋去飲茶", [edit(2, 3, "")], "[我]哋^飲茶")).toMatchObject({ mistakes: 1 });
  });

  it("forgives nothing when everything was marked", () => {
    expect(judge("去飲茶", [edit(1, 2, "欽")], "[去欽茶]")).toMatchObject({ mistakes: 2, near: 0 });
  });
});

describe("judging marks on names", () => {
  const grade = (
    drawing: string,
    original: string,
    edits: Edit[],
    name: string,
    unit: MarkUnit,
  ) => {
    const { text, typos } = markTypos(original, edits);
    const spots = spotsOf(text);
    const from = chars(text.slice(0, text.indexOf(name))).length;
    const free = spotsInside(spots, [{ from, to: from + chars(name).length }]);
    return gradeMarks(spots, typos, marksIn(drawing), unit, free);
  };

  it("counts them neither as mistakes nor as right characters", () => {
    const one = [edit(4, 5, "起")];
    const judge = (drawing: string) => grade(drawing, "我係大雄去飲茶", one, "大雄", "character");
    expect(judge("我係大雄[起]飲茶")).toMatchObject({ perfect: true, mistakes: 0, clean: 4 });
    expect(judge("我係[大^雄起]飲茶")).toMatchObject({
      ...{ perfect: true, mistakes: 0, clean: 4 },
      ...{ wrong: [], near: [] },
    });
    // Those on other characters count as ever.
    expect(judge("[我]係[大雄起]飲茶")).toMatchObject({ perfect: false, mistakes: 1 });
  });

  it("does so by the word too", () => {
    const judge = (drawing: string) =>
      grade(drawing, "I met Mary there", [edit(11, 16, "their")], "Mary", "word");
    expect(judge("I met [Mary] [their]")).toMatchObject({ perfect: true, mistakes: 0, clean: 2 });
    expect(judge("[I] met [Mary] [their]")).toMatchObject({ perfect: false, mistakes: 1 });
  });
});

describe("judging marks by the word", () => {
  const judge = judged("word");
  const theirs = [edit(3, 5, "re")];

  it("takes a typo's letters, or its whole word", () => {
    for (const drawing of ["the[re] hat", "[there] hat", "t[here] hat"])
      expect(judge("their hat", theirs, drawing)).toMatchObject({
        went: ["caught"],
        perfect: true,
      });
    for (const drawing of ["the[r]e hat", "[the]re hat"])
      expect(judge("their hat", theirs, drawing)).toMatchObject({
        went: ["found"],
        mistakes: 0,
        perfect: false,
      });
    expect(judge("their hat", theirs, "there hat").went).toEqual(["missed"]);
  });

  it("takes the whole word where a letter or a space was dropped", () => {
    const lost = (original: string, e: Edit, drawing: string) =>
      judge(original, [e], drawing).went[0];
    expect(lost("a restful day", edit(5, 6, ""), "a [resful] day")).toBe("caught");
    expect(lost("a restful day", edit(8, 9, ""), "a [restfu] day")).toBe("caught");
    expect(lost("a restful day", edit(2, 3, ""), "a [estful] day")).toBe("caught");
    expect(lost("a lot of it", edit(1, 2, ""), "[alot] of it")).toBe("caught");
    // A word that was split is both its parts.
    expect(lost("see today now", edit(6, 6, " "), "see [to] [day] now")).toBe("caught");
    expect(lost("see today now", edit(6, 6, " "), "see [to] day now")).toBe("found");
    // A missing word is in neither of its neighbours.
    expect(judge("on the back row", [edit(3, 7, "")], "on [back] row")).toMatchObject({
      went: ["missed"],
      near: 4,
    });
  });

  it("finds both typos in a word that is marked whole", () => {
    const both = [edit(5, 6, ""), edit(8, 9, "")];
    expect(judge("a restful day", both, "a [resfu] day")).toMatchObject({
      went: ["caught", "caught"],
      perfect: true,
    });
    expect(judge("a restful day", both, "a res^fu day").went).toEqual(["caught", "missed"]);
  });

  it("counts words marked by mistake, not letters", () => {
    expect(judge("their hat is on", theirs, "[there] hat [is] [on]")).toMatchObject({
      mistakes: 2,
    });
    expect(judge("their hat is on", theirs, "the[re] hat i[s] on")).toMatchObject({ mistakes: 1 });
    expect(judge("their hat is on", theirs, "the[re] hat is^ on")).toMatchObject({ mistakes: 1 });
    // The next word does not touch the typo's.
    expect(judge("their hat is on", theirs, "[there] [hat] is on")).toMatchObject({ mistakes: 1 });
  });

  it("takes any one answer, and forgives another", () => {
    const twice = [edit(3, 3, "the ")];
    for (const drawing of ["in [the] the hat", "in the [the] hat"])
      expect(judge("in the hat", twice, drawing).perfect).toBe(true);
    expect(judge("in the hat", twice, "in [the] [the] hat")).toMatchObject({
      went: ["caught"],
      mistakes: 0,
      perfect: false,
    });
    expect(judge("balloon", [edit(2, 3, "")], "bal^oon").perfect).toBe(true);
    expect(judge("enough", [edit(3, 6, "uf")], "eno[uf]^").perfect).toBe(true);
  });

  it("is perfect with no marks where nothing is wrong", () => {
    expect(judge("all right", [], "all right").perfect).toBe(true);
    expect(judge("all right", [], "[a]ll right")).toMatchObject({ mistakes: 1, perfect: false });
  });

  it("is the way for languages written with spaces", () => {
    expect(markUnitOf({})).toBe("word");
    expect(markUnitOf({ wordBreaks: "segmenter" })).toBe("character");
  });
});
