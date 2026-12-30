// Playing Last Word, on a pretend player whose media runs on for a moment after a pause.
import {
  createLastWord,
  findEndings,
  type ParticleChart,
  type Player,
  type PlayerPlugin,
} from "@typo-hero/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Prepared } from "../../src/lib/prepare";
import { createLastWordPlay, lineMark, type LastWordState } from "../../src/lib/play/last-word";

const chart: ParticleChart = {
  particles: [
    { text: "啦", syllable: "laa", tone: "1" },
    { text: "喇", syllable: "laa", tone: "3" },
  ],
};
/** Lines of two seconds, each starting the moment the last one ends. */
const cues = ["一", "二", "三", "四", "五", "快啲啦", "走喇", "八"].map((text, i) => ({
  start: i * 2,
  end: i * 2 + 2,
  text,
}));
const lines = [5, 6].map((index, number) => ({
  number,
  index,
  context: index - 2,
  scene: 0,
  until: index,
  earliest: 0,
  start: cues[index]!.start,
  end: cues[index]!.end,
  original: cues[index]!.text,
  endings: findEndings(cues[index]!.text, chart),
}));

function pretend(overrun: number) {
  let at = 0;
  let since: number | null = null;
  let rate = 1;
  const now = () => performance.now() / 1000;
  const time = () => (since === null ? at : at + (now() - since) * rate);
  const heard: { from: number; to: number; rate: number }[] = [];
  let from = 0;
  let turn = 0;
  const player: Player = {
    load: async (_media, start) => void (at = start),
    async play() {
      turn++;
      from = at;
      since = now();
    },
    pause() {
      if (since === null) return;
      const mine = turn;
      setTimeout(() => {
        // Something else plays by now, so there is nothing to stop.
        if (since === null || mine !== turn) return;
        at = time();
        since = null;
        heard.push({ from, to: at, rate });
      }, overrun * 1000);
    },
    seek: async (t) => void (at = t),
    time,
    playing: () => since !== null,
    setRate: (r) => void (rate = r),
    destroy: () => undefined,
  };
  return { player, heard };
}

