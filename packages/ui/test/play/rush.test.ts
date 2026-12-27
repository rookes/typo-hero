// The Rush frame loop, on a pretend player whose media runs on for a moment after a pause.
import { createRush, type PlannedLine, type Player, type PlayerPlugin } from "@typo-hero/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Prepared } from "../../src/lib/prepare";
import { createBreaks } from "../../src/lib/play/breaks";
import { createRushPlay, type RushState } from "../../src/lib/play/rush";

/** Six lines of a second and a half, each starting the moment the last one ends. */
const lines: PlannedLine[] = Array.from({ length: 6 }, (_, i) => ({
  track: "t",
  index: i,
  start: 1 + i * 1.5,
  end: 2.5 + i * 1.5,
  original: `line number ${i}`,
  section: 0,
  scene: 0,
  hot: false,
  pause: 1,
  typos: [],
}));

/** Plays by the clock, but takes `slow` seconds to start and `overrun` seconds to stop. */
function pretend({ slow, overrun }: { slow: number; overrun: number }) {
  let at = 0;
  let since: number | null = null;
  const now = () => performance.now() / 1000;
  const time = () => (since === null ? at : at + now() - since);
  /** Where the media stopped each time. */
  const stops: number[] = [];
  /** Where it was told to go. */
  const seeks: number[] = [];
  const player: Player = {
    async load(_media, start) {
      at = start;
    },
    async play() {
      await new Promise((resolve) => setTimeout(resolve, slow * 1000));
      since = now();
    },
    pause() {
      setTimeout(() => {
        if (since === null) return;
        at = time();
        since = null;
        stops.push(at);
      }, overrun * 1000);
    },
    async seek(t) {
      seeks.push(t);
      at = t;
      if (since !== null) since = now();
    },
    time,
    playing: () => since !== null,
    destroy: () => undefined,
  };
  return { player, stops, seeks };
}

describe("a Rush paused after each line", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("requestAnimationFrame", (draw: () => void) => setTimeout(draw, 16));
    vi.stubGlobal("cancelAnimationFrame", (id: number) => clearTimeout(id));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  async function play(media: { slow: number; overrun: number }, seconds: number) {
    const { player, stops } = pretend(media);
    const plugin = { apiVersion: 3, id: "p", canPlay: () => true, create: () => player } as const;
    /** The newest line on screen while the media was held. */
    const held: { line: number; stop: number }[] = [];
    let state: RushState | null = null;
    const rush = createRush(lines);
    const run = createRushPlay({
      prepared: { mode: "rush", rush, source: { media: { kind: "none" } } } as unknown as Extract<
        Prepared,
        { mode: "rush" }
      >,
      players: [plugin as PlayerPlugin<HTMLElement>],
      mediaHost: null as unknown as HTMLElement,
      onState: (s) => (state = s),
      onDone: () => undefined,
    });
    void run.start();
    for (let ms = 0; ms < seconds * 1000; ms += 20) {
      await vi.advanceTimersByTimeAsync(20);
      // The last stop is the end of the run, not a pause.
      if (stops.length > held.length && held.length < lines.length - 1) {
        await vi.advanceTimersByTimeAsync(300);
        held.push({ line: rush.current, stop: stops.at(-1)! });
      }
    }
    run.destroy();
    expect(state).not.toBeNull();
    return held;
  }

  it("holds each line on screen, however late the media stops", async () => {
    const held = await play({ slow: 0.3, overrun: 0.15 }, 16);
    expect(held.length).toBeGreaterThanOrEqual(4);
    expect(held.map((h) => h.line)).toEqual(held.map((_, i) => i));
  });

  it("learns how late the media stops, so the next line is not heard before the pause", async () => {
    const held = await play({ slow: 0.3, overrun: 0.15 }, 16);
    for (const { line, stop } of held.slice(1)) {
      expect(stop, `after line ${line}`).toBeLessThanOrEqual(lines[line]!.end);
      expect(stop, `after line ${line}`).toBeGreaterThan(lines[line]!.end - 0.2);
    }
  });

  it("plays on from just before the next line, whichever way the pause ends", async () => {
    const { player, seeks } = pretend({ slow: 0, overrun: 0.15 });
    /** Where the media was each time it started. */
    const starts: number[] = [];
    const { play } = player;
    player.play = () => {
      starts.push(player.time());
      return play();
    };
    const plugin = { apiVersion: 3, id: "p", canPlay: () => true, create: () => player } as const;
    // The third line comes after a silence, and the media may run on through it.
    const spaced = lines.map((l, i) => (i > 1 ? { ...l, start: l.start + 3, end: l.end + 3 } : l));
    const rush = createRush(spaced);
    const run = createRushPlay({
      prepared: { mode: "rush", rush, source: { media: { kind: "none" } } } as unknown as Extract<
        Prepared,
        { mode: "rush" }
      >,
      players: [plugin as PlayerPlugin<HTMLElement>],
      mediaHost: null as unknown as HTMLElement,
      onState: () => undefined,
      onDone: () => undefined,
    });
    void run.start();
    await vi.advanceTimersByTimeAsync(2_900);
    // Paused by the player during the first pause, then on again.
    run.pause();
    await vi.advanceTimersByTimeAsync(1_000);
    run.resume();
    await vi.advanceTimersByTimeAsync(14_000);
    run.destroy();
    expect(starts[1]).toBeCloseTo(spaced[1]!.start - 0.2);
    // It stopped a little after the line, and so has nowhere to go back to.
    expect(starts[2]).toBeGreaterThan(spaced[1]!.end + 0.1);
    expect(starts[2]).toBeLessThan(spaced[1]!.end + 0.4);
    expect(starts[3]).toBeCloseTo(spaced[3]!.start - 0.2);
    expect(seeks).toHaveLength(starts.length - 2);
  });

  it("leaves media that stops at once alone", async () => {
    const held = await play({ slow: 0, overrun: 0 }, 14);
    for (const { line, stop } of held) expect(lines[line]!.end - stop).toBeLessThan(0.08);
  });
});

