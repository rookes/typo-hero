// Playing Proof, on a pretend player.
import {
  charSpot,
  createProof,
  type Edit,
  gapSpot,
  type Player,
  type PlayerPlugin,
} from "@typo-hero/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createProofPlay, type ProofState } from "../../src/lib/play/proof";
import type { Prepared } from "../../src/lib/prepare";

const edit = (start: number, end: number, replacement: string) =>
  ({ start, end, replacement, kind: "k", rule: "r", note: "", difficulty: 2 }) as Edit;

/** Two lines together, then one in a later scene. */
const plan = () =>
  [
    { scene: 0, lines: [["go home", edit(4, 5, "a")] as const, ["and stay"] as const] },
    { scene: 1, lines: [["the end", edit(4, 5, "")] as const] },
  ].map(({ scene, lines }) => ({
    rating: 3,
    lines: lines.map(([original, ...typos], i) => ({
      track: "t",
      index: scene * 10 + i,
      start: scene * 100 + 10 + i * 2,
      end: scene * 100 + 12 + i * 2,
      original,
      section: scene,
      scene,
      hot: false,
      pause: Infinity,
      typos,
    })),
  }));

function pretend() {
  let at = 0;
  let since: number | null = null;
  const now = () => performance.now() / 1000;
  const time = () => (since === null ? at : at + now() - since);
  const heard: { from: number; to: number }[] = [];
  let from = 0;
  const player: Player = {
    load: async (_media, start) => void (at = start),
    async play() {
      from = at;
      since = now();
    },
    pause() {
      if (since === null) return;
      at = time();
      since = null;
      heard.push({ from, to: at });
    },
    seek: async (t) => void (at = t),
    time,
    playing: () => since !== null,
    setRate: () => undefined,
    destroy: () => undefined,
  };
  return { player, heard };
}

