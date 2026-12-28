import { describe, expect, it } from "vitest";
import {
  applyEdit,
  buildSession,
  createRandom,
  DIFFICULTIES,
  type Difficulty,
  type Session,
  pick,
  pickChances,
  pickClip,
  summarize,
  weightedPick,
  type Cue,
  type Edit,
} from "../src/index";
import { generic } from "./fixtures/generic";

const lines = (n: number, step = 3, length = 2.5): Cue[] =>
  Array.from({ length: n }, (_, i) => ({
    start: i * step,
    end: i * step + length,
    text: "line number " + i,
  }));

describe("random numbers", () => {
  it("repeat for the same seed and differ for another", () => {
    const a = createRandom(42);
    const b = createRandom(42);
    const c = createRandom(43);
    const first = [a(), a(), a()];
    expect([b(), b(), b()]).toEqual(first);
    expect([c(), c(), c()]).not.toEqual(first);
    for (const x of first) expect(x >= 0 && x < 1).toBe(true);
  });

  it("weighted picks follow the weights", () => {
    const rng = createRandom(5);
    let heavy = 0;
    for (let i = 0; i < 1000; i++)
      if (weightedPick(["a", "b"], (x) => (x === "a" ? 9 : 1), rng) === "a") heavy++;
    expect(heavy).toBeGreaterThan(850);
    expect(weightedPick(["a"], () => 0, rng)).toBeNull();
  });
});

describe("picking typos", () => {
  it("respects the chosen kinds and leans toward the target difficulty", () => {
    const edit = (kind: string, difficulty: number) => ({ kind, difficulty, weight: 1 }) as Edit;
    const cands = [edit("a", 1), edit("a", 5), edit("b", 5)];
    const rng = createRandom(3);
    for (let i = 0; i < 20; i++) expect(pick(cands, { kinds: ["b"], rng })!.kind).toBe("b");
    let hard = 0;
    for (let i = 0; i < 200; i++)
      if (pick(cands, { kinds: ["a"], target: 5, rng })!.difficulty === 5) hard++;
    expect(hard).toBeGreaterThan(190);
  });

  it("chooses kinds by the share a mix gives them, whatever their difficulty", () => {
    const edit = (kind: string, difficulty: number) => ({ kind, difficulty, weight: 1 }) as Edit;
    const cands = [edit("a", 1), edit("b", 5), edit("c", 5)];
    const rng = createRandom(9);
    const counts: Record<string, number> = { a: 0, b: 0, c: 0 };
    // The target favors "a", but the mix wants three "b" for each "a" and no "c".
    for (let i = 0; i < 2000; i++)
      counts[pick(cands, { mix: { a: 25, b: 75 }, target: 1, rng })!.kind]!++;
    expect(counts.c).toBe(0);
    expect(counts.b! / counts.a!).toBeGreaterThan(2.5);
    expect(counts.b! / counts.a!).toBeLessThan(3.6);
    // A mix that names none of the kinds on offer plants nothing.
    expect(pick(cands, { mix: { z: 100 }, rng })).toBeNull();
  });
});

describe("the chance of each typo", () => {
  const edit = (kind: string, difficulty: number, weight = 1) =>
    ({ kind, difficulty, weight }) as Edit;
  const cands = [edit("a", 1), edit("a", 2.5, 0.3), edit("b", 2), edit("b", 4, 2), edit("c", 3)];

  it.each([
    ["with no aim", {}],
    ["near a target", { target: 2 }],
    ["by a mix", { target: 3, mix: { a: 20, b: 80 } }],
    ["by a mix, close to a target", { target: 3, mix: { a: 20, b: 60, c: 20 }, aim: 0.4 }],
    ["of some kinds only", { kinds: ["a", "c"] }],
  ])("matches what is picked, %s", (_name, options) => {
    const chances = pickChances(cands, options);
    expect([...chances.values()].reduce((sum, x) => sum + x, 0)).toBeCloseTo(1);
    const rng = createRandom(11);
    const draws = 20_000;
    const drawn = new Map<Edit, number>();
    for (let i = 0; i < draws; i++) {
      const found = pick(cands, { ...options, rng })!;
      drawn.set(found, (drawn.get(found) ?? 0) + 1);
    }
    for (const c of cands)
      expect(Math.abs((drawn.get(c) ?? 0) / draws - chances.get(c)!)).toBeLessThan(0.015);
  });

  it("is 0 for all when nothing can be picked", () => {
    expect([...pickChances(cands, { mix: { z: 100 } }).values()]).toEqual([0, 0, 0, 0, 0]);
    expect(pickChances([]).size).toBe(0);
  });
});

