// Rush, Hunt and what they share: reading load and pacing, lines with several typos, and planting runs.
import { describe, expect, it } from "vitest";
import {
  apart,
  applyEdit,
  compose,
  createGameEvents,
  createHunt,
  createPlanter,
  createReader,
  createRush,
  NORMAL,
  breakTimes,
  tapAt,
  wordsOf,
  tapZone,
  type Cue,
  type Edit,
  type GameEventMap,
  type Level,
  type PlannedLine,
} from "../src/index";
import { generic } from "./fixtures/generic";

const edit = (start: number, end: number, replacement: string, difficulty = 3): Edit => ({
  start,
  end,
  replacement,
  kind: "k",
  rule: "r",
  note: "",
  weight: 1,
  features: {},
  difficulty,
  difficultyParts: [],
  factorValues: {},
});

const planned = (
  index: number,
  start: number,
  text: string,
  typos: Edit[] = [],
  level: Level = 1,
): PlannedLine => ({
  track: "t",
  index,
  start,
  end: start + 2,
  original: text,
  level,
  rate: 1,
  pause: 0,
  typos,
});

/** Every event a game announces, in order. */
function recorder() {
  const events = createGameEvents();
  const seen: { type: keyof GameEventMap; e: unknown }[] = [];
  events.on("*", (type, e) => seen.push({ type, e }));
  return { events, seen, types: () => seen.map((s) => s.type) };
}