describe("playing Proof", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("requestAnimationFrame", (draw: () => void) => setTimeout(draw, 16));
    vi.stubGlobal("cancelAnimationFrame", (id: number) => clearTimeout(id));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });
  const wait = (seconds: number) => vi.advanceTimersByTimeAsync(seconds * 1000);

  /** With media that shows no picture, it starts by itself. */
  function begin(
    media: object = { kind: "url", type: "audio" },
    planned = plan(),
    proof = createProof(planned),
  ) {
    const { player, heard } = pretend();
    const plugin = { apiVersion: 3, id: "p", canPlay: () => true, create: () => player } as const;
    const seen: ProofState[] = [];
    const done = vi.fn();
    const play = createProofPlay({
      prepared: {
        mode: "proof",
        proof,
        source: { media },
      } as unknown as Extract<Prepared, { mode: "proof" }>,
      players: [plugin as PlayerPlugin<HTMLElement>],
      mediaHost: null as unknown as HTMLElement,
      onState: (s) => seen.push(s),
      onDone: done,
    });
    return { play, player, heard, seen, done };
  }

  it("plays a segment once, showing each line as it is said, and waits", async () => {
    const { play, heard, seen } = begin();
    void play.start();
    if (play.state.needsTap) void play.hear();
    await wait(0.1);
    if (play.state.needsTap) void play.hear();
    await wait(10);
    expect(heard).toHaveLength(1);
    expect([...new Set(seen.map((s) => s.shown))]).toEqual([0, 1, 2]);
    expect([...new Set(seen.map((s) => s.speaking))]).toEqual([null, 0, 1]);
    expect(play.state).toMatchObject({ heard: true, playing: false, shown: 2 });
    await wait(60);
    expect(heard).toHaveLength(1);
    play.destroy();
  });

  /** Start it, whether or not it waits for a press. */
  async function begun(play: ReturnType<typeof begin>["play"]) {
    void play.start();
    await wait(0.1);
    if (play.state.needsTap) void play.hear();
  }

  it("plays the whole segment again when asked, before or after the marks are locked in", async () => {
    const { play, heard } = begin();
    await begun(play);
    await wait(6);
    void play.hear();
    await wait(6);
    expect(heard[1]!.from).toBeCloseTo(heard[0]!.from);
    expect(heard[1]!.to).toBeCloseTo(heard[0]!.to, 1);
    play.goOn();
    void play.hear();
    await wait(6);
    expect(heard).toHaveLength(3);
    // Hearing it again before locking in gives up a bonus, and after does not.
    expect(play.state.score).toMatchObject({ first: false });
    expect(play.state.replayed).toBe(true);
    await wait(1);
    play.goOn();
    await wait(10);
    expect(play.state).toMatchObject({ heard: true, replayed: false });
    play.goOn();
    void play.hear();
    await wait(6);
    expect(play.state).toMatchObject({ replayed: false, score: { first: true } });
    play.destroy();
  });

  it("plays one line alone once the segment was heard, which counts as hearing it again", async () => {
    const { play, heard, seen } = begin();
    await begun(play);
    await wait(1);
    // Not before the whole of it was heard.
    void play.hear(1);
    await wait(6);
    expect(heard).toHaveLength(1);
    expect(play.state).toMatchObject({ heard: true, replayed: false });
    seen.length = 0;
    void play.hear(1);
    await wait(6);
    expect(heard).toHaveLength(2);
    expect(heard[1]!.from).toBeGreaterThan(11.5);
    expect(heard[1]!.from).toBeLessThan(12);
    expect(heard[1]!.to).toBeCloseTo(14, 1);
    expect([...new Set(seen.map((s) => s.speaking))]).toEqual([null, 1]);
    expect(play.state).toMatchObject({ replayed: true, shown: 2 });
    play.goOn();
    expect(play.state.score).toMatchObject({ first: false, unaided: true });
    play.destroy();
  });

  it("plays a line again after the menu cut it off", async () => {
    const { play, heard } = begin();
    await begun(play);
    await wait(6);
    void play.hear(1);
    await wait(0.5);
    play.hold(true);
    play.hold(false);
    await wait(6);
    expect(heard.at(-1)!.from).toBeCloseTo(heard.at(-2)!.from);
    expect(heard.at(-1)!.from).toBeGreaterThan(11.5);
    play.destroy();
  });

  it("gives up a bonus for looking a word up, unless the marks are locked in", async () => {
    const { play } = begin();
    await begun(play);
    await wait(6);
    play.look();
    expect(play.state).toMatchObject({ looked: true, replayed: false });
    play.goOn();
    expect(play.state.score).toMatchObject({ first: true, unaided: false });
    await wait(1);
    play.goOn();
    await wait(10);
    expect(play.state.looked).toBe(false);
    play.goOn();
    play.look();
    expect(play.state).toMatchObject({ looked: false, score: { unaided: true } });
    play.destroy();
  });

  it("goes on with a game that was begun before, with the bonuses that were left", async () => {
    const proof = createProof(plan());
    proof.lock(3);
    proof.next();
    proof.giveUp("unaided");
    const { play, heard } = begin(undefined, undefined, proof);
    await begun(play);
    expect(play.state).toMatchObject({ looked: true, replayed: false });
    expect(play.state.done).toHaveLength(1);
    await wait(6);
    expect(heard[0]!.from).toBeGreaterThan(100);
    play.goOn();
    expect(play.state.score).toMatchObject({ first: true, unaided: false });
    play.destroy();
  });

  it("plays short lines on the way to a segment, the first time only", async () => {
    const [segment] = plan();
    const [oh, ...lines] = segment!.lines;
    const { play, heard, seen } = begin(undefined, [
      { ...segment!, lines, passed: [oh!] } as typeof segment & object,
    ]);
    await begun(play);
    await wait(10);
    const passing = seen.filter((s) => s.aside);
    expect(passing.length).toBeGreaterThan(0);
    for (const s of passing) expect(s).toMatchObject({ aside: oh, passing: true, shown: 0 });
    expect(play.state).toMatchObject({ heard: true, passing: false, aside: null, shown: 1 });
    void play.hear();
    await wait(10);
    expect(heard[0]!.from).toBeLessThan(10);
    expect(heard[1]!.from).toBeCloseTo(11.8);
    play.destroy();
  });

  it("takes marks while it plays, but locks in only what was heard to its end", async () => {
    const { play } = begin();
    await begun(play);
    await wait(1);
    play.mark([charSpot(4)], true);
    play.goOn();
    expect(play.state).toMatchObject({ heard: false, score: null });
    expect(play.state.marks.size).toBe(1);
    await wait(6);
    play.goOn();
    expect(play.state.score).toMatchObject({ perfect: true });
    expect(play.state.done).toEqual([{ level: 3, mark: "caught", perfect: true }]);
    play.destroy();
  });

  it("goes on at a second press, unless it came at once", async () => {
    const { play, heard, seen } = begin();
    await begun(play);
    await wait(6);
    play.goOn();
    play.goOn();
    expect(play.state.segment!.number).toBe(0);
    await wait(1);
    play.goOn();
    expect(play.state).toMatchObject({ shown: 0, heard: false, score: null });
    expect(play.state.segment!.number).toBe(1);
    await wait(10);
    // The way to another scene is dark.
    expect(seen.some((s) => s.skipping)).toBe(true);
    expect(play.state).toMatchObject({ skipping: false, heard: true });
    expect(heard[1]!.from).toBeGreaterThan(100);
    play.destroy();
  });

  it("times the player from the end of the first play, and not while the menu is open", async () => {
    const { play, done } = begin();
    await begun(play);
    await wait(20);
    const before = play.state.segment!;
    void play.hear();
    await wait(6);
    play.hold(true);
    play.mark([charSpot(4)], true);
    expect(play.state.marks.size).toBe(0);
    await wait(100);
    play.hold(false);
    play.goOn();
    // It said its lines in about four seconds, so some twenty-two are the player's.
    const { seconds } = play.state.score!;
    expect(seconds).toBeGreaterThan(26 - (before.play.to - before.play.from) - 1);
    expect(seconds).toBeLessThan(26);
    play.quit();
    expect(done).toHaveBeenCalledOnce();
    expect(done.mock.calls[0]![0]).toMatchObject({ complete: false, planned: 2 });
    play.destroy();
  });

  it("plays a segment from its start after the menu cut it off", async () => {
    const { play, heard } = begin();
    await begun(play);
    await wait(1.5);
    play.hold(true);
    await wait(5);
    expect(play.state).toMatchObject({ held: true, playing: false, heard: false });
    play.hold(false);
    await wait(6);
    expect(heard).toHaveLength(2);
    expect(heard[1]!.from).toBeCloseTo(heard[0]!.from);
    expect(play.state.heard).toBe(true);
    play.destroy();
  });

  it("gives the results after the last segment", async () => {
    const { play, done } = begin();
    await begun(play);
    await wait(6);
    play.mark([charSpot(4)], true);
    play.goOn();
    await wait(1);
    play.goOn();
    await wait(6);
    play.mark([gapSpot(4)], true);
    play.goOn();
    await wait(1);
    play.goOn();
    expect(done).toHaveBeenCalledOnce();
    const result = done.mock.calls[0]![0];
    expect(result).toMatchObject({ complete: true, planned: 2, planted: 2 });
    expect(result.segments.map((s: { perfect: boolean }) => s.perfect)).toEqual([true, true]);
    play.destroy();
  });

  it("says so when the media cannot load", async () => {
    const { play, player } = begin();
    player.load = () => Promise.reject(new Error("No such file"));
    void play.start();
    await wait(1);
    expect(play.state).toMatchObject({ error: "No such file", loading: false });
    play.destroy();
  });
});
