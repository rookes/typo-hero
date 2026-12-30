import {
  applyEdit,
  charSpot,
  createGame,
  createLastWord,
  createProof,
  findEndings,
  gapSpot,
  type Edit,
  type FruitCounts,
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
  proofReport,
  rushReport,
  type Report,
} from "../src/lib/results";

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

const pack = {
  language: { wordBreaks: "spaces" },
  kinds: [{ id: "spelling", label: "Spelling" }],
} as unknown as GamePack;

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
        lines: [line(0, 0, 2, "Hello there."), line(1, 3, 5, "I went home.", typo(3, 4, "a"))],
      },
      {
        track: "a",
        start: 10,
        end: 13,
        lines: [line(5, 10, 12, "Good night.", typo(5, 5, "x"))],
      },
      {
        track: "a",
        start: 20,
        end: 23,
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
    // A card holds the line as it should read, and what was there instead.
    expect(report.rows[0]!.cards[0]!.pieces).toEqual([
      { text: "I w", mark: null },
      { text: "e", was: "a", mark: "caught" },
      { text: "nt home.", mark: null },
    ]);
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

  it("group a run's typos by their own fruit", () => {
    const report = rushReport(run, pack, setting);
    expect(report.share.split("\n")).toEqual([
      "Typo Hero · Rush",
      "Getting your eye in · 2 of 3 caught",
      "●○ Cherry",
      "● Orange",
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

  it("do not count the typos a Rush ended before", () => {
    const early = rushReport({ ...run, complete: false, planted: 20 }, pack, setting);
    expect(early.headline).toBe("2/3");
    expect(early.note).toBe("1 false alarm · ended early");
  });

  it("say so when nothing was caught, or nothing played", () => {
    const none = rushReport({ ...run, typos: [t("missed", 2)] }, pack, setting);
    expect(none).toMatchObject({ level: null, title: "They all got away" });
    const empty = rushReport({ ...run, typos: [], wrongTaps: 0 }, pack, setting);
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
    expect(report.share).toContain("●◐ Cherry");
    expect(report.rows[0]!.cards[1]!.typed).toBe("I wnt home.");
  });
});

describe("proofReport", () => {
  /** Three segments: all right, right in part with a slip, and all missed. */
  function played(segments = 3) {
    const plan = (rating: number, scene: number, ...lines: [string, ...Edit[]][]) => ({
      rating,
      lines: lines.map(([original, ...typos], i) => ({
        track: "t",
        index: scene * 10 + i,
        start: scene * 100 + i * 2,
        end: scene * 100 + i * 2 + 2,
        original,
        section: scene,
        scene,
        hot: false,
        pause: Infinity,
        typos,
      })),
    });
    const proof = createProof([
      plan(3, 0, ["I went home.", typo(3, 4, "a")]),
      plan(4.4, 1, ["Good night,", typo(6, 7, "")], ["then stay here.", typo(5, 6, "")]),
      plan(2, 2, ["The end.", typo(4, 5, "a")]),
    ]);
    const marks = [[charSpot(3)], [gapSpot(6), charSpot(0)], []];
    for (const [i, spots] of marks.slice(0, segments).entries()) {
      proof.mark(spots, true);
      if (i === 0) proof.giveUp("first");
      if (i >= 2) proof.giveUp("unaided");
      proof.lock(3);
      proof.next();
    }
    return proof.finish();
  }
  const day = { daily: "climb", number: 12, practice: false } as const;

  it("makes each segment one fruit: whole, in part, or missed", () => {
    const result = played();
    const report = proofReport(result, pack, day);
    expect(report.share.split("\n")).toEqual([
      "Typo Hero · Daily climb #12",
      `${report.title} · ${result.points} points`,
      "●◐○",
      "2 of 4 caught",
      "1 mistake",
    ]);
    expect(report.headline).toBe(String(result.points));
    expect(report.stats.map((s) => [s.label, s.value])).toEqual([
      ["Caught", "2/4"],
      ["Perfect", "1/3"],
      ["Time", "9 s"],
    ]);
    // The color of the hardest fruit that was whole.
    expect(report.level).toBe(3);
    expect(report.kinds).toHaveLength(1);
  });

  it("adds the fruit of each perfect segment to what the player had, but not in practice", () => {
    const fruit = (day: Parameters<typeof proofReport>[2], kept?: FruitCounts) =>
      proofReport(played(), pack, day, kept).fruit;
    expect(fruit(day, [1, 0, 4, 0, 0])).toEqual({
      gained: [0, 0, 1, 0, 0],
      total: [1, 0, 5, 0, 0],
    });
    expect(fruit(null, [0, 0, 0, 0, 0])?.total).toEqual([0, 0, 1, 0, 0]);
    expect(fruit({ ...day, practice: true }, [1, 0, 4, 0, 0])).toBeUndefined();
    // An app that keeps none says nothing of them.
    expect(fruit(day)).toBeUndefined();
  });

  it("counts a segment whole, but not perfect, when its only stray marks are forgiven", () => {
    const line = { track: "t", index: 0, start: 0, end: 2, section: 0, scene: 0, hot: false };
    const typos = [typo(2, 3, "大")];
    const lines = [{ ...line, original: "我去太平山飲茶", pause: Infinity, typos }];
    const proof = createProof([{ rating: 3, lines }], { unit: "character" });
    proof.mark([charSpot(2), charSpot(3)], true);
    proof.lock(1000);
    const report = proofReport(proof.finish(), pack, null);
    expect(report.headline).toBe("144");
    expect(report.rows[0]!.cards[0]!.mark).toBe("caught");
    expect(report.stats[1]).toMatchObject({ label: "Perfect", value: "0/1" });
    // With no mistakes there is nothing to say.
    expect(report.note).toBe("");
  });

  it("holds a segment's start and its typos, and the whole text to open", () => {
    const [, card] = proofReport(played(), pack, day).rows[0]!.cards;
    expect(card!.segment!.text).toBe("Good night, then stay here.");
    // By the word, since a letter alone says little.
    expect(card!.segment!.typos.map((t) => [t.was, t.now, t.mark])).toEqual([
      ["nght,", "night,", "caught"],
      ["tay", "stay", "missed"],
    ]);
    expect(card!.pieces).toEqual([
      { text: "G", mark: "wrong" },
      { text: "ood n", mark: null },
      { text: "i", mark: "caught" },
      { text: "ght,\nthen ", mark: null },
      { text: "s", mark: "missed" },
      { text: "tay here.", mark: null },
    ]);
  });

  it("says which segments were perfect, heard just once, and marked without help", () => {
    const care = (language: typeof pack.language) =>
      proofReport(played(), { ...pack, language }, null).rows[0]!.cards.map(({ segment: s }) => [
        s!.perfect,
        s!.first,
        s!.unaided,
      ]);
    const loadGlossary = () => ({ source: "", lookUp: () => null });
    expect(care({ ...pack.language, loadGlossary })).toEqual([
      [true, false, true],
      [false, true, true],
      [false, true, false],
    ]);
    // Without a dictionary to look words up in, there is no sign to earn.
    expect(care(pack.language).map(([, , unaided]) => unaided)).toEqual([false, false, false]);
  });

  it("holds the lines that were heard, for reporting", () => {
    const [, card] = proofReport(played(), pack, null).rows[0]!.cards;
    expect(card!.heard).toEqual([
      { text: "Good night,", at: { start: 100, end: 102 } },
      { text: "then stay here.", at: { start: 102, end: 104 } },
    ]);
  });

  it("counts a daily climb's every typo, though not those a game ended before", () => {
    const early = played(1);
    expect(proofReport(early, pack, day).stats[0]!.value).toBe("1/4");
    expect(proofReport(early, pack, day).note).toBe("ended early");
    const own = proofReport(early, pack, null);
    expect(own.kicker).toBe("Proof");
    expect(own.stats[0]!.value).toBe("1/1");
  });

  it("has nothing to show when nothing was locked in", () => {
    const none = proofReport(played(0), pack, null);
    expect(none).toMatchObject({ headline: "0", level: null, rows: [] });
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
    scene: 0,
    until: number,
    earliest: 0,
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
    expect(cards[1]!.pieces).toEqual([
      { text: "好啦，我明", mark: null },
      { text: "喇", was: "啦", mark: "found" },
    ]);
    expect(cards.map((c) => c.sounds)).toEqual([
      { was: "", now: "laa1" },
      { was: "laa1", now: "laa3" },
      { was: "", now: "aa3" },
    ]);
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