describe("reading load and pacing", () => {
  // Letters a second: no load at 10, all 3.5 at 20; typos themselves span 1.5 to 3.5.
  const reader = createReader({ easy: 10, hard: 20 }, wordsOf);
  /** Lines of 30 letters, each on screen for `seconds`. */
  const stretch = (seconds: number, n = 4) =>
    Array.from({ length: n }, (_, i) => ({
      text: "abcdefghij abcdefghij abcdefghij",
      start: i * 10,
      end: i * 10 + seconds,
    }));

  it("counts letters, or words, over time on screen", () => {
    const lines = [
      { text: "abc de", start: 0, end: 1 },
      { text: "fgh!", start: 5, end: 6 },
    ];
    expect(reader.speed(lines)).toBe(4); // 8 letters in 2 seconds; the gap is left out
    const words = createReader({ unit: "words", easy: 2, hard: 4 }, wordsOf);
    expect(words.speed(lines)).toBe(1.5); // 3 words, the "!" not one
    expect(reader.speed(lines, { rate: 2, aim: 0 })).toBe(8);
    // Aimed at 2 letters a second, the first line (5 letters in 1 second) needs 1.5 more and
    // the second (3 in 1) needs 0.5, which a pause of 1 covers: 8 letters in 4.5 seconds.
    expect(reader.speed(lines, { rate: 1, aim: 2 })).toBe(8 / 4.5);
  });

  it("weighs letters by their script, when the pack says so", () => {
    const weighed = createReader({ easy: 3, hard: 6, weights: { Han: 1, other: 0.5 } }, wordsOf);
    expect(weighed.count("你OK嗎？3")).toBe(3.5); // 2 characters, and 3 others at half
    expect(createReader({ easy: 3, hard: 6, weights: { Latin: 2 } }, wordsOf).count("ab你")).toBe(
      5,
    );
  });

  it("adds difficulty from the easy speed to the hard one", () => {
    expect(reader.load(8)).toBe(0);
    expect(reader.load(15)).toBe(1.8); // half of 3.5, rounded
    expect(reader.load(40)).toBe(3.5);
    expect(createReader(undefined, wordsOf).load(40)).toBe(0); // a pack with no reading
  });

  it("aims its pauses at the speed that leaves room for easy typos", () => {
    // 15 letters a second: a load of 1.8. Mango wants none, so lines slow to 10 a second.
    expect(reader.pace(stretch(2), 1)).toEqual({ rate: 1, aim: 10 });
    // Persimmon allows 0.5 of load: 11.4 letters a second.
    expect(reader.pace(stretch(2), 2).aim).toBeCloseTo(11.43, 2);
    // Lychee allows 1.5, Cherry 2.5: higher levels allow faster lines before a pause.
    expect(reader.pace(stretch(2), 3).aim).toBeCloseTo(14.29, 2);
    expect(reader.pace(stretch(2), 4).aim).toBeCloseTo(17.14, 2);
    // A stretch that is easy to read still has its fast lines paused at a low level.
    expect(reader.pace(stretch(3), 1)).toEqual({ rate: 1, aim: 10 });
  });

  it("pauses only after lines read too fast, for one to three seconds", () => {
    const aimed = { rate: 1, aim: 10 };
    const line = (text: string, seconds: number) => ({ text, start: 0, end: seconds });
    const thirty = "abcdefghij abcdefghij abcdefghij"; // 30 letters need 3 seconds at 10 a second
    // A line that needs a second more waits a second; one that needs 2.5 waits 2.5.
    expect(reader.pauseAfter(line(thirty, 2), aimed)).toBe(1);
    expect(reader.pauseAfter(line(thirty, 0.5), aimed)).toBe(2.5);
    // Pauses grow in half seconds, and no line waits more than the longest pause.
    expect(reader.pauseAfter(line(thirty, 1.7), aimed)).toBe(1.5);
    expect(reader.pauseAfter(line(thirty, 0.01), aimed)).toBe(3);
    // A short or slow line is left alone, and so is one only a moment too fast (under half
    // the shortest pause); one a little more too fast gets the shortest.
    expect(reader.pauseAfter(line("abc", 3), aimed)).toBe(0);
    expect(reader.pauseAfter(line(thirty, 3), aimed)).toBe(0);
    expect(reader.pauseAfter(line(thirty, 2.6), aimed)).toBe(0);
    expect(reader.pauseAfter(line(thirty, 2.4), aimed)).toBe(1);
    // With no aim, nothing pauses; a pack may change the range.
    expect(reader.pauseAfter(line(thirty, 0.5), NORMAL)).toBe(0);
    const long = createReader({ easy: 10, hard: 20, minPause: 2, maxPause: 2.5 }, wordsOf);
    expect(long.pauseAfter(line(thirty, 0.5), aimed)).toBe(2.5);
    expect(long.pauseAfter(line(thirty, 2), aimed)).toBe(2); // needs 1: half the shortest
    expect(long.pauseAfter(line(thirty, 2.4), aimed)).toBe(0);
  });

  it("plays faster when the typos alone would have to be too hard", () => {
    // 10 letters a second: no load, so Plum's typos would need 5. It wants 1.5 of load.
    expect(reader.pace(stretch(3), 5)).toEqual({ rate: 1.25, aim: 0 });
    expect(reader.pace(stretch(2.5), 5)).toEqual({ rate: 1.2, aim: 0 }); // 14.3 / 12
    // Cherry wants 0.5: 11.4 letters a second.
    expect(reader.pace(stretch(3), 4)).toEqual({ rate: 1.15, aim: 0 });
    expect(reader.pace(stretch(2), 4).rate).toBe(1);
  });

  it("pauses while each line is still on screen", () => {
    const lines = [
      { start: 0, end: 2 },
      { start: 1.5, end: 3 },
      { start: 5, end: 6 },
    ];
    expect(breakTimes(lines)).toEqual([1.45, 2.95]);
  });
});

