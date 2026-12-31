// The lab shows what the engine does, so these check it against the engine itself, on real
// subtitles in both languages. A real pack is only asked for what holds however it is tuned;
// anything about a certain kind, rule or number is asked of a made-up pack.
import {
  applyEdit,
  candidates,
  chars,
  createPlanter,
  createRandom,
  DIFFICULTIES,
  factors,
  levelOf,
  packSettings,
  likeness,
  prepareTrack,
  R,
  sectionsOf,
  type TrackContext,
} from "@typo-hero/core";
import { beforeAll, describe, expect, it } from "vitest";
import { createBench, type Bench, type Tuning } from "./bench";
import { codeOf } from "./code";
import { bulgarianStory, cantoneseStory, englishStory } from "./fixture";
import { planGames } from "./games";
import { eitherSpelling, madeUp, madeUpStory } from "./made-up";
import { barOf, readStory, spreadOf } from "./pool";
import { explain, rerate } from "./rate";
import { loadOf, look, rowsOf } from "./sandbox";
import { changesOf, withChanges } from "./saved";
import { finds, groupsOf, pickSpots, tableOf } from "./spot";
import { count, cuesOf, readLines } from "./statistics";
import type { Story } from "./story";

const stories: Record<string, Story> = {};

beforeAll(async () => {
  stories.english = await englishStory();
  stories.bulgarian = await bulgarianStory();
  stories.cantonese = await cantoneseStory();
  stories.madeUp = await madeUpStory();
}, 120_000);

