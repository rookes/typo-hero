// Scenes: which stretches of a story a run plays, and what it skips between them.
import { describe, expect, it } from "vitest";
import {
  buildSession,
  climb,
  createPlanter,
  createRush,
  DIFFICULTIES,
  SCENE,
  sceneAt,
  sceneRuns,
  sceneSpans,
  sectionsOf,
  skipsBetween,
  type Cue,
  type PlannedLine,
} from "../src/index";
import { generic } from "./fixtures/generic";

/** Lines of two seconds, half a second apart, with a silence before those in `after`. */
function story(
  count: number,
  after: Record<number, number> = {},
  text = (i: number) => `line ${i}`,
) {
  let t = 0;
  return Array.from({ length: count }, (_, i): Cue => {
    t += after[i] ?? 0.5;
    const cue = { start: t, end: t + 2, text: text(i) };
    t += 2;
    return cue;
  });
}
const dull = (cue: Cue) => cue.text === "Oh!";

describe("the scenes of a story", () => {
  it("carry straight on where nothing is in the way", () => {
    const runs = sceneRuns(story(12), { scenes: 2, lines: 4 });
    expect(runs).toEqual([0, 1, 2, 3, 4].map((i) => [i, i + 4]));
  });

  it("never hold a long silence, and skip ahead over one", () => {
    const runs = sceneRuns(story(12, { 6: 20 }), { scenes: 2, lines: 4 });
    // From line 0, line 4's scene would hold the silence before line 6.
    expect(runs).toEqual([
      [0, 6],
      [1, 6],
      [2, 6],
    ]);
  });

  it("never hold a dull line, and skip ahead over them", () => {
    const cues = story(16, {}, (i) => (i === 4 || i === 6 ? "Oh!" : `line ${i}`));
    const runs = sceneRuns(cues, { scenes: 2, lines: 4, dull });
    expect(runs).toEqual([
      [0, 7],
      [7, 11],
      [8, 12],
    ]);
  });

  it("are none when the story has too few", () => {
    expect(sceneRuns(story(7), { scenes: 2, lines: 4 })).toEqual([]);
    expect(sceneRuns([], { scenes: 1, lines: 4 })).toEqual([]);
    expect(sceneRuns(story(12), { scenes: 1, lines: 4, dull: () => true })).toEqual([]);
  });
});

describe("skips between scenes", () => {
  const line = (start: number, section: number) => ({ start, end: start + 2, section });

  it("cover long silences between sections, with a moment either side", () => {
    expect(skipsBetween([line(0, 0), line(30, 1), line(33, 1)])).toEqual([
      { at: 2 + SCENE.tail, to: 30 - SCENE.lead },
    ]);
  });

  it("leave short silences, and those inside a section, alone", () => {
    expect(skipsBetween([line(0, 0), line(4, 1), line(30, 1)])).toEqual([]);
    expect(skipsBetween([])).toEqual([]);
  });

  it("take none of the player's time to react", () => {
    const planned = (index: number, start: number, section: number): PlannedLine => ({
      ...line(start, section),
      ...{ track: "t", index, original: "the cat sat", hot: false, pause: 0, typos: [] },
    });
    const [first, second] = [planned(0, 0, 0), planned(1, 30, 1)];
    first.typos = [
      {
        ...{ start: 4, end: 7, replacement: "cot", kind: "k", rule: "r", note: "", weight: 1 },
        ...{ features: {}, difficulty: 2, difficultyParts: [], factorValues: {} },
      },
    ];
    const rush = createRush([first, second]);
    rush.tick(0);
    rush.tick(30.2);
    expect(rush.tap(0, 5)).toBe("hit");
    // Two seconds of the line and the tail, then the lead and 0.2 of the next line.
    expect(rush.finish().typos[0]!.reaction).toBeCloseTo(2 + SCENE.tail + SCENE.lead + 0.2);
  });
});