describe("lines with several typos", () => {
  const original = "the cat sat on the warm mat";

  it("show the typos still on, with each one's tap zone", () => {
    const typos = [
      { edit: edit(4, 7, "cot"), on: true },
      { edit: edit(19, 24, ""), on: true }, // "warm " dropped
    ];
    const { text, zones } = compose(original, typos);
    expect(text).toBe("the cot sat on the mat");
    expect(zones[0]).toEqual({ from: 4, to: 7 });
    // A dropped word can be tapped on either word beside the gap.
    expect(zones[1]).toEqual({ from: 15, to: 20 });
    // A found typo shows the original there, and its zone marks only the restored word.
    const fixed = compose(original, [typos[0]!, { ...typos[1]!, on: false }]);
    expect(fixed.text).toBe("the cot sat on the warm mat");
    expect(fixed.zones[1]).toEqual({ from: 19, to: 23 });
  });

  it("tap either copy of text added as a copy of its neighbor", () => {
    // "我我" from "我": the first 我 is as much the typo as the second.
    const dup = compose("我食飯", [{ edit: edit(1, 1, "我"), on: true }]);
    expect(dup.text).toBe("我我食飯");
    expect(dup.zones[0]).toEqual({ from: 0, to: 2 });
    // The same when the copy goes in before the original, and for a run of copies.
    expect(compose("食飯", [{ edit: edit(0, 0, "食"), on: true }]).zones[0]).toEqual({
      from: 0,
      to: 2,
    });
    expect(compose("哈哈", [{ edit: edit(2, 2, "哈"), on: true }]).zones[0]).toEqual({
      from: 0,
      to: 3,
    });
    // A word copied with its space.
    expect(compose("go the way", [{ edit: edit(6, 6, " the"), on: true }]).zones[0]).toEqual({
      from: 2,
      to: 10,
    });
    // Added text that is not a copy keeps its own zone, and so does a changed word.
    expect(compose("我食飯", [{ edit: edit(1, 1, "又"), on: true }]).zones[0]).toEqual({
      from: 1,
      to: 2,
    });
    expect(compose("我我食", [{ edit: edit(1, 2, "你"), on: true }]).zones[0]).toEqual({
      from: 1,
      to: 2,
    });
  });

  it("must be at least a word apart", () => {
    const near = [
      { edit: edit(4, 7, "cot"), on: true },
      { edit: edit(8, 11, "sit"), on: true },
    ];
    const far = [
      { edit: edit(4, 7, "cot"), on: true },
      { edit: edit(24, 27, "map"), on: true },
    ];
    expect(apart(original, near)).toBe(false);
    expect(apart(original, far)).toBe(true);
  });

  it("are tapped by the word, or the gap between two words", () => {
    expect(tapAt("big red dog", 5)).toEqual({ from: 4, to: 7, gap: false });
    expect(tapAt("big red dog", 3)).toEqual({ from: 0, to: 7, gap: true });
    expect(tapAt("   ", 1)).toBeNull();
    expect(tapZone("big dog", 4, 0)).toEqual({ from: 0, to: 5 });
  });
});

describe("Rush", () => {
  const lines = [
    planned(0, 0, "Warm up line."),
    planned(1, 3, "the cot sat here", [], 1),
    planned(2, 6, "A clean line.", [], 1),
    planned(3, 9, "Another clean one.", [], 2),
    planned(4, 12, "Last line now.", [], 2),
  ];
  lines[1]!.typos = [edit(4, 7, "cot")];
  lines[1]!.original = "the cat sat here";
  lines[4]!.typos = [edit(0, 4, "Lsat")];

  it("shows two lines at a time, and counts a tap on the typo's word", () => {
    const { events, types } = recorder();
    const rush = createRush(lines, { events });
    rush.tick(3.1);
    expect(rush.showing().map((l) => l.number)).toEqual([0, 1]);
    expect(rush.lines[1]!.shown).toBe("the cot sat here");
    expect(rush.tap(1, 5)).toBe("hit");
    expect(rush.lines[1]!.shown).toBe("the cat sat here");
    expect(rush.lines[1]!.state).toBe("caught");
    expect(rush.tap(1, 5)).toBe("ignored"); // already found
    expect(types()).toContain("hit");
  });

  it("costs a life for a wrong tap or a miss, and gives one back at a new level", () => {
    const { events, seen } = recorder();
    const rush = createRush(lines, { events, lives: 3 });
    rush.tick(3.1);
    expect(rush.tap(0, 0)).toBe("wrong"); // the warm-up has no typo
    expect(rush.lines[0]!.state).toBe("false-alarm");
    expect(rush.lives).toBe(2);
    rush.tick(6.1);
    rush.tick(9.1); // line 1 leaves with its typo: missed, then level 2 starts
    expect(rush.lines[1]!.state).toBe("missed");
    const up = seen.find((s) => s.type === "level-up")!.e as GameEventMap["level-up"];
    expect(up).toMatchObject({ level: 2, lifeBack: true, spike: false });
    expect(rush.lives).toBe(2); // lost two, got one back
    expect(rush.level).toBe(2);
  });

  it("plays each level at its own pace, and says when it gets faster", () => {
    const { events, seen } = recorder();
    const paced = lines.map((l) => ({ ...l, ...(l.level === 2 && { rate: 1.2, pause: 0.5 }) }));
    const rush = createRush(paced, { events });
    expect(rush.rate).toBe(1);
    rush.tick(9.1);
    expect(rush.rate).toBe(1.2);
    const up = seen.find((s) => s.type === "level-up")!.e as GameEventMap["level-up"];
    expect(up.faster).toBe(true);
    // A pause after each line but the last, while the line is still on screen.
    expect(rush.breaks.map((b) => b.seconds)).toEqual([0, 0, 0, 0.5]);
    expect(rush.breaks[3]!.at).toBe(10.95);
  });

  it("ends after the last line, with every typo in the result", () => {
    const rush = createRush(lines);
    expect(rush.tick(12.1)).toBe(false);
    expect(rush.tick(16)).toBe(true);
    const result = rush.finish();
    expect(result.typos.map((t) => t.outcome)).toEqual(["missed", "missed"]);
    expect(result.cleared).toBe(true); // lives left after two misses
    expect(result.reached).toBe(2);
  });

  it("is over when the lives run out", () => {
    const rush = createRush(lines, { lives: 1 });
    rush.tick(0.1);
    rush.tap(0, 0);
    expect(rush.over).toBe(true);
    expect(rush.finish().cleared).toBe(false);
  });

  it("marks the spike: the first level with several typos a line", () => {
    const { events, seen } = recorder();
    const climb = [planned(0, 0, "a b c", [], 3), planned(1, 3, "d e f", [], 4)];
    createRush(climb, { events }).tick(3.1);
    const up = seen.find((s) => s.type === "level-up")!.e as GameEventMap["level-up"];
    expect(up).toMatchObject({ level: 4, spike: true, hot: true });
  });
});

