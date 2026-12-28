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
  sceneBreaks,
  sceneRuns,
  sceneSpans,
  sectionsOf,
  shareOut,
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
const isDull = (cue: Cue) => cue.text === "Oh!";

describe("the scenes of a story", () => {
  it("carry straight on where nothing is in the way", () => {
    const runs = sceneRuns(story(12), { lengths: [4, 4] });
    expect(runs).toEqual([0, 1, 2, 3, 4].map((i) => [i, i + 4]));
  });

  it("never hold a long silence, and skip ahead over one", () => {
    const runs = sceneRuns(story(12, { 6: 20 }), { lengths: [4, 4] });
    // From line 0, line 4's scene would hold the silence before line 6.
    expect(runs).toEqual([
      [0, 6],
      [1, 6],
      [2, 6],
    ]);
  });

  it("never hold a dull line, and skip ahead over them", () => {
    const cues = story(16, {}, (i) => (i === 4 || i === 6 ? "Oh!" : `line ${i}`));
    const runs = sceneRuns(cues, { lengths: [4, 4], isDull });
    expect(runs).toEqual([
      [0, 7],
      [7, 11],
      [8, 12],
    ]);
  });

  it("hold as much silence, and as many dull lines, as they are allowed", () => {
    const cues = story(8, { 2: 4, 5: 7 }, (i) => (i === 1 ? "Oh!" : `line ${i}`));
    const from = (gap: number, dull: number) =>
      sceneRuns(cues, { lengths: [4], isDull, gap, dull }).flat();
    expect(from(5, 0)).toEqual([]);
    expect(from(5, 1 / 4)).toEqual([0, 1]);
    expect(from(7, 0)).toEqual([2, 3, 4]);
    expect(from(Infinity, 1)).toEqual([0, 1, 2, 3, 4]);
  });

  it("may each have a length of their own", () => {
    const runs = sceneRuns(story(10, { 6: 20 }), { lengths: [5, 3] });
    expect(runs).toEqual([
      [0, 6],
      [1, 6],
    ]);
  });

  it("are none when the story has too few", () => {
    expect(sceneRuns(story(7), { lengths: [4, 4] })).toEqual([]);
    expect(sceneRuns([], { lengths: [4] })).toEqual([]);
    expect(sceneRuns(story(12), { lengths: [4], isDull: () => true })).toEqual([]);
  });
});

describe("sharing sections out between scenes", () => {
  it("is as even as can be, with the longer scenes first", () => {
    const eights = (n: number) => Array<number>(n).fill(8);
    expect(shareOut(eights(5), 2)).toEqual([24, 16]);
    expect(shareOut(eights(3), 2)).toEqual([16, 8]);
    expect(shareOut(eights(4), 3)).toEqual([16, 8, 8]);
    expect(shareOut(eights(5), 5)).toEqual(eights(5));
    expect(shareOut(eights(2), 5)).toEqual(eights(2));
    expect(shareOut(eights(5), 1)).toEqual([40]);
    // Groups of other sizes are never split.
    expect(shareOut([1, 1, 2, 1, 2, 3, 2, 2, 3, 3], 2)).toEqual([10, 10]);
    expect(shareOut([1, 1, 9], 2)).toEqual([2, 9]);
  });
});

describe("the break between two scenes", () => {
  const line = (start: number, scene: number) => ({ start, end: start + 2, scene });
  const typo = {
    ...{ start: 4, end: 7, replacement: "cot", kind: "k", rule: "r", note: "", weight: 1 },
    ...{ features: {}, difficulty: 2, difficultyParts: [], factorValues: {} },
  };
  const planned = (index: number, start: number, scene: number, typos = [typo]): PlannedLine => ({
    ...line(start, scene),
    ...{ track: "t", index, original: "the cat sat", section: scene, hot: false, pause: 1, typos },
  });

  it("comes a moment after one, and a moment before the next", () => {
    expect(sceneBreaks([line(0, 0), line(30, 1), line(33, 1)])).toEqual([
      { after: 0, at: 2 + SCENE.tail, to: 30 - SCENE.lead },
    ]);
    expect(sceneBreaks([line(0, 0), line(30, 0)])).toEqual([]);
    expect(sceneBreaks([])).toEqual([]);
  });

  it("never runs into the next scene where they are joined together", () => {
    const [found] = sceneBreaks([line(0, 0), line(2, 1)]);
    expect(found!.at).toBeLessThan(2);
    expect(found!.to).toBeGreaterThanOrEqual(found!.at);
  });

  it("waits for the player, in place of the last line's own pause", () => {
    const rush = createRush([planned(0, 0, 0), planned(1, 3, 0), planned(2, 30, 1)]);
    expect(rush.breaks).toEqual([
      { at: 2.2, from: 2.8, seconds: 1 },
      { at: 5 + SCENE.tail, seconds: Infinity, to: 30 - SCENE.lead },
      { at: 32.2, from: Infinity, seconds: 1 },
    ]);
  });

  it("leaves the last lines open to a tap, until the player goes on", () => {
    const rush = createRush([planned(0, 0, 0), planned(1, 3, 0), planned(2, 30, 1)]);
    const missed: number[] = [];
    rush.events.on("line-missed", ({ line: number }) => missed.push(number));
    rush.tick(1);
    rush.leaveScene(); // Not the end of a scene, so nothing leaves.
    expect(rush.showing().map((l) => l.number)).toEqual([0]);
    rush.tick(5.4);
    expect(rush.showing().map((l) => l.number)).toEqual([0, 1]);
    expect(rush.tap(0, 5)).toBe("hit");
    rush.leaveScene();
    expect(rush.showing()).toEqual([]);
    expect(missed).toEqual([1]);
    expect(rush.tap(1, 5)).toBe("ignored");
    rush.tick(30.1);
    expect(rush.showing().map((l) => l.number)).toEqual([2]);
    expect(rush.finish().typos.map((t) => t.outcome)).toEqual(["caught", "missed", "missed"]);
  });

  it("clears the last lines even if nobody said the scene was left", () => {
    const rush = createRush([planned(0, 0, 0), planned(1, 3, 0), planned(2, 30, 1)]);
    rush.tick(5);
    rush.tick(30.1);
    expect(rush.showing().map((l) => l.number)).toEqual([2]);
    expect(rush.lines.map((l) => l.state)).toEqual(["missed", "missed", "showing"]);
  });
});

