// The Rush frame loop, on a pretend player whose media runs on for a moment after a pause.
import { createRush, type PlannedLine, type Player, type PlayerPlugin } from "@typo-hero/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Prepared } from "../prepare";
import { createRushPlay, type RushState } from "./rush";

/** Six lines of a second and a half, each starting the moment the last one ends. */
const lines: PlannedLine[] = Array.from({ length: 6 }, (_, i) => ({
  track: "t",
  index: i,
  start: 1 + i * 1.5,
  end: 2.5 + i * 1.5,
  original: `line number ${i}`,
  section: 0,
  hot: false,
  rate: 1,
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
      at = t;
    },
    time,
    playing: () => since !== null,
    destroy: () => undefined,
  };
  return { player, stops };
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
    const plugin = { apiVersion: 2, id: "p", canPlay: () => true, create: () => player } as const;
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

  it("leaves media that stops at once alone", async () => {
    const held = await play({ slow: 0, overrun: 0 }, 14);
    for (const { line, stop } of held) expect(lines[line]!.end - stop).toBeLessThan(0.08);
  });
});