describe("Rush, a word dropped at the edge of a line", () => {
  // "the" ends line 1 in the original; line 2 starts with "park".
  const make = (second: PlannedLine["typos"] = [], first = [edit(10, 14, "")]) => {
    const lines = [
      planned(0, 0, "Warm up line."),
      planned(1, 3, "we went to the", first),
      planned(2, 6, "park and home", second),
      planned(3, 9, "Another clean one."),
    ];
    return createRush(lines);
  };

  it("can be tapped on the first word of the next line, or the last word of its own", () => {
    const rush = make();
    rush.tick(6.1);
    expect(rush.lines[1]!.shown).toBe("we went to");
    expect(rush.tap(2, 1)).toBe("hit"); // "park"
    expect(rush.lines[1]!.state).toBe("caught");
    expect(rush.lines[2]!.state).toBe("showing"); // no life lost, and no false alarm
    const again = make();
    again.tick(6.1);
    expect(again.tap(1, 8)).toBe("hit"); // "to"
  });

  it("is a wrong tap on any other word of the next line", () => {
    const rush = make();
    rush.tick(6.1);
    expect(rush.tap(2, 6)).toBe("wrong"); // "and"
    expect(rush.lines[1]!.marks[0]!.on).toBe(true);
  });

  it("can be tapped on the last word of the line before, when dropped at the start", () => {
    const rush = createRush([
      planned(0, 0, "Warm up line."),
      planned(1, 3, "we went to"),
      planned(2, 6, "the park", [edit(0, 4, "")]),
    ]);
    rush.tick(6.1);
    expect(rush.lines[2]!.shown).toBe("park");
    expect(rush.tap(1, 8)).toBe("hit"); // "to", the line before
    expect(rush.lines[2]!.state).toBe("caught");
    expect(rush.lives).toBe(3);
  });

  it("is not reached from a line that is not showing, or past a word kept", () => {
    const rush = make();
    rush.tick(3.1); // line 2 has not started
    expect(rush.tap(2, 1)).toBe("ignored");
    // A word dropped mid-line is not at an edge: the next line's first word is a wrong tap.
    const mid = make([], [edit(3, 8, "")]);
    mid.tick(6.1);
    expect(mid.tap(2, 1)).toBe("wrong");
  });

  it("leaves the next line's own typo on its first word to that line", () => {
    const rush = make([edit(0, 4, "perk")]);
    rush.tick(6.1);
    expect(rush.tap(2, 1)).toBe("hit");
    expect(rush.lines[1]!.marks[0]!.on).toBe(true); // line 1 still waits
  });
});