describe("a run made of scenes", () => {
  const text = (i: number) => `this is subtitle line number ${i} with plenty of letters`;
  const sections = sectionsOf(climb(1.5, 4, 0), 0);
  const run = async (tracks: { id: string; cues: Cue[] }[], seed: number, scenes?: number) =>
    (await createPlanter(tracks, generic, { seed })).run(sections, { linesPerSection: 5, scenes });
  /** Where lines are not in a row, or a new scene starts. */
  const jumps = (lines: PlannedLine[]) =>
    lines.filter((l, i) => i > 0 && l.index !== lines[i - 1]!.index + 1).length;
  const scenesIn = (lines: PlannedLine[]) => lines.at(-1)!.scene + 1;

  it("has at most two, three sections and then two, the same for a seed", async () => {
    const cues = story(90, { 20: 20, 41: 9, 62: 40 }, text);
    let broken = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const lines = await run([{ id: "t", cues }], seed);
      expect(lines).toHaveLength(25);
      expect(jumps(lines)).toBeLessThanOrEqual(1);
      expect(scenesIn(lines)).toBeLessThanOrEqual(2);
      for (const [i, line] of lines.entries()) {
        expect(line.original).toBe(cues[line.index]!.text);
        const before = lines[i - 1];
        if (!before) continue;
        expect(line.index).toBeGreaterThan(before.index);
        const silence = line.start - before.end;
        if (line.scene === before.scene) expect(silence).toBeLessThanOrEqual(SCENE.gap);
        else {
          expect([before.section, line.section]).toEqual([2, 3]);
          broken++;
        }
      }
      expect(await run([{ id: "t", cues }], seed)).toEqual(lines);
    }
    expect(broken).toBeGreaterThan(0);
  });

  it("carries straight on, as one scene, where the story does", async () => {
    for (const seed of [1, 2, 3]) {
      const lines = await run([{ id: "t", cues: story(40, {}, text) }], seed);
      expect(jumps(lines)).toBe(0);
      expect(scenesIn(lines)).toBe(1);
    }
  });

  it("can be asked for more, or for only one", async () => {
    const cues = story(120, Object.fromEntries([...Array(20)].map((_, i) => [i * 6, 9])), text);
    expect(scenesIn(await run([{ id: "t", cues }], 1, 5))).toBe(5);
    expect(scenesIn(await run([{ id: "t", cues }], 1, 1))).toBe(1);
  });

  it("prefers a story with good scenes, and else settles for longer silences", async () => {
    // A silence before every third line leaves no room for a scene without one.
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
      const alone = await run([{ id: "broken", cues: broken }], seed);
      expect(alone).toHaveLength(25);
      expect(scenesIn(alone)).toBeLessThanOrEqual(2);
    }
  });

  it("gives a short story one stretch of lines, and a shorter run", async () => {
    const lines = await run([{ id: "t", cues: story(18, { 9: 30 }, text) }], 1);
    expect(lines.map((l) => l.index)).toEqual([...Array(18).keys()]);
    expect(scenesIn(lines)).toBe(1);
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

  it("plays two of its scenes, whole, when they are long enough", async () => {
    const sections = sectionsOf(climb(1.5, 4, 0), "realtime");
    for (const seed of [1, 2, 3]) {
      const planter = await createPlanter([cut(2, 24)], generic, { seed });
      const lines = planter.run(sections);
      expect(lines).toHaveLength(40);
      expect(lines.map((l) => l.scene)).toEqual(lines.map((l) => (l.section < 3 ? 0 : 1)));
      for (const { index, scene } of lines) expect(sceneOf(index, 24)).toBe(scene);
    }
  });

  it("gives a run's sections one scene each when they are short, and never one from two", async () => {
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
        // The player is asked to go on to each.
        expect(lines.map((l) => l.scene)).toEqual(lines.map((l) => l.section));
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
