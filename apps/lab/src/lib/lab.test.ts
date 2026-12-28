// The lab shows what the engine does, so these check it against the engine itself, on real
// subtitles in both languages.
import {
  applyEdit,
  candidates,
  createRandom,
  defineGamePack,
  factors,
  likeness,
  prepareTrack,
  R,
  type TrackContext,
} from "@typo-hero/core";
import english from "@typo-hero/pack-english";
import { beforeAll, describe, expect, it } from "vitest";
import { createBench, type Bench, type Tuning } from "./bench";
import { codeOf } from "./code";
import { cantoneseStory, englishStory } from "./fixture";
import { explain, rerate } from "./rate";
import { look, rowsOf } from "./sandbox";
import { changesOf, withChanges } from "./saved";
import { count, cuesOf, readLines } from "./statistics";
import type { Story } from "./story";

const stories: Record<string, Story> = {};
let anyStyle: Story;

beforeAll(async () => {
  stories.english = await englishStory();
  stories.cantonese = await cantoneseStory();
  anyStyle = await cantoneseStory(null);
}, 120_000);

const LANGUAGES = ["english", "cantonese"] as const;

/** Every seventh line, which is plenty and keeps the tests quick. */
const someLines = ({ cues }: Story) => cues.filter((_, i) => i % 7 === 0);

/** Changes of every sort: a start, a setting, a factor gone, one from a measure, and a rule. */
function changed({ own, pack, factors: listed }: Bench): Tuning {
  const tuning = structuredClone(own);
  const [first, second] = pack.kinds.map((k) => tuning.kinds[k.id]!);
  first!.start += 0.4;
  delete first!.factors[Object.keys(first!.factors)[0]!];
  const made = [...listed.values()].find((f) => f.measure?.of === "change")!;
  first!.factors[made.factor.id] = { maxAmount: 1.2, neutralDistance: 0.4 };
  second!.start -= 0.3;
  tuning.rules[pack.rules.at(-1)!.id] = {
    start: 3.1,
    factors: { lineEnd: { ...R.use(factors.lineEnd).settings } },
  };
  tuning.adjust.start += 0.1;
  tuning.adjust.factors.lineStart!.first = -0.5;
  return tuning;
}

/** The engine's own typos for some lines, on the pack with these ratings. */
function byEngine({ setup, bench, cues, ctx }: Story, tuning: Tuning) {
  const pack = bench.tuned(tuning);
  const tuned: TrackContext = { ...prepareTrack({ ...setup, pack }, cues), names: ctx.names };
  return someLines({ cues } as Story).map((cue) => candidates(cue, tuned, createRandom(1)));
}