describe("playing Last Word", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("requestAnimationFrame", (draw: () => void) => setTimeout(draw, 16));
    vi.stubGlobal("cancelAnimationFrame", (id: number) => clearTimeout(id));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  function begin(overrun = 0, scene = 0, round = lines) {
    const { player, heard } = pretend(overrun);
    const plugin = { apiVersion: 3, id: "p", canPlay: () => true, create: () => player } as const;
    const seen: LastWordState[] = [];
    const done = vi.fn();
    const play = createLastWordPlay({
      prepared: {
        mode: "last-word",
        round: createLastWord(
          round.map((line) => ({ ...line, scene })),
          chart,
        ),
        cues: cues.map((c, i) => ({
          ...c,
          start: round.find((line) => line.index === i)?.start ?? c.start,
        })),
        source: { media: { kind: "url" } },
      } as unknown as Extract<Prepared, { mode: "last-word" }>,
      players: [plugin as PlayerPlugin<HTMLElement>],
      mediaHost: null as unknown as HTMLElement,
      onState: (s) => seen.push(s),
      onDone: done,
    });
    return { play, player, heard, seen, done };
  }
  /** Start, and press the start button once it has loaded. */
  const begun = (play: ReturnType<typeof begin>["play"]) =>
    void play.start().then(() => play.hear("scene"));
  const wait = (seconds: number) => vi.advanceTimersByTimeAsync(seconds * 1000);

  it("waits for a press once it has loaded", async () => {
    const { play, heard } = begin();
    expect(play.state).toMatchObject({ loading: true, needsTap: false });
    void play.start();
    await wait(10);
    expect(play.state).toMatchObject({ loading: false, needsTap: true, begun: false });
    expect(heard).toHaveLength(0);
    void play.hear("scene");
    await wait(10);
    expect(play.state).toMatchObject({ needsTap: false, begun: true });
    expect(heard).toHaveLength(1);
    play.destroy();
  });

  it("plays the scene once, up to the end of the line, and waits", async () => {
    const { play, heard, seen } = begin();
    begun(play);
    await wait(10);
    expect(heard).toHaveLength(1);
    // It starts a moment early, so the first line is not clipped.
    expect(heard[0]!.from).toBeCloseTo(5.8);
    expect(heard[0]!.to).toBeCloseTo(12, 1);
    // Each line is marked as it is heard, and none once it stops.
    expect([...new Set(seen.map((s) => s.speaking))]).toEqual([null, 3, 4, 5]);
    expect(play.state).toMatchObject({ playing: false, speaking: null });
    expect(play.state.context.map((c) => c.text)).toEqual(["四", "五"]);
    play.destroy();
  });

  it("reaches further back, but not past the start of the line's scene", async () => {
    const { play } = begin();
    begun(play);
    await wait(10);
    play.earlier();
    expect(play.state.context.map((c) => c.text)).toEqual(["一", "二", "三", "四", "五"]);
    expect(play.state.more).toBe(false);
    play.destroy();

    const cut = begin(0, 2).play;
    begun(cut);
    await wait(10);
    expect(cut.state.more).toBe(true);
    cut.earlier();
    expect(cut.state.context.map((c) => c.text)).toEqual(["三", "四", "五"]);
    expect(cut.state.more).toBe(false);
    cut.destroy();
  });

  it("plays from any line that shows, and stops when it is pressed again", async () => {
    const { play, heard } = begin();
    begun(play);
    await wait(10);
    void play.hearFrom(4);
    await wait(1);
    expect(play.state).toMatchObject({ playing: true, speaking: 4 });
    await wait(9);
    expect(heard[1]!.from).toBeCloseTo(7.8);
    expect(heard[1]!.to).toBeCloseTo(12, 1);
    // A replay starts there too, and pressing the line being heard stops it.
    play.toggle();
    await wait(1);
    void play.hearFrom(4);
    await wait(1);
    expect(play.state).toMatchObject({ playing: false, speaking: null });
    expect(heard[2]!.from).toBeCloseTo(7.8);
    expect(heard[2]!.to).toBeLessThan(10);
    // Another line takes the place of the one being heard.
    void play.hearFrom(4);
    await wait(1);
    void play.hearFrom(3);
    await wait(1);
    expect(play.state.speaking).toBe(3);
    // The menu stops it, and it goes on from the same line.
    play.hold(true);
    await wait(1);
    play.hold(false);
    await wait(10);
    expect(heard.at(-1)!.from).toBeCloseTo(5.8);
    play.destroy();
  });

  it("plays on to the end of a scene once its last line is finished", async () => {
    const { play, heard, seen } = begin(0, 0, [lines[0]!, { ...lines[1]!, until: 7 }]);
    begun(play);
    await wait(10);
    play.reveal();
    expect(play.state.after).toEqual([]);
    play.next();
    await wait(10);
    // Nothing of what follows shows before the answer does.
    expect(play.state.after).toEqual([]);
    expect(heard.at(-1)!.to).toBeCloseTo(14, 1);
    seen.length = 0;
    play.reveal();
    expect(play.state.after).toEqual([{ index: 7, text: "八" }]);
    await wait(10);
    expect(heard.at(-1)!.from).toBeCloseTo(11.8);
    expect(heard.at(-1)!.to).toBeCloseTo(16.8, 1);
    expect([...new Set(seen.map((s) => s.speaking))]).toEqual([null, 6, 7]);
    // What follows can be heard again too, and the line by itself.
    void play.hearFrom(7);
    await wait(10);
    expect(heard.at(-1)!.to).toBeCloseTo(16.8, 1);
    void play.hear("line");
    await wait(10);
    expect(heard.at(-1)!.to).toBeCloseTo(14, 1);
    play.destroy();
  });

  it("goes on after the media stops part-way to load more, however long it takes", async () => {
    const { play, player, heard } = begin();
    let loading = false;
    player.waiting = () => loading;
    begun(play);
    await wait(3);
    expect(play.state.speaking).toBe(4);
    // It stands still as a slow video does: not playing, and not told to pause.
    const { playing } = player;
    const held = player.time();
    const { time } = player;
    loading = true;
    player.playing = () => false;
    player.time = () => held;
    await wait(8);
    expect(play.state).toMatchObject({ playing: true, starting: true, needsTap: false });
    expect(heard).toHaveLength(0);
    loading = false;
    Object.assign(player, { playing, time });
    await player.seek(held);
    await player.play();
    await wait(1);
    expect(play.state).toMatchObject({ playing: true, starting: false });
    await wait(5);
    expect(heard).toHaveLength(1);
    expect(heard[0]!.to).toBeCloseTo(12, 1);
    play.destroy();
  });

  it("stops when the media stands still with nothing to load, such as when the device paused it", async () => {
    const { play, player } = begin();
    begun(play);
    await wait(1);
    const held = player.time();
    player.playing = () => false;
    player.time = () => held;
    await wait(4);
    expect(play.state).toMatchObject({ playing: false, starting: false });
    play.destroy();
  });

  it("stops for the menu, and plays again what the menu cut off", async () => {
    const { play, heard } = begin();
    begun(play);
    await wait(3);
    play.hold(true);
    await wait(30);
    expect(play.state).toMatchObject({ held: true, playing: false, starting: false });
    expect(heard).toHaveLength(1);
    play.hold(false);
    await wait(10);
    expect(heard).toHaveLength(2);
    expect(heard[1]!.from).toBeCloseTo(5.8);
    // Nothing was playing this time, so nothing starts.
    play.hold(true);
    play.hold(false);
    await wait(10);
    expect(play.state.held).toBe(false);
    expect(heard).toHaveLength(2);
    play.destroy();
  });

  it("replays the line, slowly, and from earlier, as often as asked", async () => {
    const { play, heard } = begin();
    begun(play);
    await wait(10);
    void play.hear("line");
    await wait(4);
    void play.hear("slow");
    await wait(4);
    play.earlier();
    await wait(14);
    expect(heard.map((h) => [h.from, h.rate])).toEqual([
      [5.8, 1],
      [9.8, 1],
      [9.8, 0.75],
      [0, 1],
    ]);
    for (const h of heard) expect(h.to).toBeCloseTo(12, 1);
    expect(play.state.more).toBe(false);
    play.destroy();
  });

  it("learns how late the media stops, so the next line is not heard", async () => {
    const { play, heard } = begin(0.12);
    begun(play);
    await wait(10);
    for (let i = 0; i < 2; i++) {
      void play.hear("line");
      await wait(4);
    }
    expect(heard).toHaveLength(3);
    for (const h of heard.slice(1)) expect(h.to).toBeLessThanOrEqual(12.03);
    play.destroy();
  });

  it("plays a finished line, moves on, and ends with the round's result", async () => {
    const { play, heard, done } = begin();
    begun(play);
    await wait(10);
    play.guess([["啦"]]);
    await wait(4);
    expect(heard).toHaveLength(2);
    expect(play.state).toMatchObject({ done: true, marks: ["caught"], ends: [["啦"]] });
    play.next();
    await wait(10);
    // The line before was only just heard, so it shows, with its ending lit, but does not play.
    expect(heard.at(-1)!.from).toBeCloseTo(11.8);
    expect(play.state.context).toEqual([
      { index: 4, text: "五", endings: [] },
      {
        index: 5,
        text: "快啲啦",
        endings: [{ from: 2, to: 3, text: "啦", particles: ["啦"], mark: "caught" }],
      },
    ]);
    play.toggle();
    await wait(10);
    expect(heard.at(-1)!.from).toBeCloseTo(7.8);
    play.reveal();
    expect(play.state.marks).toEqual(["caught", "missed"]);
    play.next();
    expect(done).toHaveBeenCalledOnce();
    expect(done.mock.calls[0]![0]).toMatchObject({ first: 1, missed: 1 });
    play.destroy();
  });

  it("takes in some of the silence before what it plays, but not when a line plays alone", async () => {
    // The line before the scene ends at 5, and the scene starts at 6.
    cues[2]!.end = 5;
    try {
      const { play, heard } = begin();
      begun(play);
      await wait(10);
      expect(heard[0]!.from).toBeCloseTo(5);
      void play.hear("line");
      await wait(10);
      expect(heard[1]!.from).toBeCloseTo(cues[5]!.start - 0.2, 1);
      play.destroy();
    } finally {
      cues[2]!.end = 6;
    }
  });

  it("gives a very short line a lead-in, as far as its scene goes back", async () => {
    const short = { ...lines[0]!, start: 11.2, context: 5, scene: 5 };
    for (const [earliest, from] of [
      [0, 10],
      [10.6, 10.6],
    ] as const) {
      const { play, heard } = begin(0, 5, [{ ...short, earliest }]);
      begun(play);
      await wait(5);
      expect(heard[0]!.from).toBeCloseTo(from);
      expect(heard[0]!.to).toBeCloseTo(12, 1);
      play.destroy();
    }
  });

  it("marks only the lines asked for, not the one the lead-in touches", async () => {
    const { play, seen } = begin();
    begun(play);
    await wait(10);
    seen.length = 0;
    void play.hear("line");
    await wait(4);
    expect([...new Set(seen.map((s) => s.speaking))]).toEqual([null, 5]);
    play.destroy();
  });

  it("hands the screen new blanks after a guess, so it can tell they changed", async () => {
    const { play, seen } = begin();
    begun(play);
    await wait(10);
    const before = seen.at(-1)!.blanks[0]!;
    play.guess([["喇"]]);
    const after = seen.at(-1)!.blanks[0]!;
    expect(before.guesses).toHaveLength(0);
    expect(after).not.toBe(before);
    expect(after.guesses[0]!.clues.particles[0]!.clue).toBe("syllable");
    play.destroy();
  });

  it("says it is starting while slow media loads, and asks for a tap only when refused", async () => {
    const { play, player } = begin();
    const plays = player.play;
    player.play = async () => {
      await new Promise((resolve) => setTimeout(resolve, 5000));
      return plays();
    };
    begun(play);
    await wait(4);
    expect(play.state).toMatchObject({ starting: true, needsTap: false, playing: false });
    // Asking again while it loads leaves one stretch playing, and nothing starting.
    void play.hear("line");
    await wait(5.5);
    expect(play.state).toMatchObject({ starting: false, needsTap: false, playing: true });
    await wait(4);

    player.play = () => Promise.reject(new Error("Tap to play."));
    void play.hear("line");
    await wait(0.1);
    expect(play.state).toMatchObject({ starting: false, needsTap: true });
    player.play = plays;
    void play.hear("scene");
    await wait(0.1);
    expect(play.state).toMatchObject({ starting: false, needsTap: false, playing: true });
    play.destroy();
  });

  it("marks a line by its worst ending", () => {
    const blank = (result: "first" | "later" | "missed") =>
      ({ result }) as Parameters<typeof lineMark>[0][number];
    expect(lineMark([blank("first"), blank("first")])).toBe("caught");
    expect(lineMark([blank("first"), blank("later")])).toBe("found");
    expect(lineMark([blank("later"), blank("missed")])).toBe("missed");
  });
});
