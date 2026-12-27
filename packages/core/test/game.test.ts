import { describe, expect, it } from "vitest";
import {
  applyEdit,
  createGame,
  createGameEvents,
  type Edit,
  type GameEventName,
  type Session,
  type SessionLine,
} from "../src/index";

const typo = (start: number, end: number, replacement: string, difficulty = 2): Edit => ({
  start,
  end,
  replacement,
  kind: "spelling",
  rule: "test",
  note: "",
  weight: 1,
  features: {},
  difficulty,
  difficultyParts: [{ why: "base", amount: difficulty }],
  factorValues: {},
});

const line = (
  index: number,
  start: number,
  end: number,
  original: string,
  edit: Edit | null = null,
): SessionLine => ({
  index,
  start,
  end,
  original,
  shown: edit ? applyEdit(original, edit) : original,
  edit,
  pause: 0,
});

/**
 * Two clips. Clip 0: a clean line, a typo ("want" for "went"), a clean line.
 * Clip 1: one line with a hard typo.
 */
function setup() {
  const session: Session = {
    seed: 1,
    difficulty: "normal",
    pack: "test",
    standard: null,
    clips: [
      {
        track: "a",
        start: 0,
        end: 9,
        lines: [
          line(0, 0, 2, "Hello there."),
          line(1, 3, 5, "I went home.", typo(3, 4, "a")),
          line(2, 6, 9, "Good night."),
        ],
      },
      {
        track: "a",
        start: 20,
        end: 22,
        lines: [line(9, 20, 22, "Their dog.", typo(0, 5, "There", 5))],
      },
    ],
  };
  let ms = 0;
  const events = createGameEvents();
  const heard: GameEventName[] = [];
  events.on("*", (name) => heard.push(name));
  const game = createGame(session, { events, now: () => ms });
  /** Play forward to time t (seconds) in 0.1 s frames, with the clock following. */
  let lastT = 0;
  const playTo = (t: number) => {
    let result = game.tick(lastT);
    while (lastT < t - 1e-9 && game.mode === "playing") {
      const step = Math.min(0.1, t - lastT);
      ms += step * 1000;
      lastT = Math.round((lastT + step) * 1000) / 1000;
      result = game.tick(lastT);
    }
    return result;
  };
  /** Move the media to time t without playing, as a seek or a new clip does. */
  const seek = (t: number) => void (lastT = t);
  const wait = (seconds: number) => (ms += seconds * 1000);
  return { game, heard, playTo, seek, wait, session };
}

