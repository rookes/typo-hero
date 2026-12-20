import {
  applyEdit,
  createGame,
  type Edit,
  type GamePack,
  type Session,
  type SessionLine,
} from "@typo-hero/core";
import { describe, expect, it } from "vitest";
import {
  changeText,
  clipsReport,
  exportLog,
  huntReport,
  levelOf,
  markShown,
  markTypo,
  rushReport,
} from "./results";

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
        rate: 1,
        lines: [line(0, 0, 2, "Hello there."), line(1, 3, 5, "I went home.", typo(3, 4, "a"))],
      },
      {
        track: "a",
        start: 10,
        end: 13,
        rate: 1,
        lines: [line(5, 10, 12, "Good night.", typo(5, 5, "x"))],
      },
      {
        track: "a",
        start: 20,
        end: 23,
        rate: 1,
        lines: [line(9, 20, 22, "Never shown.")],
      },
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

describe("markShown", () => {
  it("picks out the characters the typo put in", () => {
    expect(markShown(line(0, 0, 1, "I went home.", typo(3, 4, "a")))).toEqual({
      before: "I w",
      typo: "a",
      after: "nt home.",
      gap: false,
    });
  });

  it("marks a gap where the typo dropped text", () => {
    expect(markShown(line(0, 0, 1, "I went home.", typo(2, 7, "")))).toEqual({
      before: "I ",
      typo: "",
      after: "home.",
      gap: true,
    });
  });

  it("shows added text as the typo", () => {
    expect(markShown(line(0, 0, 1, "Good night.", typo(5, 5, "x")))).toMatchObject({
      before: "Good ",
      typo: "x",
      after: "night.",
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

describe("clipsReport", () => {
  it("has a row of splotches per clip, a card per typo, and a share text to compare", () => {
    const report = clipsReport(played(), pack);
    expect(report.headline).toBe("50%");
    expect(report.rows.map((r) => [r.label, r.cards.map((c) => c.mark)])).toEqual([
      ["Clip 1", ["caught"]],
      ["Clip 2", ["missed"]],
    ]);
    expect(report.rows[0]!.cards[0]).toMatchObject({ kind: "Spelling", change: "e → a" });
    // A card holds the line both ways: as it should read, and as it was shown.
    expect(report.rows[0]!.cards[0]!.shown).toMatchObject({ before: "I w", typo: "a" });
    expect(report.rows[0]!.cards[0]!.line).toMatchObject({ before: "I w", typo: "e" });
    expect(report.share.split("\n")).toEqual([
      "Typo Hero · Persimmon",
      "1 of 2 caught",
      "● Clip 1",
      "○ Clip 2",
      "0 false alarms",
      "Seed 7",
    ]);
  });
});

describe("rushReport and huntReport", () => {
  const t = (outcome: "caught" | "found" | "missed", level: 1 | 4) => ({
    original: "I went home.",
    edit: typo(3, 4, "a"),
    level,
    outcome,
  });

  it("group a run's typos by level, and name the daily climb", () => {
    const report = rushReport(
      {
        startLevel: 1,
        reached: 4,
        cleared: false,
        typos: [t("caught", 1), t("missed", 1), t("caught", 4)],
        wrongTaps: 1,
        streak: 2,
        seconds: 10,
        characters: 150,
      },
      pack,
      { number: 12, practice: false },
    );
    expect(report.share.split("\n")).toEqual([
      "Typo Hero · Daily climb #12",
      "Reached Cherry · 2 of 3 caught",
      "●○ Mango",
      "● Cherry",
      "1 false alarm",
    ]);
    expect(report.stats.find((s) => s.label === "Characters a second")!.value).toBe("15");
  });

  it("show a typo found but not fixed as half a mark", () => {
    const report = huntReport(
      {
        startLevel: 1,
        reached: 1,
        pages: 1,
        found: 2,
        fixed: 1,
        wrongEdits: 0,
        typos: [t("caught", 1), { ...t("found", 1), typed: "I wnt home." }],
      },
      pack,
    );
    expect(report.share).toContain("●◐ Mango");
    expect(report.rows[0]!.cards[1]!.typed).toBe("I wnt home.");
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