describe.each(LANGUAGES)("%s ratings", (language) => {
  it("match the engine's, before and after the settings change", { timeout: 60_000 }, () => {
    const story = stories[language]!;
    const read = readLines(story, someLines(story));
    for (const tuning of [story.bench.own, changed(story.bench)]) {
      const engine = byEngine(story, tuning).flat();
      const lab = read.flatMap(({ edits }) => rerate(story.bench, tuning, edits));
      expect(lab.length).toBeGreaterThan(200);
      const brief = (e: (typeof lab)[number]) => [e.rule, e.start, e.replacement, e.difficulty];
      expect(lab.map(brief)).toEqual(engine.map(brief));
    }
  });

  it("are the pack's own while nothing is changed", { timeout: 60_000 }, () => {
    const story = stories[language]!;
    const ctx = { ...story.ctx, pack: story.bench.pack };
    const pack = someLines(story).flatMap((cue) => candidates(cue, ctx, createRandom(1)));
    const tuned = byEngine(story, story.bench.own).flat();
    expect(tuned.map((e) => e.difficulty)).toEqual(pack.map((e) => e.difficulty));
  });

  it("come back from saved text, and from the code", { timeout: 60_000 }, () => {
    const { bench } = stories[language]!;
    expect(changesOf(bench, bench.own)).toEqual({});
    expect(codeOf(bench, bench.own)).toBe("");
    const tuning = changed(bench);
    const saved = JSON.parse(JSON.stringify(changesOf(bench, tuning)));
    expect(withChanges(bench, saved)).toEqual({ tuning, problems: [] });

    // Run the code as a pack would, and read the ratings back out of it.
    const names = [...bench.factors.values()].filter((f) => f.origin === "pack");
    const code = codeOf(bench, tuning).replaceAll(": DifficultyPart[]", "");
    const lists = [...code.matchAll(/const (\w+) = \[/g)].map((m) => m[1]!);
    const run = new Function(
      "factors",
      "R",
      "likeness",
      ...names.map((f) => f.factor.id),
      `${code}\nreturn { ${lists.join(", ")} };`,
    );
    const parts = run(factors, R, likeness, ...names.map((f) => f.factor));
    const kind = bench.pack.kinds[0]!;
    const again = createBench(
      { ...bench.pack, kinds: [{ ...kind, difficulty: Object.values(parts)[0] as never }] },
      stories[language]!.setup.measures.list(),
    );
    expect(again.own.kinds[kind.id]).toEqual({
      ...tuning.kinds[kind.id]!,
      start: expect.closeTo(tuning.kinds[kind.id]!.start, 5),
    });
    expect(lists).toHaveLength(4);
  });
});

describe("saved settings", () => {
  it("leave out what does not fit the pack, and say so", () => {
    const { bench } = stories.english!;
    const { tuning, problems } = withChanges(bench, {
      kinds: {
        spelling: { start: 2, factors: { nothing: {}, wordEdge: { atFirstLetter: "x" } } },
        gone: { start: 1, factors: {} },
        capitals: "broken",
      },
      rules: { gone: null },
    });
    expect(tuning.kinds.spelling).toEqual({
      start: 2,
      factors: { wordEdge: R.use(factors.wordEdge).settings },
    });
    expect(tuning.kinds.capitals).toEqual(bench.own.kinds.capitals);
    expect(problems).toHaveLength(4);
    expect(withChanges(bench, null)).toEqual({ tuning: bench.own, problems: [] });
    expect(withChanges(bench, [1]).tuning).toEqual(bench.own);
  });
});

describe("a pack with functions in its ratings", () => {
  it("keeps them, as parts with no settings", () => {
    const pack = defineGamePack({
      ...english,
      kinds: english.kinds.map((k) =>
        k.id === "capitals" ? { ...k, difficulty: [2, R.perExtraChar(-0.5), () => 0.25] } : k,
      ),
    });
    const { bench } = stories.english!;
    const own = createBench(pack, []);
    expect(Object.keys(own.own.kinds.capitals!.factors)).toHaveLength(2);
    expect(bench.factors.size).toBeGreaterThan(own.factors.size);
    const code = codeOf(own, {
      ...own.own,
      kinds: { ...own.own.kinds, capitals: { ...own.own.kinds.capitals!, start: 3 } },
    });
    expect(code).toContain("Keep the pack's own function");
    const story = { ...stories.english!, bench: own };
    story.ctx = { ...story.ctx, pack: own.reading };
    const [line] = readLines(story, cuesOf(story, ["We met on Monday at noon"]));
    const capital = line!.edits.find((e) => e.kind === "capitals")!;
    const { own: worked } = explain(own, own.own, capital);
    expect(worked.factors.map((f) => f.amount)).toEqual([0, 0.25]);
  });
});

/** The sandbox's rows for a typo, by the settings the pack has. */
function rows(story: Story, right: string, typo: string) {
  const found = look(story, right, typo, 3)!;
  return { found, rows: rowsOf(story, story.bench.own, found) };
}

describe("the sandbox", () => {
  it.each([
    ["cantonese", "我哋一齊去公園", "我哋一起去公園", "written", "written-word"],
    ["cantonese", "佢真係好叻", "佢真系好叻", "same-sound", "mixup"],
    ["cantonese", "佢聽日會來學校", "佢聽日會来學校", "simplified", "simplified"],
    ["cantonese", "佢話我想去", "佢話我我想去", "added", "doubled-word"],
    ["cantonese", "佢係噉講", "佢係咁講", "standardization", "other-character"],
    [
      "english",
      "They left their coats behind",
      "They left there coats behind",
      "sound-alike",
      null,
    ],
  ] as const)("in %s explains %s → %s as %s", (language, right, typo, kind, rule) => {
    const story = stories[language]!;
    const { found, rows: all } = rows(story, right, typo);
    expect(found.isTypo).toBe(true);
    const made = all.find((r) => r.makers.length)!;
    expect(made.kind).toBe(kind);
    if (rule) expect(made.makers.map((m) => m.rule)).toContain(rule);
    // The first row is the typo the engine itself would plant, rating included.
    const ctx = { ...story.ctx, pack: story.bench.pack };
    const cue = { text: right, start: 0, end: 3 };
    const real = candidates(cue, ctx, createRandom(1)).find((e) => applyEdit(right, e) === typo)!;
    expect(found.planted).toBe(real.rule);
    const row = all.find((r) => r.makers.some((m) => m.rule === real.rule))!;
    expect(row.worked.difficulty).toBe(real.difficulty);
    // Every kind has a row, whether or not it would make the typo.
    expect(new Set(all.map((r) => r.kind)).size).toBe(story.bench.pack.kinds.length);
  });

  it("says when the house style accepts a change", () => {
    const { found } = rows(anyStyle, "佢係噉講", "佢係咁講");
    expect(found.isTypo).toBe(false);
    expect(found.planted).toBeNull();
    expect(found.notes.join()).toContain("house style counts both lines as right");
  });

  it("reads a Simplified line in the dictionary's script", () => {
    const { found, rows: all } = rows(anyStyle, "我们一齐去学校", "我们一起去学校");
    expect(found.was).toContain("學校");
    expect(all[0]).toMatchObject({ kind: "written" });
    expect(all[0]!.makers.length).toBeGreaterThan(0);
    // Under a style that is only in Traditional, the line plays in Traditional.
    expect(rows(stories.cantonese!, "我们一齐去学校", "我们一起去学校").found.now).toContain("學");
  });

  it("shows each measure for the word and the changed text", () => {
    const { found } = rows(stories.english!, "They left their coats", "They left there coats");
    const sound = found.measures.find((m) => m.role === "sound")!;
    expect(sound.word).toMatchObject({ was: "their", now: "there", distance: 0, stoodIn: false });
    const odd = rows(stories.english!, "I said but no", "I said bdt no").found;
    expect(odd.measures.find((m) => m.role === "sound")!.word!.stoodIn).toBe(true);
  });

  it("rates a rule on its own once it has a rating of its own", () => {
    const story = stories.english!;
    const found = look(story, "They left their coats", "They left there coats", 3)!;
    const tuning = structuredClone(story.bench.own);
    tuning.rules[found.planted!] = { start: 4.5, factors: {} };
    const own = rowsOf(story, tuning, found)[0]!;
    expect(own).toMatchObject({ rule: found.planted });
    expect(own.worked.own.start).toBe(4.5);
  });

  it("has nothing to say about lines that are the same, or empty", () => {
    expect(look(stories.english!, "Same", " Same ", 3)).toBeNull();
    expect(look(stories.english!, "", "x", 3)).toBeNull();
  });
});

describe("statistics", () => {
  it("leave out lines too short to get a typo in play", () => {
    const story = stories.english!;
    const lines = readLines(story, cuesOf(story, ["Their", "They left their coats behind"]));
    const { typos, bare } = count(story.bench, story.bench.own, lines, { at: "even", as: "rush" });
    expect(typos.some((t) => t.line === 0)).toBe(true);
    expect(typos.filter((t) => t.line === 0).every((t) => t.chance === 0)).toBe(true);
    expect(bare).toBe(1);
  });
});

describe.each(LANGUAGES)("%s statistics", (language) => {
  it("count every typo, and give chances that add up", { timeout: 60_000 }, () => {
    const story = stories[language]!;
    const lines = readLines(story, someLines(story).slice(0, 20));
    const all = lines.flatMap((l) => l.edits).length;
    for (const as of ["rush", "proof"] as const) {
      const even = count(story.bench, story.bench.own, lines, { at: "even", as });
      expect(even.total.all.possible).toBe(all);
      expect(even.total.all.chance).toBeCloseTo(1, 6);
      const byKind = even.kinds.reduce((sum, k) => sum + k.all.possible, 0);
      expect(byKind).toBe(all);
      const byLevel = even.total.levels.reduce((sum, c) => sum + c.chance, 0);
      expect(byLevel).toBeCloseTo(1, 6);
      // Aiming at a harder fruit plants harder typos.
      const mean = (at: 1 | 5) => count(story.bench, story.bench.own, lines, { at, as }).mean!;
      expect(mean(5)).toBeGreaterThan(mean(1) + 0.5);
    }
  });
});
