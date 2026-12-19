import {
  applyEdit,
  createGame,
  type Edit,
  type GamePack,
  type Session,
  type SessionLine,
} from "@typo-hero/core";
import { describe, expect, it } from "vitest";
import { changeText, exportLog, levelOf, markTypo, resultsOf } from "./results";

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
});

const pack = { kinds: [{ id: "spelling", label: "Spelling" }] } as unknown as GamePack;

/** Two clips: a caught typo in the first, a missed one in the second, and a third never reached. */
function played() {
  const session: Session = {
    seed: 7,
    level: 2,
    pack: "test",
    standard: null,
    clips: [
      {
        track: "a",
        start: 0,
        end: 6,
        lines: [line(0, 0, 2, "Hello there."), line(1, 3, 5, "I went home.", typo(3, 4, "a"))],
      },
      { track: "a", start: 10, end: 13, lines: [line(5, 10, 12, "Good night.", typo(5, 5, "x"))] },
      { track: "a", start: 20, end: 23, lines: [line(9, 20, 22, "Never shown.")] },
    ],
  };
  let now = 0;
  const game = createGame(session, { now: () => now });
  game.startClip();
  game.tick(0.5);
  now += 1000;
  game.tick(3.5);
  game.stopAt(3.5);
  game.submit("I went home.", null);
  game.skipClip();
  game.startClip();
  game.tick(10.5);
  now += 500;
  game.finish();
  return game;
}

describe("markTypo", () => {
  it("picks out the characters the typo changed", () => {
    expect(markTypo(line(0, 0, 1, "I went home.", typo(3, 4, "a")))).toEqual({
      before: "I w",
      typo: "e",
      after: "nt home.",
      gap: false,
    });
  });

  it("marks a gap where the typo added text", () => {
    expect(markTypo(line(0, 0, 1, "Good night.", typo(5, 5, "x")))).toMatchObject({
      before: "Good ",
      typo: "",
      gap: true,
    });
  });

  it("leaves a clean line whole", () => {
    expect(markTypo(line(0, 0, 1, "Hello."))).toEqual({
      before: "Hello.",
      typo: "",
      after: "",
      gap: false,
    });
  });
});

describe("levelOf", () => {
  it("rounds a difficulty to the nearest level, from 1 to 5", () => {
    expect([0.2, 1.4, 2.5, 4.6, 7].map(levelOf)).toEqual([1, 1, 3, 5, 5]);
  });
});

describe("changeText", () => {
  it("puts a typo's change into words", () => {
    expect(changeText("cat", { start: 0, end: 1, replacement: "b" })).toBe("c → b");
    expect(changeText("cat", { start: 1, end: 2, replacement: "" })).toBe("−a");
    expect(changeText("cat", { start: 3, end: 3, replacement: "s" })).toBe("+s at the end");
  });
});

describe("resultsOf", () => {
  it("lists the lines that played, by clip, and each typo found or missed", () => {
    const { summary, clips, typos, longest } = resultsOf(played(), pack);
    expect(summary).toMatchObject({ caught: 1, missed: 1, percent: 0.5 });
    expect(clips.map((c) => [c.number, c.lines.map((l) => l.index)])).toEqual([
      [1, [0, 1]],
      [2, [5]],
    ]);
    expect(typos.map((t) => [t.kind, t.change, t.line.outcome])).toEqual([
      ["Spelling", "e → a", "caught"],
      ["Spelling", "+x before n", "missed"],
    ]);
    expect(longest).toBeGreaterThan(0);
  });
});

describe("exportLog", () => {
  it("saves the session, the summary, the log and every line that played", () => {
    const data = exportLog(played(), { id: "a", title: "A story" });
    expect(data.session).toEqual({ seed: 7, level: 2, pack: "test", standard: null });
    expect(data.summary.caught).toBe(1);
    expect(data.log.map((e) => e.type)).toContain("catch");
    expect(data.lines.map((l) => l.index)).toEqual([0, 1, 5]);
    expect(JSON.parse(JSON.stringify(data))).toEqual(data);
  });
});