describe("a Rush that waits after each line", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("requestAnimationFrame", (draw: () => void) => setTimeout(draw, 16));
    vi.stubGlobal("cancelAnimationFrame", (id: number) => clearTimeout(id));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("holds every line, the last included, until the player goes on", async () => {
    const { player } = pretend({ slow: 0.1, overrun: 0.1 });
    const plugin = { apiVersion: 3, id: "p", canPlay: () => true, create: () => player } as const;
    let state: RushState | null = null;
    const rush = createRush(lines.map((l) => ({ ...l, pause: Infinity })));
    const onDone = vi.fn();
    const run = createRushPlay({
      prepared: { mode: "rush", rush, source: { media: { kind: "none" } } } as unknown as Extract<
        Prepared,
        { mode: "rush" }
      >,
      players: [plugin as PlayerPlugin<HTMLElement>],
      mediaHost: null as unknown as HTMLElement,
      onState: (s) => (state = s),
      onDone,
    });
    void run.start();
    for (let line = 0; line < lines.length; line++) {
      await vi.advanceTimersByTimeAsync(20_000);
      expect(rush.current).toBe(line);
      expect(state).toMatchObject({ waiting: true, waits: true });
      if (line === 2) {
        // Pausing the game and playing on comes back to the same wait.
        run.pause();
        expect(state).toMatchObject({ waiting: false, paused: true });
        await vi.advanceTimersByTimeAsync(5_000);
        run.resume();
        await vi.advanceTimersByTimeAsync(5_000);
        expect(rush.current).toBe(line);
        expect(state).toMatchObject({ waiting: true, paused: false });
      }
      expect(onDone).not.toHaveBeenCalled();
      run.goOn();
      expect(state).toMatchObject({ waiting: false });
      // Asking again while the media starts changes nothing.
      run.goOn();
    }
    await vi.advanceTimersByTimeAsync(5_000);
    expect(onDone).toHaveBeenCalledOnce();
    run.destroy();
  });
});