/** A difficulty that aims every clip at one rating. */
const aimed = (rating: number, pace: Difficulty["pace"] = 0): Difficulty => ({
  id: "test",
  pace,
  stages: [{ rating, crowd: 1, extra: 0 }],
});

describe("sessions", () => {
  const tracks = [{ id: "ep01", cues: lines(60) }];
  const options = {
    difficulty: DIFFICULTIES[1],
    clips: 4,
    minSeconds: 20,
    maxSeconds: 20,
    typoRate: 0.5,
    seed: 9,
  } as const;

  it("stay inside the track, repeat with a seed, and follow the typo rate", async () => {
    const s = await buildSession(tracks, generic, options);
    expect(s.clips).toHaveLength(4);
    expect(s.difficulty).toBe("normal");
    expect(s.pack).toBe("generic");
    for (const clip of s.clips) {
      expect(clip.track).toBe("ep01");
      expect(clip.start).toBeGreaterThanOrEqual(0);
      expect(clip.end).toBeLessThanOrEqual(lines(60)[59]!.end);
      expect(clip.end - clip.start).toBeGreaterThanOrEqual(20);
      for (const line of clip.lines)
        expect(line.shown).toBe(line.edit ? applyEdit(line.original, line.edit) : line.original);
    }
    expect(await buildSession(tracks, generic, options)).toEqual(s);
    const none = await buildSession(tracks, generic, { ...options, typoRate: 0, minTypos: 0 });
    expect(none.clips.every((c) => c.lines.every((l) => l.edit === null))).toBe(true);
    // Every clip holds at least its minimum, whatever the rate drew.
    const few = await buildSession(tracks, generic, { ...options, typoRate: 0, minTypos: 2 });
    for (const clip of few.clips) expect(clip.lines.filter((l) => l.edit)).toHaveLength(2);
    // With no reading speeds in the pack, nothing says how long to pause.
    expect(s.clips.every((c) => c.lines.every((l) => l.pause === 0))).toBe(true);
    const every = await buildSession(tracks, generic, { ...options, typoRate: 1 });
    expect(every.clips.every((c) => c.lines.every((l) => l.edit !== null))).toBe(true);
  });

  it("are paced to the player's reading speed; ratings count the lines at normal speed", async () => {
    // "line number 7" is 11 letters in 2.5 seconds: 4.4 a second, a load of 2.1.
    const paced = { ...generic, reading: { easy: 2, hard: 6, maxPause: 4 } };
    const at = (pace: Difficulty["pace"]) =>
      buildSession(tracks, paced, { ...options, difficulty: aimed(2, pace) });
    const pauses = (s: Session) => s.clips.flatMap((c) => c.lines.map((l) => l.pause));
    // Far slower: every line gets a long pause.
    for (const pause of pauses(await at(-0.5))) {
      expect(pause).toBeGreaterThanOrEqual(3);
      expect(pause).toBeLessThanOrEqual(4);
    }
    expect(pauses(await at("wait")).every((pause) => pause === Infinity)).toBe(true);
    expect(pauses(await at("realtime")).every((pause) => pause === 0)).toBe(true);
    // A player who reads 5 letters a second hears the lines as they are.
    const hard = await buildSession(tracks, paced, {
      ...options,
      difficulty: aimed(2, 0.75),
      typoRate: 1,
    });
    for (const clip of hard.clips) {
      expect(clip.lines.every((l) => l.pause === 0)).toBe(true);
      for (const { edit } of clip.lines) {
        const load = edit!.difficultyParts.find((p) => p.why === "reading load")!.amount;
        expect(load).toBeGreaterThanOrEqual(2);
        expect(load).toBeLessThanOrEqual(2.6);
        expect(edit!.difficulty).toBeGreaterThanOrEqual(1 + load);
      }
    }
    // The same typo rates the same in a clip that pauses.
    const slow = await buildSession(tracks, paced, {
      ...options,
      difficulty: aimed(2),
      typoRate: 1,
    });
    const edits = (s: typeof hard) => s.clips.map((c) => c.lines.map((l) => l.edit));
    expect(edits(slow)).toEqual(edits(hard));
  });

  it("climb through the difficulty's stages, clip by clip", async () => {
    const stages = [1, 5].map((rating) => ({ rating, crowd: 1, extra: 0 }));
    const s = await buildSession(tracks, generic, {
      ...options,
      difficulty: { id: "test", pace: 0, stages },
      typoRate: 1,
      clips: 2,
    });
    const mean = (i: number) => {
      const list = s.clips[i]!.lines.map((l) => l.edit!.difficulty);
      return list.reduce((a, b) => a + b, 0) / list.length;
    };
    expect(mean(1)).toBeGreaterThan(mean(0));
  });

  it("follow the mix of kinds for the rating aimed at, set on the pack and not on its kinds", async () => {
    const mixed = {
      ...generic,
      levelMix: [
        { swap: 100, omit: 0, double: 0, transpose: 0 },
        { swap: 0, omit: 100 },
        { swap: 50, omit: 50 },
        { swap: 50, omit: 50 },
        { swap: 50, omit: 50 },
      ] as const,
    };
    const kindsAt = async (rating: number) => {
      const s = await buildSession(tracks, mixed, {
        ...options,
        difficulty: aimed(rating),
        typoRate: 1,
        clips: 6,
      });
      return new Set(s.clips.flatMap((c) => c.lines.map((l) => l.edit!.kind)));
    };
    expect(await kindsAt(1)).toEqual(new Set(["swap"]));
    expect(await kindsAt(2)).toEqual(new Set(["omit"]));
    // The player's own choice of kinds still narrows it.
    const only = await buildSession(tracks, mixed, {
      ...options,
      difficulty: aimed(3),
      kinds: ["omit"],
    });
    expect(
      new Set(only.clips.flatMap((c) => c.lines.flatMap((l) => (l.edit ? [l.edit.kind] : [])))),
    ).toEqual(new Set(["omit"]));
  });

  it("only use the kinds asked for", async () => {
    const s = await buildSession(tracks, generic, { ...options, typoRate: 1, kinds: ["omit"] });
    expect(new Set(s.clips.flatMap((c) => c.lines.map((l) => l.edit!.kind)))).toEqual(
      new Set(["omit"]),
    );
  });

  it("have clip lengths that vary within the chosen range", async () => {
    const s = await buildSession([{ id: "ep", cues: lines(400) }], generic, {
      difficulty: DIFFICULTIES[0],
      clips: 12,
      minSeconds: 15,
      maxSeconds: 90,
      typoRate: 0,
      minTypos: 0,
      seed: 2,
    });
    const lengths = s.clips.map((c) => c.end - c.start);
    for (const len of lengths) expect(len >= 15 && len <= 93).toBe(true);
    expect(Math.max(...lengths) - Math.min(...lengths)).toBeGreaterThan(20);
  });

  it("are empty when there are no lines", async () => {
    expect((await buildSession([{ id: "x", cues: [] }], generic, options)).clips).toEqual([]);
  });

  it("near the end of a track, a clip grows backwards to full length", () => {
    const cues = lines(10, 3, 2);
    const clip = pickClip(cues, 10, () => 0.99);
    expect(clip.to).toBe(9);
    expect(cues[clip.to]!.end - cues[clip.from]!.start).toBeGreaterThanOrEqual(10);
  });
});