describe("Hunt", () => {
  const page = (level: Level) => [
    planned(0, 0, "the cat sat here", [edit(4, 7, "cot")], level),
    planned(1, 3, "A clean line.", [], level),
    planned(2, 6, "Big red dog.", [edit(4, 8, "")], level), // "red " dropped
  ];

  it("fixes, finds and judges wrong edits, against the clock", () => {
    const { events, types } = recorder();
    const hunt = createHunt({ page }, { level: 2, seconds: 30, events });
    expect(hunt.page.lines[0]!.shown).toBe("the cot sat here");
    expect(hunt.submit(1, "A clean lime.").result).toBe("wrong");
    expect(hunt.time).toBe(26);
    expect(hunt.submit(0, "the cat sat here").result).toBe("fixed");
    expect(hunt.time).toBe(29);
    expect(hunt.submit(0, "x").result).toBe("ignored");
    // Changing the words beside the gap finds the typo, even if the fix is wrong.
    const last = hunt.submit(2, "Big blue dog.");
    expect(last).toEqual({ result: "found", cleared: true });
    expect(hunt.pages).toBe(1);
    expect(hunt.time).toBe(37);
    expect(hunt.nextPage().level).toBe(3);
    expect(types()).toEqual(["wrong-tap", "hit", "page-clear"]);
  });

  it("counts typos left on the page as missed, and runs out of time", () => {
    const hunt = createHunt({ page }, { level: 1, seconds: 5 });
    expect(hunt.tick(2)).toBe(false);
    expect(hunt.tick(4)).toBe(true);
    const result = hunt.finish();
    expect(result.typos.map((t) => t.outcome)).toEqual(["missed", "missed"]);
  });
});

describe("planting runs and pages", () => {
  const cues: Cue[] = Array.from({ length: 60 }, (_, i) => ({
    start: i * 3,
    end: i * 3 + 2.5,
    text: `this is subtitle line number ${i} with plenty of letters`,
  }));

  it("climbs the levels, with a warm-up and at least two typos a level", async () => {
    const planter = await createPlanter([{ id: "t", cues }], generic, { seed: 4 });
    const run = planter.run({ level: 2, linesPerLevel: 5 });
    expect(run).toHaveLength(20);
    expect(run[0]!.typos).toEqual([]);
    expect(run.map((l) => l.level)).toEqual([
      2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 5, 5, 5, 5, 5,
    ]);
    for (const lv of [2, 3, 4, 5])
      expect(run.filter((l) => l.level === lv && l.typos.length).length).toBeGreaterThanOrEqual(2);
    // Lines in a row from one track, each typo a real change.
    for (let i = 1; i < run.length; i++) expect(run[i]!.index).toBe(run[i - 1]!.index + 1);
    for (const line of run)
      for (const e of line.typos) expect(applyEdit(line.original, e)).not.toBe(line.original);
    // Several typos a line only from Cherry up.
    expect(run.filter((l) => l.level < 4).every((l) => l.typos.length <= 1)).toBe(true);
  });

  it("holds at least three typos a level once it has seven lines to put them in", async () => {
    const planter = await createPlanter([{ id: "t", cues }], generic, { seed: 5 });
    // The warm-up leaves the first level seven lines, which is enough.
    const run = planter.run({ level: 1, top: 3, linesPerLevel: 8 });
    for (const lv of [1, 2, 3])
      expect(
        run.filter((l) => l.level === lv).reduce((sum, l) => sum + l.typos.length, 0),
      ).toBeGreaterThanOrEqual(3);
  });

  it("puts several typos in some lines at high levels, never overlapping", async () => {
    const planter = await createPlanter([{ id: "t", cues }], generic, {
      seed: 8,
      extraTypos: [0, 0, 0, 1, 1],
    });
    const run = planter.run({ level: 4, linesPerLevel: 10 });
    const many = run.filter((l) => l.typos.length > 1);
    expect(many.length).toBeGreaterThan(0);
    for (const line of many) {
      const typos = line.typos.map((e) => ({ edit: e, on: true }));
      expect(apart(line.original, typos)).toBe(true);
    }
  });

  it("makes pages with three to four typos, one a line, and repeats with a seed", async () => {
    const a = await createPlanter([{ id: "t", cues }], generic, { seed: 3 });
    const b = await createPlanter([{ id: "t", cues }], generic, { seed: 3 });
    const page = a.page(2);
    expect(page).toHaveLength(7);
    const count = page.filter((l) => l.typos.length).length;
    expect(count >= 3 && count <= 4).toBe(true);
    expect(page.every((l) => l.typos.length <= 1)).toBe(true);
    expect(b.page(2)).toEqual(page);
  });
});