const LANGUAGES = ["english", "bulgarian", "cantonese"] as const;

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
  tuning.adjust.factors.lineStart = { ...R.use(factors.lineStart).settings, first: -0.5 };
  tuning.mix ??= Array.from({ length: 5 }, () =>
    Object.fromEntries(pack.kinds.map((k) => [k.id, 10])),
  );
  tuning.mix[4]![pack.kinds[0]!.id] = 50;
  tuning.numbers.reading!.easy = 1.7;
  tuning.numbers.density!.lettersPerTypo = 43;
  tuning.numbers.segments!.crowd = [1, 2];
  tuning.numbers.material!.rareFrom = 0.37;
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
      // One kind's rating is explained at a time, so typos of several kinds are left out.
      const single = lab.filter((e) => !e.alsoMadeBy);
      const explained = single.map((e) => explain(story.bench, tuning, e).difficulty);
      expect(explained).toEqual(single.map((e) => e.difficulty));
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
    const code = codeOf(bench, tuning).replaceAll(/^const (\w+): .+? = ([[{])$/gm, "const $1 = $2");
    const constants = [...code.matchAll(/^const (\w+) = [[{]/gm)].map((m) => m[1]!);
    const lists = constants.filter((name) => /Difficulty$|^adjust$/.test(name));
    const run = new Function(
      "factors",
      "R",
      "likeness",
      ...names.map((f) => f.factor.id),
      `${code}\nreturn { ${constants.join(", ")} };`,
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
    // The rest are whole fields of the pack.
    expect(lists).toHaveLength(4);
    expect(parts.levelMix[4][kind.id]).toBe(50);
    const { reading, density, segments, material, levelMix } = parts;
    const fields = { reading, density, segments, material, levelMix };
    const { numbers, mix } = createBench({ ...bench.pack, ...fields }, []).own;
    expect(numbers).toEqual(tuning.numbers);
    expect(mix).toEqual(tuning.mix);
    expect(reading.unit).toBe(bench.pack.reading!.unit);
    expect(reading.weights).toEqual(bench.pack.reading!.weights);
  });
});

describe("saved settings", () => {
  it("leave out what does not fit the pack, and say so", () => {
    const { bench } = stories.madeUp!;
    const { tuning, problems } = withChanges(bench, {
      kinds: {
        swapped: { start: 2, factors: { nothing: {}, written: { each: "x" } } },
        gone: { start: 1, factors: {} },
        doubled: "broken",
      },
      rules: { gone: null },
      mix: [1, 2],
      numbers: { density: { lettersPerTypo: "many", fewestLetters: 3 }, segments: { crowd: 2 } },
    });
    expect(tuning.kinds.swapped).toEqual({ start: 2, factors: { written: { each: 0.3 } } });
    expect(tuning.kinds.doubled).toEqual(bench.own.kinds.doubled);
    expect(tuning.numbers.density).toEqual({ ...bench.own.numbers.density, fewestLetters: 3 });
    expect(problems).toHaveLength(7);
    expect(withChanges(bench, null)).toEqual({ tuning: bench.own, problems: [] });
    expect(withChanges(bench, [1]).tuning).toEqual(bench.own);
  });
});

describe("a pack the lab has never heard of", () => {
  it("is on the bench whole: its factors, its measures, its functions and its numbers", () => {
    const { bench } = stories.madeUp!;
    const origins = ["written", "wordSizeWord", "wordSizeChange"].map(
      (id) => bench.factors.get(id)?.origin,
    );
    const made = [...bench.factors.values()].find((f) => f.origin === "function")!;
    expect(origins).toEqual(["pack", "measure", "measure"]);
    expect(made.group).toBe("kind:dropped");
    expect(bench.own.kinds.swapped).toEqual({ start: 2, factors: { written: { each: 0.3 } } });
    expect(bench.own.rules).toEqual({ "other-spelling": { start: 3.5, factors: {} } });
    expect(bench.own.numbers.density!.fewestLetters).toBe(5);
    // Every field of numbers the core describes is there, given or not.
    expect(Object.keys(bench.own.numbers)).toEqual(Object.keys(packSettings));
  });

  it("has no numbers for a field it must give and does not", () => {
    const { reading: _, ...silent } = madeUp;
    const { own, tuned } = createBench(silent, []);
    expect(own.numbers.reading).toBeNull();
    expect(tuned(own).reading).toBeUndefined();
  });

  it("keeps a function in its ratings, as a part with no settings", () => {
    const { bench } = stories.madeUp!;
    const tuning = structuredClone(bench.own);
    tuning.kinds.dropped!.start = 3;
    expect(codeOf(bench, tuning)).toContain("Keep the pack's own function");
    const [line] = readLines(stories.madeUp!, cuesOf(stories.madeUp!, ["a fox saw two owls"]));
    const dropped = line!.edits.find((e) => e.kind === "dropped")!;
    expect(explain(bench, tuning, dropped).own.factors.map((f) => f.amount)).toEqual([0.25]);
    expect(explain(bench, tuning, dropped).difficulty).toBe(3.3);
  });
});

describe.each(LANGUAGES)("%s settings for a whole game", (language) => {
  /** Games planned by the core itself, to compare the lab's with. */
  const planned = async (story: Story, tuning: Tuning | null) => {
    const pack = tuning ? story.bench.tuned(tuning) : story.bench.pack;
    const track = { id: "x", cues: story.cues, names: story.source.names ?? [] };
    const planter = await createPlanter([track], pack, { seed: 7, standard: story.standard });
    const run = planter.run(sectionsOf(DIFFICULTIES[1].stages, DIFFICULTIES[1].pace));
    return JSON.stringify([planter.segments(), run]);
  };

  it("change nothing until they are changed", { timeout: 60_000 }, async () => {
    const story = stories[language]!;
    expect(await planned(story, story.bench.own)).toBe(await planned(story, null));
  });

  it("change the games", { timeout: 60_000 }, async () => {
    const story = stories[language]!;
    const crowded = structuredClone(story.bench.own);
    crowded.numbers.segments!.crowd = [6, 7];
    const typos = async (tuning: Tuning) => {
      const games = await planGames(story, tuning, { games: 3, seed: 1, rush: null });
      return games.flatMap((g) => g.parts).reduce((sum, p) => sum + p.typos, 0);
    };
    expect(await typos(crowded)).toBeGreaterThan((await typos(story.bench.own)) * 1.2);
    const [game] = await planGames(story, story.bench.own, {
      games: 1,
      seed: 1,
      rush: DIFFICULTIES[1],
    });
    expect(game!.parts).toHaveLength(5);

    const oneKind = structuredClone(story.bench.own);
    const kind = story.bench.pack.kinds[0]!.id;
    oneKind.mix = Array.from({ length: 5 }, () => ({ [kind]: 100 }));
    const lines = readLines(story, someLines(story));
    const { kinds } = count(story.bench, oneKind, lines, { at: "even", as: "rush" });
    expect(kinds.find((k) => k.id === kind)!.all.chance).toBeCloseTo(1, 6);
  });
});

describe("a whole story", () => {
  it("is read a little at a time, and can be stopped", { timeout: 60_000 }, async () => {
    const story = { ...stories.english!, cues: stories.english!.cues.slice(0, 23) };
    const heard: number[] = [];
    const lines = await readStory(story, (done) => (heard.push(done), true));
    expect(lines).toHaveLength(23);
    expect(heard.at(-1)).toBe(1);
    expect(await readStory(story, () => false)).toBeNull();

    const { typos } = count(story.bench, story.bench.own, lines!, { at: "even", as: "rush" });
    const bars = spreadOf(typos);
    expect(bars[0]).toMatchObject({ from: 1, to: 1 });
    expect(bars.at(-1)).toMatchObject({ from: 4.9, to: 5 });
    // No bar holds typos of two levels.
    for (const { from, to } of bars) expect(levelOf(from)).toBe(levelOf(to));
    expect(bars.reduce((sum, b) => sum + b.possible, 0)).toBe(typos.length);
    for (const { edit } of typos.slice(0, 500)) {
      const { from, to } = bars[barOf(edit.difficulty)]!;
      expect(edit.difficulty).toBeGreaterThanOrEqual(from);
      expect(edit.difficulty).toBeLessThanOrEqual(to);
    }
  });
});

describe.each(LANGUAGES)("the %s spot test", (language) => {
  it("takes typos of every level, each in its own line", { timeout: 60_000 }, () => {
    const story = stories[language]!;
    const lines = readLines(story, story.cues.slice(0, 80));
    const found = count(story.bench, story.bench.own, lines, { at: "even", as: "rush" });
    const spots = pickSpots(lines, found, createRandom(3));
    expect(new Set(spots.map((s) => s.original)).size).toBe(spots.length);
    expect(spots.length).toBeGreaterThan(0);
    for (const level of [1, 2, 3, 4, 5]) {
      const mine = spots.filter((s) => levelOf(s.edit.difficulty) === level);
      expect(mine.length).toBeLessThanOrEqual(4);
      if (found.typos.some((t) => t.chance > 0 && levelOf(t.edit.difficulty) === level))
        expect(mine.length).toBeGreaterThan(0);
    }
    for (const spot of spots) {
      const at = Math.min(spot.edit.start, chars(spot.shown).length - 1);
      expect(finds(spot, at, story.setup.words), spot.shown).toBe(true);
    }
    const answers = spots.map((spot, i) => ({
      spot,
      seconds: i % 5 ? i : null,
      wrong: 0,
      opinion: null,
    }));
    const groups = groupsOf(answers, (a) => a.spot.edit.kind);
    expect(groups.reduce((sum, g) => sum + g.tries, 0)).toBe(spots.length);
    const table = tableOf(answers).split("\n");
    expect(table).toHaveLength(spots.length + 1);
    expect(table.every((row) => row.split("\t").length === 8)).toBe(true);
  });
});

/** The sandbox's rows for a typo, by the settings the pack has. */
function rows(story: Story, right: string, typo: string) {
  const found = look(story, right, typo, 3)!;
  return { found, rows: rowsOf(story, story.bench.own, found) };
}

describe("the sandbox", () => {
  it("explains typos of a made-up pack, step by step", () => {
    const story = stories.madeUp!;
    const [first, ...rest] = rows(story, "the gray fox", "the gary fox").rows;
    expect(first).toMatchObject({ kind: "swapped", rule: null });
    expect(first!.makers.map((m) => m.rule)).toEqual(["swap"]);
    // It starts at 2, and gains 0.3 for each of the two letters written.
    expect(first!.worked.own.factors).toMatchObject([{ id: "written", value: 2, amount: 0.6 }]);
    expect(first!.worked.difficulty).toBe(2.6);
    // Every other kind has a row too, and so does the rule with a rating of its own.
    expect(rest.every((r) => !r.makers.length)).toBe(true);
    expect(rest.map((r) => r.rule ?? r.kind).sort()).toEqual([
      "doubled",
      "dropped",
      "other-spelling",
    ]);
    const own = rows(story, "the gray fox", "the grey fox").rows[0]!;
    expect(own).toMatchObject({ rule: "other-spelling", worked: { difficulty: 3.5 } });
  });

  it("says when the house style accepts a change", async () => {
    const { found } = rows(await madeUpStory(eitherSpelling), "the gray fox", "the grey fox");
    expect(found.isTypo).toBe(false);
    expect(found.planted).toBeNull();
    expect(found.notes.join()).toContain("house style counts both lines as right");
  });

  it("says when a change touches a name in the story", async () => {
    const story = await madeUpStory(null, madeUp, ["fox"]);
    const { found } = rows(story, "the gray fox", "the gray fxo");
    expect(found).toMatchObject({ isTypo: false, planted: null });
    expect(found.notes.join()).toContain("touches one of the story's names");
    // The rest of the line is still fair.
    expect(rows(story, "the gray fox", "the gary fox").found.planted).toBe("swap");
  });

  it("shows each measure for the word and the changed text", () => {
    const story = stories.madeUp!;
    const size = (typo: string) =>
      rows(story, "two owls", typo).found.measures.find((m) => m.id === "word-size")!;
    expect(size("two howls").word).toMatchObject({
      was: "owls",
      now: "howls",
      distance: 0.25,
      forms: ["4", "5"],
      stoodIn: false,
    });
    expect(size("two owlz").word!.stoodIn).toBe(true);
  });

  it("rates a rule on its own once it has a rating of its own", () => {
    const story = stories.madeUp!;
    const found = look(story, "the gray fox", "the gary fox", 3)!;
    const tuning = structuredClone(story.bench.own);
    tuning.rules.swap = { start: 4.5, factors: {} };
    const own = rowsOf(story, tuning, found)[0]!;
    expect(own).toMatchObject({ rule: "swap", worked: { difficulty: 4.5 } });
  });

  it("counts the reading by the settings being tried", () => {
    const story = stories.madeUp!;
    const found = look(story, "the gray fox saw two owls", "the gary fox saw two owls", 2)!;
    const load = (change: (tuning: Tuning) => void) => {
      const tuning = structuredClone(story.bench.own);
      change(tuning);
      return loadOf(story, tuning, found)!;
    };
    // Six words in two seconds: a third of the way from 2 a second to 5.
    expect(load(() => undefined).speed).toBe(1.2);
    expect(load((t) => (t.numbers.reading!.most = 3)).speed).toBe(1);
    // The story's own part hears of what counts as varied text.
    const varied = load((t) => (t.numbers.material!.variety = [0, 0.01])).level;
    const same = load((t) => (t.numbers.material!.variety = [0.99, 1])).level;
    expect(varied).toBeGreaterThan(same);
  });

  it("has nothing to say about lines that are the same, or empty", () => {
    expect(look(stories.madeUp!, "Same", " Same ", 3)).toBeNull();
    expect(look(stories.madeUp!, "", "x", 3)).toBeNull();
  });

  it("reads a line in the dictionary's script, unless the style plays it in that script", async () => {
    const anyStyle = await cantoneseStory(null);
    const [right, typo] = ["我们一齐去学校", "我们一起去学校"];
    expect(rows(anyStyle, right, typo).found.was).toContain("學校");
    expect(rows(anyStyle, right, typo).found.now).toContain("学校");
    // Under a style that is only in Traditional, the line plays in Traditional.
    expect(rows(stories.cantonese!, right, typo).found.now).toContain("學");
  });
});

describe.each(LANGUAGES)("the sandbox on %s typos", (language) => {
  it("has the rule and the rating the engine gives each", { timeout: 60_000 }, () => {
    const story = stories[language]!;
    const ctx = { ...story.ctx, pack: story.bench.pack };
    const rng = createRandom(5);
    let looked = 0;
    for (const cue of someLines(story).slice(0, 12)) {
      const edits = candidates(cue, ctx, createRandom(1));
      const real = edits[Math.floor(rng() * edits.length)];
      // A person types a line trimmed, so a typo at its edge that adds a space is another line.
      const typo = real && applyEdit(cue.text, real);
      if (!typo || typo !== typo.trim()) continue;
      const { found, rows: all } = rows(story, cue.text, typo);
      const first = edits.find((e) => applyEdit(cue.text, e) === typo)!;
      expect(found.planted, typo).toBe(first.rule);
      const row = all.find((r) => r.makers.some((m) => m.rule === first.rule))!;
      // Each row rates by one kind. A note says what the game does when several make the typo.
      if (first.alsoMadeBy)
        expect(found.notes.join(" "), typo).toMatch(/kinds make this typo, so the game takes/);
      else expect(row.worked.difficulty, typo).toBe(first.difficulty);
      expect(new Set(all.map((r) => r.kind)).size).toBe(story.bench.pack.kinds.length);
      looked++;
    }
    expect(looked).toBeGreaterThan(5);
  });
});

describe("statistics", () => {
  const counted = (texts: string[]) => {
    const story = stories.madeUp!;
    const lines = readLines(story, cuesOf(story, texts));
    return count(story.bench, story.bench.own, lines, { at: "even", as: "rush" });
  };

  it("count a made-up pack's typos by kind, and give each kind its share", () => {
    const { kinds, total } = counted(["the gray fox"]);
    // Two small-word typos, and gray in another spelling beside the letters swapped.
    const by = Object.fromEntries(kinds.map((k) => [k.id, k.all]));
    expect(by.dropped!.possible).toBe(1);
    expect(by.doubled!.possible).toBe(1);
    expect(total.all.possible).toBe(by.swapped!.possible + 2);
    expect(by.swapped!.chance).toBeCloseTo(0.5, 6);
    expect(by.dropped!.chance).toBeCloseTo(0.3, 6);
    expect(by.doubled!.chance).toBeCloseTo(0.2, 6);
  });

  it("leave out lines too short to get a typo in play", () => {
    const { typos, bare } = counted(["a fox", "the gray fox saw two owls"]);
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
      expect(mean(5)).toBeGreaterThan(mean(1));
    }
  });
});