describe("stats", () => {
  it("count catches and misses, and time per character; there are no points", () => {
    const summary = summarize(
      [
        {
          type: "catch",
          line: 1,
          kind: "sound",
          rule: "r",
          difficulty: 4,
          reaction: 1,
          window: 2,
          rare: true,
        },
        { type: "fix", line: 1, correct: true },
        {
          type: "catch",
          line: 2,
          kind: "omit",
          rule: "r",
          difficulty: 2,
          reaction: 0.5,
          window: 2,
          rare: false,
        },
        { type: "miss", line: 3, kind: "omit", rule: "r", difficulty: 2 },
        { type: "false-alarm", line: 4 },
        { type: "idle-stop", line: null },
      ],
      { seconds: 60, characters: 150 },
    );
    expect("score" in summary).toBe(false);
    expect(summary).toMatchObject({
      caught: 2,
      missed: 1,
      rareFinds: 1,
      perCharacter: 0.4,
      falseAlarms: 1,
      idleStops: 1,
      correctFixes: 1,
      fixAccuracy: 1,
      averageReaction: 0.75,
      byKind: { sound: { caught: 1, missed: 0 }, omit: { caught: 1, missed: 1 } },
    });
    // Caught ÷ typos that played; false alarms don't count.
    expect(summary.percent).toBe(2 / 3);
    // With no typos and no lines, there is nothing to divide by.
    const empty = summarize([]);
    expect(empty.percent).toBeNull();
    expect(empty.perCharacter).toBeNull();
  });
});
