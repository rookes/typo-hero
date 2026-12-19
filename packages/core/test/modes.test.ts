// Rush, Hunt and what they share: pace, lines with several typos, and planting runs.
import { describe, expect, it } from "vitest";
import {
  apart,
  applyEdit,
  compose,
  createGameEvents,
  createHunt,
  createPlanter,
  createRush,
  rateFor,
  stretchSpeed,
  tapAt,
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
): PlannedLine => ({ track: "t", index, start, end: start + 2, original: text, level, typos });

/** Every event a game announces, in order. */
function recorder() {
  const events = createGameEvents();
  const seen: { type: keyof GameEventMap; e: unknown }[] = [];
  events.on("*", (type, e) => seen.push({ type, e }));
  return { events, seen, types: () => seen.map((s) => s.type) };
}

describe("pace", () => {
  const pace = { minSpeed: [0, 12, 14, 15, 16], maxRate: 1.25 } as const;

  it("speeds up only slow speech, in steps, up to the limit", () => {
    expect(rateFor(pace, 1, 8)).toBe(1); // Mango keeps its speed
    expect(rateFor(pace, 3, 14)).toBe(1); // fast enough
    expect(rateFor(pace, 3, 12.5)).toBe(1.1); // 14 / 12.5 = 1.12
    expect(rateFor(pace, 5, 8)).toBe(1.25); // capped
    expect(rateFor(undefined, 5, 8)).toBe(1); // a pack with no pace
  });

  it("measures letters a second over time on screen", () => {
    const lines = [
      { text: "abc de", start: 0, end: 1 },
      { text: "fgh!", start: 5, end: 6 },
    ];
    expect(stretchSpeed(lines)).toBe(4); // 8 letters in 2 seconds; the gap is left out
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

  it("makes pages with two to four typos, one a line, and repeats with a seed", async () => {
    const a = await createPlanter([{ id: "t", cues }], generic, { seed: 3 });
    const b = await createPlanter([{ id: "t", cues }], generic, { seed: 3 });
    const page = a.page(2);
    expect(page).toHaveLength(7);
    const count = page.filter((l) => l.typos.length).length;
    expect(count >= 2 && count <= 4).toBe(true);
    expect(page.every((l) => l.typos.length <= 1)).toBe(true);
    expect(b.page(2)).toEqual(page);
  });
});
