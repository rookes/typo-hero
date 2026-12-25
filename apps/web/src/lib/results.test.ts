import {
  applyEdit,
  createGame,
  createLastWord,
  findEndings,
  type Edit,
  type GamePack,
  type ParticleChart,
  type Session,
  type SessionLine,
} from "@typo-hero/core";
import { describe, expect, it } from "vitest";
import {
  clipsReport,
  exportLog,
  huntReport,
  lastWordReport,
  rushReport,
  type Report,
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

/** What was played: a clip rated 3.2, on Hard. */
const setting = { clip: { rating: 3.2 }, difficulty: { id: "hard" } };

const pack = { kinds: [{ id: "spelling", label: "Spelling" }] } as unknown as GamePack;

/** Two clips: a caught typo in the first, a missed one in the second, and a third never reached. */
function played() {
  const session: Session = {
    seed: 7,
    difficulty: "normal",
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

describe("clipsReport", () => {
  it("has a row of splotches per clip, a card per typo, and a share text to compare", () => {
    const report = clipsReport(played(), pack, setting);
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
      "Typo Hero · Clips",
      "Getting your eye in · 1 of 2 caught",
      "● Clip 1",
      "○ Clip 2",
      "Moderate clip · Hard",
      "0 false alarms",
      "Seed 7",
    ]);
  });
});

describe("rushReport and huntReport", () => {
  const t = (outcome: "caught" | "found" | "missed", rating: number, reaction?: number) => ({
    original: "I went home.",
    start: 3,
    end: 5,
    edit: typo(3, 4, "a", rating),
    outcome,
    ...(reaction !== undefined && { reaction }),
  });
  const run = {
    complete: true,
    typos: [t("caught", 1.2, 0.8), t("missed", 1.4), t("caught", 4.1, 2.2)],
    planted: 3,
    sections: [],
    wrongTaps: 1,
    streak: 2,
    seconds: 10,
    characters: 150,
  };
  const stat = (report: Report, label: string) =>
    report.stats.find((s) => s.label === label)!.value;

  it("group a run's typos by their own fruit, and name the daily climb", () => {
    const report = rushReport(run, pack, setting, { daily: "climb", number: 12, practice: false });
    expect(report.share.split("\n")).toEqual([
      "Typo Hero · Daily climb #12",
      "Getting your eye in · 2 of 3 caught",
      "●○ Mango",
      "● Cherry",
      "Moderate clip · Hard",
      "1 false alarm",
    ]);
    // The screen takes the color of the hardest catch.
    expect(report.level).toBe(4);
    expect(stat(report, "Accuracy")).toBe("50%"); // 2 of 3 typos and a wrong tap
    expect(stat(report, "Longest streak")).toBe("2");
    expect(stat(report, "Average reaction")).toBe("1.5 s");
    expect(stat(report, "Characters a second")).toBe("15");
  });

  it("count a daily climb's every typo, though not those a Rush ended before", () => {
    const early = { ...run, complete: false, planted: 20 };
    const daily = rushReport(early, pack, setting, { daily: "climb", number: 12, practice: false });
    expect(daily.headline).toBe("2/20");
    expect(daily.note).toBe("1 false alarm · ended early");
    expect(rushReport(early, pack, setting, null).headline).toBe("2/3");
  });

  it("say so when nothing was caught, or nothing played", () => {
    const none = rushReport({ ...run, typos: [t("missed", 2)] }, pack, setting, null);
    expect(none).toMatchObject({ level: null, title: "They all got away" });
    const empty = rushReport({ ...run, typos: [], wrongTaps: 0 }, pack, setting, null);
    expect(empty.title).toBe("No typos played.");
    expect(stat(empty, "Accuracy")).toBe("–");
    expect(empty.highlights).toEqual([]);
  });

  it("show a typo found but not fixed as half a mark", () => {
    const report = huntReport(
      {
        pages: 1,
        found: 2,
        fixed: 1,
        wrongEdits: 0,
        typos: [t("caught", 1), { ...t("found", 1), typed: "I wnt home." }],
      },
      pack,
      setting,
    );
    expect(report.share).toContain("●◐ Mango");
    expect(report.rows[0]!.cards[1]!.typed).toBe("I wnt home.");
  });
});

describe("exportLog", () => {
  it("saves the session, the summary, the log and every line that played", () => {
    const data = exportLog(played(), { id: "a", title: "A story" });
    expect(data.session).toEqual({
      seed: 7,
      difficulty: "normal",
      pack: "test",
      standard: null,
    });
    expect(data.summary.caught).toBe(1);
    expect(data.log.map((e) => e.type)).toContain("catch");
    expect(data.lines.map((l) => l.index)).toEqual([0, 1, 5]);
    expect(JSON.parse(JSON.stringify(data))).toEqual(data);
  });
});

describe("lastWordReport", () => {
  const chart: ParticleChart = {
    particles: [
      { text: "啦", syllable: "laa", tone: "1" },
      { text: "喇", syllable: "laa", tone: "3" },
      { text: "啊", syllable: "aa", tone: "3" },
    ],
  };
  const lines = ["好啦，我明喇", "係啊"].map((original, number) => ({
    number,
    index: number,
    context: number,
    start: number * 5 + 1,
    end: number * 5 + 3,
    original,
    endings: findEndings(original, chart),
  }));
  const before = { 啦: { named: 1, missed: false } };

  it("has a mark for each ending, with no fruit, and marks the particles that are new", () => {
    const round = createLastWord(lines, chart, { history: before });
    round.guess([["啦"], ["啦"]]);
    round.guess([[], ["喇"]]);
    round.next();
    round.guess([["啊"]]);
    const report = lastWordReport(round.finish(), chart, before, { title: "A story" });
    expect(report.share.split("\n")).toEqual([
      "Typo Hero · Last Word",
      "Getting your ear in · 2/3",
      "●◐● Endings",
      "A story",
      "2 of 3 particles named",
    ]);
    expect(report.level).toBeNull();
    const cards = report.rows[0]!.cards;
    expect(cards.map((c) => c.level)).toEqual([null, null, null]);
    expect(cards.map((c) => c.change)).toEqual(["啦 laa1", "啦 laa1 → 喇 laa3", "啊 aa3"]);
    // Each ending is picked out in its own place, as said and as heard.
    expect(cards[1]!.line).toMatchObject({ before: "好啦，我明", typo: "喇", after: "" });
    expect(cards[1]!.shown).toMatchObject({ before: "好啦，我明", typo: "啦" });
    expect(cards[2]!.at).toEqual({ start: 6, end: 8 });
    expect(report.particles!.fresh).toEqual(["啊"]);
    expect(report.particles!.heardAs).toEqual([{ said: "喇", heard: "啦", count: 1 }]);
  });

  it("names the final particle daily, and counts every ending in it, reached or not", () => {
    const round = createLastWord(lines, chart);
    round.guess([["啦"], ["喇"]]);
    const day = { daily: "particles", number: 3, practice: false, endings: 3 } as const;
    const report = lastWordReport(round.finish(), chart, {}, { title: "A story" }, day);
    expect(report.kicker).toBe("Final particle daily #3");
    expect(report.headline).toBe("2/3");
    expect(report.setting).toBe("A story · ended early");
    expect(report.share).toMatch(/^Typo Hero · Final particle daily #3\n/);
  });

  it("says so when the round ended before any line", () => {
    const round = createLastWord(lines, chart);
    const report = lastWordReport(round.finish(), chart, {}, { title: "A story" });
    expect(report.headline).toBe("0/0");
    expect(report.rows[0]!.cards).toEqual([]);
  });
});