describe("a Rush made of scenes", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("requestAnimationFrame", (draw: () => void) => setTimeout(draw, 16));
    vi.stubGlobal("cancelAnimationFrame", (id: number) => clearTimeout(id));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  /** Three lines, a silence of 40 seconds, then the second scene's three. */
  const scenes = lines.map((l, i) => ({
    ...l,
    ...(i > 2 && { section: 1, scene: 1, start: l.start + 40, end: l.end + 40 }),
    pause: 0,
  }));

  function start(planned: readonly PlannedLine[] = scenes) {
    const { player, seeks } = pretend({ slow: 0, overrun: 0 });
    const plugin = { apiVersion: 3, id: "p", canPlay: () => true, create: () => player } as const;
    const states: RushState[] = [];
    const rush = createRush(planned);
    const onDone = vi.fn();
    const run = createRushPlay({
      prepared: { mode: "rush", rush, source: { media: { kind: "none" } } } as unknown as Extract<
        Prepared,
        { mode: "rush" }
      >,
      players: [plugin as PlayerPlugin<HTMLElement>],
      mediaHost: null as unknown as HTMLElement,
      onState: (s) => states.push(s),
      onDone,
    });
    void run.start();
    return { rush, run, seeks, states, onDone };
  }

  const numbers = (state: RushState) => state.slots.flatMap((s) => (s ? [s.number] : [])).sort();

  it("stops at the end of the first, and waits for the player to go on", async () => {
    const { rush, run, seeks, states, onDone } = start();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(states.at(-1)).toMatchObject({ sceneOver: false, skipping: false });
    await vi.advanceTimersByTimeAsync(60_000);
    // The last lines stay up, to be looked over and tapped.
    expect(states.at(-1)).toMatchObject({ sceneOver: true, waiting: false, skipping: false });
    expect(numbers(states.at(-1)!)).toEqual([1, 2]);
    expect(seeks).toEqual([]);

    run.goOn();
    // It is dark, with the last scene's lines gone, until the next one plays.
    expect(states.at(-1)).toMatchObject({ sceneOver: false, skipping: true });
    expect(numbers(states.at(-1)!)).toEqual([]);
    run.goOn();
    await vi.advanceTimersByTimeAsync(400);
    expect(states.at(-1)!.skipping).toBe(false);
    expect(seeks).toEqual([rush.breaks[2]!.to]);
    await vi.advanceTimersByTimeAsync(9_000);
    expect(onDone).toHaveBeenCalledOnce();
    expect(onDone.mock.calls[0]![0]).toMatchObject({ complete: true });
    run.destroy();
  });

  it("asks once, not after the last line as well, when every line waits", async () => {
    const { rush, run, states } = start(scenes.map((l) => ({ ...l, pause: Infinity })));
    for (const line of [0, 1]) {
      await vi.advanceTimersByTimeAsync(5_000);
      expect(rush.current).toBe(line);
      expect(states.at(-1)).toMatchObject({ waiting: true, sceneOver: false });
      run.goOn();
    }
    await vi.advanceTimersByTimeAsync(5_000);
    expect(rush.current).toBe(2);
    expect(states.at(-1)).toMatchObject({ waiting: false, sceneOver: true });
    run.goOn();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(rush.current).toBe(3);
    expect(states.at(-1)).toMatchObject({ waiting: true, sceneOver: false });
    run.destroy();
  });

  it("can be paused while it waits, and comes back to the same prompt", async () => {
    const { rush, run, seeks, states } = start();
    await vi.advanceTimersByTimeAsync(8_000);
    run.pause();
    expect(states.at(-1)).toMatchObject({ paused: true, sceneOver: false });
    run.resume();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(states.at(-1)).toMatchObject({ paused: false, sceneOver: true });
    expect(rush.current).toBe(2);
    expect(seeks).toEqual([]);
    run.destroy();
  });

  it("can be paused on the way, and plays on from the next scene", async () => {
    const { rush, run, seeks, states } = start();
    await vi.advanceTimersByTimeAsync(8_000);
    run.goOn();
    await vi.advanceTimersByTimeAsync(100);
    run.pause();
    await vi.advanceTimersByTimeAsync(3_000);
    expect(rush.current).toBe(2);
    expect(seeks).toHaveLength(1);
    run.resume();
    await vi.advanceTimersByTimeAsync(1_500);
    expect(states.at(-1)).toMatchObject({ paused: false, skipping: false });
    expect(rush.current).toBe(3);
    run.destroy();
  });

  it("still stops at a scene's end when the device was too slow to see it in time", async () => {
    const breaks = createBreaks({
      time: () => 0,
      playing: () => false,
      seek: async () => undefined,
    });
    breaks.set([{ at: 5, seconds: Infinity, to: 40 }], 0);
    expect(breaks.due(20)).toMatchObject({ to: 40 });
    breaks.set([{ at: 5, seconds: 1 }], 0);
    expect(breaks.due(20)).toBeNull();
  });
});