describe("the game", () => {
  it("plays a clip: a passed typo is missed, and the clip ends after its last line", () => {
    const { game, heard, playTo } = setup();
    expect(game.mode).toBe("ready");
    game.startClip();
    expect(playTo(0.5).line!.original).toBe("Hello there.");
    expect(playTo(2.5).line).toBeNull(); // between lines
    playTo(4);
    playTo(6); // the typo's line ended at 5; within the 1 s grace
    expect(game.clip().lines[1]!.outcome).toBeNull();
    playTo(6.1);
    expect(game.clip().lines[1]!.outcome).toBe("missed");
    expect(playTo(10).ended).toBe(false); // the clip ends 1.2 s after its last line
    expect(playTo(10.3).ended).toBe(true);
    expect(game.mode).toBe("between");
    expect(heard).toEqual(["clip-start", "miss", "clip-end"]);
  });

  it("a stop and a typed fix make a catch and a correct fix", () => {
    const { game, heard, playTo } = setup();
    game.startClip();
    playTo(3.5);
    const stop = game.stopAt(3.5)!;
    expect(stop.line!.index).toBe(1);
    expect(game.submit("I went home.")).toBe("catch");
    const l = game.clip().lines[1]!;
    expect(l).toMatchObject({
      outcome: "caught",
      reaction: 0.5,
      fixed: true,
      typed: "I went home.",
      rare: false,
    });
    expect(game.textOf(l)).toBe("I went home.");
    expect(game.stop!.locked).toBe(true);
    expect(game.submit("anything")).toBe("ignored");
    game.resume();
    expect(heard).toEqual(["clip-start", "stop", "catch", "fix", "resume"]);
    expect(game.log.map((e) => e.type)).toEqual(["catch", "fix"]);
  });

  it("selecting the typo without typing is a catch with no fix", () => {
    const { game, heard, playTo } = setup();
    game.startClip();
    playTo(4);
    game.stopAt(4);
    expect(game.submit("I want home.", { from: 3, to: 4 })).toBe("catch");
    expect(game.clip().lines[1]!.fixed).toBeNull();
    expect(heard).not.toContain("fix");
  });

  it("a wrong spot can be tried again; a false alarm locks the line", () => {
    const { game, playTo } = setup();
    game.startClip();
    playTo(4);
    game.stopAt(4);
    expect(game.submit("I wint home.")).toBe("catch"); // on the typo: a catch with a wrong fix
    expect(game.clip().lines[1]!.fixed).toBe(false);

    const second = setup();
    second.game.startClip();
    second.playTo(4);
    second.game.stopAt(4);
    expect(second.game.submit("I want hom.")).toBe("wrong-spot");
    expect(second.game.stop!.locked).toBe(false);
    expect(second.game.submit("I went home.")).toBe("catch");

    const third = setup();
    third.game.startClip();
    third.playTo(1);
    third.game.stopAt(1);
    expect(third.game.submit("Hello there!")).toBe("false-alarm");
    expect(third.game.stop!.locked).toBe(true);
  });

  it("submitting nothing asks for a choice; resuming without acting is an idle stop", () => {
    const { game, heard, playTo } = setup();
    game.startClip();
    playTo(4);
    game.stopAt(4);
    expect(game.submit("I want home.")).toBe("nothing-chosen");
    game.resume();
    expect(heard).toContain("idle-stop");
    expect(game.log).toEqual([{ type: "idle-stop", line: 1 }]);
  });

  it("a changed line is judged when play resumes", () => {
    const { game, playTo } = setup();
    game.startClip();
    playTo(4);
    game.stopAt(4);
    game.resume("I went home.");
    expect(game.clip().lines[1]!.outcome).toBe("caught");
    expect(game.log.map((e) => e.type)).toEqual(["catch", "fix"]);
  });

  it("a stop just after a line checks that line", () => {
    const { game, playTo } = setup();
    game.startClip();
    playTo(5.5);
    expect(game.stopAt(5.5)!.line!.index).toBe(1);
  });

  it("jumping back earns no speed credit, and a missed typo is too late to fix", () => {
    const { game, heard, playTo } = setup();
    game.startClip();
    playTo(7); // the typo is missed
    game.stopAt(7);
    const back = game.jumpTo(1)!;
    expect(back.replayed).toBe(true);
    expect(game.stop!.line).toBe(back);
    expect(game.submit("I went home.")).toBe("too-late");
    expect(heard).toContain("too-late");

    const fresh = setup();
    fresh.game.startClip();
    fresh.playTo(1);
    fresh.game.stopAt(1);
    fresh.game.jumpTo(1); // forward, by navigating while stopped
    expect(fresh.game.submit("I went home.")).toBe("catch");
    expect(fresh.game.clip().lines[1]!.reaction).toBe(3); // the whole window: 2 s line + 1 s grace
  });

  it("jumping forward past a typo misses it", () => {
    const { game, playTo } = setup();
    game.startClip();
    playTo(1);
    // The jump lands at 6.02 s, more than a second after the typo's line ended at 5 s.
    expect(game.jumpTo(2)!.index).toBe(2);
    expect(game.clip().lines[1]!.outcome).toBe("missed");
  });

  it("skipping misses typos already reached, leaves out unplayed lines, and moves on", () => {
    const { game, heard, playTo } = setup();
    game.startClip();
    playTo(3.2);
    expect(game.skipClip()).toBe(true);
    expect(game.clips[0]!.skipped).toBe(true);
    expect(game.clips[0]!.lines[1]!.outcome).toBe("missed");
    expect(game.played().map((l) => l.index)).toEqual([0, 1]);
    expect(game.mode).toBe("ready");
    expect(game.clipIndex).toBe(1);
    expect(heard).toContain("miss");
  });

  it("time is split among lines, stops included, and adds up to the total", () => {
    const { game, playTo, wait } = setup();
    game.startClip();
    playTo(1);
    playTo(4);
    game.stopAt(4);
    wait(10); // ten seconds stopped on line 1
    game.resume();
    playTo(10);
    const lines = game.clips[0]!.lines;
    // Line 0: 0–3 s (with the gap after it). Line 1: 3–4 s, 10 s stopped, then 4–6 s.
    expect(lines.map((l) => Math.round(l.time))).toEqual([3000, 13000, 4000]);
    expect(lines.reduce((s, l) => s + l.time, 0)).toBeCloseTo(game.spent);
  });

  it("time in the menu is not counted", () => {
    const { game, playTo, wait } = setup();
    game.startClip();
    playTo(4);
    game.hold(true);
    wait(60);
    game.hold(false);
    playTo(5);
    game.stopAt(5);
    game.hold(true);
    wait(60);
    game.hold(false);
    wait(2);
    game.resume();
    expect(Math.round(game.spent)).toBe(7000);
  });

  it("a catch rated at the very top is a rare find", () => {
    const { game, heard, playTo, seek } = setup();
    game.startClip();
    playTo(10.3);
    game.nextClip();
    seek(20);
    game.startClip();
    playTo(20.5);
    game.stopAt(20.5);
    expect(game.submit("Their dog.")).toBe("catch");
    expect(game.clip().lines[0]!.rare).toBe(true);
    const summary = game.finish();
    expect(summary).toMatchObject({ caught: 1, missed: 1, rareFinds: 1, correctFixes: 1 });
    expect(summary.characters).toBe(
      ["Hello there.", "I went home.", "Good night.", "Their dog."].join("").length,
    );
    expect(game.mode).toBe("done");
    expect(heard.at(-1)).toBe("session-end");
  });

  it("finishing early closes the clip that is playing", () => {
    const { game, playTo } = setup();
    game.startClip();
    playTo(4);
    game.stopAt(4);
    const summary = game.finish("I went home.");
    expect(summary.caught).toBe(1);
    expect(game.finish()).toBe(summary);
  });
});