describe("a run made of scenes", () => {
  const text = (i: number) => `this is subtitle line number ${i} with plenty of letters`;
  const sections = sectionsOf(climb(1.5, 4, 0), 0);
  const run = async (tracks: { id: string; cues: Cue[] }[], seed: number) =>
    (await createPlanter(tracks, generic, { seed })).run(sections, { linesPerSection: 5 });

  it("gives each section a scene of its own, in story order, the same for a seed", async () => {
    const cues = story(80, { 13: 20, 31: 9, 52: 40 }, text);
    for (const seed of [1, 2, 3, 4, 5]) {
      const lines = await run([{ id: "t", cues }], seed);
      expect(lines).toHaveLength(25);
      for (const [i, line] of lines.entries()) {
        expect(line.original).toBe(cues[line.index]!.text);
        const before = lines[i - 1];
        if (!before) continue;
        expect(line.index).toBeGreaterThan(before.index);
        if (line.section !== before.section) continue;
        expect(line.index).toBe(before.index + 1);
        expect(line.start - before.end).toBeLessThanOrEqual(SCENE.gap);
      }
      expect(await run([{ id: "t", cues }], seed)).toEqual(lines);
    }
  });

  it("prefers a story with enough scenes, and else plays one stretch", async () => {
    // A silence before every third line leaves no room for a scene of five.
    const broken = story(80, Object.fromEntries([...Array(27)].map((_, i) => [i * 3, 9])), text);
    for (const seed of [1, 2, 3, 4]) {
      const both = await run(
        [
          { id: "broken", cues: broken },
          { id: "whole", cues: story(40, {}, text) },
        ],
        seed,
      );
      expect(new Set(both.map((l) => l.track))).toEqual(new Set(["whole"]));
    }
    const alone = await run([{ id: "broken", cues: broken }], 1);
    expect(alone.map((l) => l.index)).toEqual(alone.map((_, i) => alone[0]!.index + i));
    expect(alone).toHaveLength(25);
  });
});

describe("a track that lists its scenes", () => {
  const text = (i: number) => `this is subtitle line number ${i} with plenty of letters`;
  /** Scenes of `size` lines each, one straight after another. */
  const cut = (count: number, size: number, after: Record<number, number> = {}) => {
    const cues = story(count * size, after, text);
    const scenes = Array.from({ length: count }, (_, i) => ({ start: cues[i * size]!.start }));
    return { id: "cut", cues, scenes };
  };
  const sceneOf = (index: number, size: number) => Math.floor(index / size);

  it("says which scene a moment is in", () => {
    const scenes = [
      { start: 2, title: "one" },
      { start: 10, title: "two" },
    ];
    expect([0, 2, 9.9, 10, 99].map((t) => sceneAt(scenes, t)?.title)).toEqual([
      ...[undefined, "one", "one", "two", "two"],
    ]);
    expect(sceneAt([...scenes].reverse(), 5)?.title).toBe("one");
    expect(sceneAt(undefined, 5)).toBeNull();
  });

  it("says which lines share a scene, with any before the first in one of their own", () => {
    const cues = story(6);
    const scenes = [{ start: cues[1]!.start }, { start: cues[4]!.start }];
    const spans = sceneSpans(cues, scenes).map(({ first, last }) => [first, last]);
    expect(spans).toEqual([[0, 0], ...Array(3).fill([1, 3]), ...Array(2).fill([4, 5])]);
    expect(sceneSpans(cues)).toEqual(Array(6).fill({ first: 0, last: 5 }));
    expect(sceneSpans([])).toEqual([]);
  });

  it("gives a run's sections one scene each, and never one from two", async () => {
    const sections = sectionsOf(climb(1.5, 4, 0), "realtime");
    const run = async (track: ReturnType<typeof cut>, seed: number) =>
      (await createPlanter([track], generic, { seed })).run(sections, { linesPerSection: 5 });
    for (const seed of [1, 2, 3, 4, 5]) {
      const whole = await run(cut(5, 5), seed);
      expect(whole.map((l) => l.index)).toEqual([...Array(25).keys()]);
      for (const track of [cut(9, 7), cut(5, 7, { 2: 9, 9: 9, 16: 9, 23: 9, 30: 9 })]) {
        const lines = await run(track, seed);
        expect(lines).toHaveLength(25);
        for (const { section, index } of lines) {
          const first = lines.find((l) => l.section === section)!;
          expect(sceneOf(index, 7)).toBe(sceneOf(first.index, 7));
        }
      }
    }
  });

  it("keeps a clip and a page inside one scene", async () => {
    const track = cut(6, 8);
    for (const seed of [1, 2, 3, 4, 5]) {
      const session = await buildSession([track], generic, { difficulty: DIFFICULTIES[1], seed });
      const planter = await createPlanter([track], generic, { seed });
      const pages = [1, 2, 3].map(() => planter.page({ rating: 2 }));
      for (const lines of [...session.clips.map((c) => c.lines), ...pages]) {
        expect(lines.length).toBeGreaterThan(0);
        expect(new Set(lines.map((l) => sceneOf(l.index, 8))).size).toBe(1);
      }
      for (const page of pages) expect(page).toHaveLength(7);
    }
  });

  it("still fills a page when every scene is too short for one", async () => {
    const planter = await createPlanter([cut(10, 3)], generic, { seed: 1 });
    expect(planter.page({ rating: 2 })).toHaveLength(7);
  });
});
