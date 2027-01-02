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
  climb,
  defineGamePack,
  sectionsOf,
  paceSpeed,
  breakTimes,
  PADDING,
  type Pace,
  tapAt,
  wordsOf,
  tapZone,
  type Cue,
  type Edit,
  type GameEventMap,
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
  section = 0,
): PlannedLine => ({
  track: "t",
  index,
  start,
  end: start + 2,
  original: text,
  section,
  scene: 0,
  hot: false,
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
  // Letters a second: no load at 10, all 3.5 at 20.
  const reader = createReader({ easy: 10, hard: 20 }, wordsOf);

  it("counts letters, or words, over time on screen", () => {
    const lines = [
      { text: "abc de", start: 0, end: 1 },
      { text: "fgh!", start: 5, end: 6 },
    ];
    expect(reader.speed(lines)).toBe(4); // 8 letters in 2 seconds; the gap is left out
    const words = createReader({ unit: "words", easy: 2, hard: 4 }, wordsOf);
    expect(words.speed(lines)).toBe(1.5); // 3 words, the "!" not one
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

  it("turns a pace into a reading speed, on the pack's own scale", () => {
    const speeds = [-0.5, 0, 0.5, 1].map((pace) => paceSpeed({ easy: 10, hard: 20 }, pace));
    expect(speeds).toEqual([5, 10, 15, 20]);
    expect(paceSpeed({ easy: 10, hard: 20 }, -9)).toBe(2); // never slower than a fifth of easy
  });

  it("waits for the player after every line, or never pauses at all", () => {
    const [fast, slow] = [
      { text: "abcdefghij", start: 0, end: 0.1 },
      { text: "a", start: 0, end: 9 },
    ];
    for (const line of [fast, slow]) {
      expect(reader.pauseAfter(line, "wait")).toBe(Infinity);
      expect(reader.pauseAfter(line, "realtime")).toBe(0);
    }
    // A pack with no reading speeds can still wait, but times no pauses.
    const plain = createReader(undefined, wordsOf);
    expect(plain.pauseAfter(fast, "wait")).toBe(Infinity);
    expect(plain.pauseAfter(fast, 0)).toBe(0);
  });

  it("pauses only after lines read too fast, for one to six seconds", () => {
    const aimed = 0; // the easy speed: 10 letters a second
    const line = (text: string, seconds: number) => ({ text, start: 0, end: seconds });
    const thirty = "abcdefghij abcdefghij abcdefghij"; // 30 letters need 3 seconds at 10 a second
    // A line that needs a second more waits a second; one that needs 2.5 waits 2.5.
    expect(reader.pauseAfter(line(thirty, 2), aimed)).toBe(1);
    expect(reader.pauseAfter(line(thirty, 0.5), aimed)).toBe(2.5);
    // Pauses grow in half seconds, and no line waits more than the longest pause.
    expect(reader.pauseAfter(line(thirty, 1.7), aimed)).toBe(1.5);
    expect(reader.pauseAfter(line(thirty, 0.01), aimed)).toBe(3);
    expect(reader.pauseAfter(line(thirty, 0.5), -0.7)).toBe(6); // needs 9.5, at 3 a second
    // A short or slow line is left alone, and so is one only a moment too fast (under half
    // the shortest pause); one a little more too fast gets the shortest.
    expect(reader.pauseAfter(line("abc", 3), aimed)).toBe(0);
    expect(reader.pauseAfter(line(thirty, 3), aimed)).toBe(0);
    expect(reader.pauseAfter(line(thirty, 2.6), aimed)).toBe(0);
    expect(reader.pauseAfter(line(thirty, 2.4), aimed)).toBe(1);
    // A pack may change the range.
    const long = createReader({ easy: 10, hard: 20, minPause: 2, maxPause: 2.5 }, wordsOf);
    expect(long.pauseAfter(line(thirty, 0.5), aimed)).toBe(2.5);
    expect(long.pauseAfter(line(thirty, 2), aimed)).toBe(2); // needs 1: half the shortest
    expect(long.pauseAfter(line(thirty, 2.4), aimed)).toBe(0);
  });

  it("pauses while each line is still on screen", () => {
    const lines = [
      { start: 0, end: 2 },
      { start: 1.5, end: 3 },
      { start: 5, end: 6 },
    ];
    expect(breakTimes(lines).map((b) => b.at)).toEqual([1.45, 2.95, 5.95]);
    // With a tail, it runs on after a line as far as the next one leaves room.
    expect(breakTimes(lines, 0.2).map((b) => b.at)).toEqual([1.45, 3.2, 6.2]);
  });

  it("plays on from just before the next line, but not from before the line itself", () => {
    const lines = [
      { start: 0, end: 2 },
      { start: 2, end: 2.1 },
      { start: 2.1, end: 4 },
    ];
    expect(breakTimes(lines).map((b) => b.from)).toEqual([1.8, 2, Infinity]);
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
    planned(1, 3, "the cot sat here"),
    planned(2, 6, "A clean line."),
    planned(3, 9, "Another clean one.", [], 1),
    planned(4, 12, "Last line now.", [], 1),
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

  it("never ends early: mistakes end the streak and count against their section", () => {
    const { events, types } = recorder();
    const rush = createRush(lines, { events });
    rush.tick(3.1);
    for (let i = 0; i < 8; i++) expect(rush.tap(0, 0)).toBe(i ? "ignored" : "wrong");
    expect(rush.lines[0]!.state).toBe("false-alarm");
    rush.tap(1, 5);
    expect(rush.streak).toBe(1);
    expect(rush.caught).toBe(1);
    rush.tap(1, 0); // the line is done, so taps on it do nothing
    rush.tick(6.1);
    expect(rush.tap(2, 0)).toBe("wrong");
    expect(rush.streak).toBe(0);
    rush.tick(9.1);
    rush.tick(12.1);
    expect(rush.tick(16)).toBe(true); // the last typo leaves unfound
    const result = rush.finish();
    expect(result).toMatchObject({ complete: true, planted: 2, wrongTaps: 2, streak: 1 });
    expect(result.typos.map((t) => t.outcome)).toEqual(["caught", "missed"]);
    expect(result.sections).toEqual([
      { typos: 1, caught: 1, wrongTaps: 2 },
      { typos: 1, caught: 0, wrongTaps: 0 },
    ]);
    expect(types().filter((t) => t === "line-missed")).toHaveLength(1);
  });

  it("can be ended early: the typos not reached are counted apart", () => {
    const rush = createRush(lines);
    rush.tick(3.1);
    expect(rush.finish()).toMatchObject({ complete: false, planted: 2 });
    expect(rush.finish().typos).toHaveLength(1);
  });

  it("times each catch from its line appearing, pauses included", () => {
    const rush = createRush(lines);
    rush.tick(3);
    rush.tick(4, 0); // 1 second of media
    rush.tick(4, 1.5); // held at a pause for 1.5
    rush.tap(1, 5);
    expect(rush.finish().typos[0]!.reaction).toBeCloseTo(2.5);
    // Pauses before the line appeared do not count.
    const later = createRush(lines);
    later.tick(2, 5);
    later.tick(4, 5);
    later.tap(1, 5);
    expect(later.finish().typos[0]!.reaction).toBeCloseTo(1);
  });

  it("gives a typo's own fruit, whatever the stage, and calls the hardest rare", () => {
    const { events, seen } = recorder();
    const two = [
      planned(0, 0, "Warm up line."),
      planned(1, 3, "the cat sat", [edit(4, 7, "cot", 2.2)]),
      planned(2, 6, "the dog ran", [edit(4, 7, "dig", 5)]),
    ];
    const rush = createRush(two, { events });
    rush.tick(3.1);
    rush.tap(1, 5);
    rush.tick(6.1);
    rush.tap(2, 5);
    const hits = seen.filter((s) => s.type === "hit").map((s) => s.e);
    expect(hits).toMatchObject([
      { level: 2, rare: false },
      { level: 5, rare: true },
    ]);
  });

  it("pauses after each line for as long as the line says, the last included", () => {
    const { events, seen } = recorder();
    const paced = lines.map((l) => ({ ...l, pause: l.section === 1 ? 0.5 : Infinity }));
    const rush = createRush(paced, { events });
    rush.tick(9.1);
    expect(seen.find((s) => s.type === "stage")!.e).toEqual({
      stage: 2,
      of: 2,
      hot: false,
      spike: false,
    });
    expect(rush.breaks.map((b) => b.seconds)).toEqual(paced.map((l) => l.pause));
    // Each comes a moment after its line, which stays up, and before the next one starts.
    rush.breaks.forEach((b, i) => {
      expect(b.at).toBeLessThanOrEqual(lines[i]!.end + PADDING);
      expect(b.at).toBeLessThan(lines[i + 1]?.start ?? Infinity);
      if (lines[i + 1]) expect(b.from).toBeCloseTo(lines[i + 1]!.start - PADDING);
    });
  });

  it("marks where the frenzy starts: the first section with several typos a line", () => {
    const { events, seen } = recorder();
    const run = [
      planned(0, 0, "a b c"),
      { ...planned(1, 3, "d e f", [], 1), hot: true },
      { ...planned(2, 6, "g h i", [], 2), hot: true },
    ];
    createRush(run, { events }).tick(6.1);
    expect(seen.filter((s) => s.type === "stage").map((s) => s.e)).toMatchObject([
      { stage: 2, spike: true, hot: true },
      { stage: 3, spike: false, hot: true },
    ]);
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
    expect(rush.lines[2]!.state).toBe("showing"); // no false alarm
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
    expect(rush.finish().wrongTaps).toBe(0);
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
  /** The rating each page was asked for. */
  let asked: number[] = [];
  const page = ({ rating }: { rating: number }) => {
    asked.push(rating);
    return [
      planned(0, 0, "the cat sat here", [edit(4, 7, "cot")]),
      planned(1, 3, "A clean line."),
      planned(2, 6, "Big red dog.", [edit(4, 8, "")]), // "red " dropped
    ];
  };
  const stages = [{ rating: 2 }, { rating: 3 }];

  it("fixes, finds and judges wrong edits, against the clock", () => {
    asked = [];
    const { events, types } = recorder();
    const hunt = createHunt({ page }, { stages, seconds: 30, events });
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
    // Each page is a stage on, and the last stage repeats.
    hunt.nextPage();
    expect(asked).toEqual([2, 3]);
    expect(types()).toEqual(["wrong-tap", "hit", "page-clear"]);
  });

  it("counts typos left on the page as missed, and runs out of time", () => {
    const hunt = createHunt({ page }, { stages, seconds: 5 });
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

  const sum = (lines: readonly PlannedLine[]) => lines.reduce((n, l) => n + l.typos.length, 0);

  it("plays its sections in order, with a warm-up and at least two typos in each", async () => {
    const planter = await createPlanter([{ id: "t", cues }], generic, { seed: 4 });
    const run = planter.run(sectionsOf(climb(1.5, 4, 0), 0), { linesPerSection: 5 });
    expect(run).toHaveLength(25);
    expect(run[0]!.typos).toEqual([]);
    expect(run.map((l) => l.section)).toEqual(run.map((_, i) => Math.floor(i / 5)));
    for (const s of [0, 1, 2, 3, 4])
      expect(sum(run.filter((l) => l.section === s))).toBeGreaterThanOrEqual(2);
    // Lines in a row from one track, each typo a real change.
    for (let i = 1; i < run.length; i++) expect(run[i]!.index).toBe(run[i - 1]!.index + 1);
    for (const line of run)
      for (const e of line.typos) expect(applyEdit(line.original, e)).not.toBe(line.original);
    // With no chance of extra typos, one a line at most, and no frenzy.
    expect(run.every((l) => l.typos.length <= 1 && !l.hot)).toBe(true);
  });

  it("holds at least three typos a section once it has seven lines to put them in", async () => {
    const planter = await createPlanter([{ id: "t", cues }], generic, { seed: 5 });
    // The warm-up leaves the first section seven lines, which is enough.
    const thin = climb(1, 3, 0).map((stage) => ({ ...stage, crowd: 0 }));
    const run = planter.run(sectionsOf(thin, 0));
    for (const s of [0, 1, 2, 3, 4]) expect(sum(run.filter((l) => l.section === s))).toBe(3);
  });

  it("keeps a rule's typos to the stages with the fruits it names", async () => {
    const rules = generic.rules.map((rule) => ({ ...rule, upToLevel: 2 as const }));
    const swaps = { ...rules[0]!, id: "anywhere", upToLevel: 5 as const };
    const pack = defineGamePack({ ...generic, rules: [...rules, swaps] });
    const stages = { easy: new Set<string>(), hard: new Set<string>() };
    for (let seed = 1; seed <= 5; seed++) {
      const planter = await createPlanter([{ id: "t", cues }], pack, { seed });
      // All aim for easy typos, so only the fruit of each stage tells them apart.
      for (const { section, typos } of planter.run(sectionsOf(climb(1.5, 1.5, 1), 0)))
        for (const { rule } of typos) stages[section < 2 ? "easy" : "hard"].add(rule);
    }
    expect([...stages.easy]).toContain("omit");
    expect([...stages.hard]).toEqual(["anywhere"]);
  });

  it("crowds a stage's lines, with several typos in some, never overlapping", async () => {
    const planter = await createPlanter([{ id: "t", cues }], generic, { seed: 8 });
    const calm = { rating: 2, crowd: 0.5, extra: 0 };
    const wild = { rating: 2, crowd: 3, extra: 1 };
    const run = planter.run(sectionsOf([calm, wild], 0), { linesPerSection: 20 });
    const [first, last] = [0, 1].map((s) => run.filter((l) => l.section === s));
    expect(sum(last!)).toBeGreaterThan(2 * sum(first!));
    expect(first!.every((l) => !l.hot) && last!.every((l) => l.hot)).toBe(true);
    const many = last!.filter((l) => l.typos.length > 1);
    expect(many.length).toBeGreaterThan(0);
    for (const line of many) {
      const typos = line.typos.map((e) => ({ edit: e, on: true }));
      expect(apart(line.original, typos)).toBe(true);
    }
  });

  it("plants the same typos, with the same ratings, at every pace", async () => {
    const paced = { ...generic, reading: { easy: 10, hard: 30 } };
    const at = async (pace: Pace) => {
      const planter = await createPlanter([{ id: "t", cues }], paced, { seed: 6 });
      return planter.run(sectionsOf(climb(1, 3.5, 0.3), pace));
    };
    const [waits, slow, fast, realtime] = [
      await at("wait"),
      await at(-0.5),
      await at(0),
      await at("realtime"),
    ];
    for (const run of [slow, fast, realtime])
      expect(run.map((l) => l.typos)).toEqual(waits.map((l) => l.typos));
    const rest = (run: typeof slow) => run.reduce((sum, l) => sum + l.pause, 0);
    expect(waits.every((l) => l.pause === Infinity)).toBe(true);
    expect(rest(slow)).toBeGreaterThan(rest(fast));
    expect(rest(realtime)).toBe(0);
  });

  it("paces each section of a run as it says", async () => {
    const planter = await createPlanter([{ id: "t", cues }], generic, { seed: 6 });
    const stage = { rating: 1, crowd: 1, extra: 0 };
    const mixed = planter.run([
      { ...stage, pace: "wait" },
      { ...stage, pace: "realtime" },
    ]);
    for (const line of mixed) expect(line.pause).toBe(line.section === 0 ? Infinity : 0);
  });

  it("makes pages with three to four typos, one a line, and repeats with a seed", async () => {
    const a = await createPlanter([{ id: "t", cues }], generic, { seed: 3 });
    const b = await createPlanter([{ id: "t", cues }], generic, { seed: 3 });
    const page = a.page({ rating: 2 });
    expect(page).toHaveLength(7);
    const count = page.filter((l) => l.typos.length).length;
    expect(count >= 3 && count <= 4).toBe(true);
    expect(page.every((l) => l.typos.length <= 1)).toBe(true);
    expect(b.page({ rating: 2 })).toEqual(page);
  });
});
