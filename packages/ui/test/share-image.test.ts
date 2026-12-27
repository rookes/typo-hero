import type { Level } from "@typo-hero/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Mark, TypoCard } from "../src/lib/cards";
import type { Report } from "../src/lib/results";
import {
  sendResults,
  shareLayout,
  sharesAway,
  siteOf,
  WIDTH,
  type Measure,
} from "../src/lib/share-image";
import { splotch } from "../src/lib/splotch";

/** A rough measure: each character is half the font's size wide. */
const measure: Measure = (text, font) => text.length * Number(/(\d+)px/.exec(font)![1]) * 0.5;

const card = (level: Level, mark: Mark) => ({ level, mark }) as TypoCard;

const report = (rows: [string, Level, Mark[]][]): Report => ({
  level: 4,
  highlights: [],
  kinds: [],
  setting: "Busy clip · Hard",
  kicker: "Daily climb #3",
  headline: "5/6",
  headlineLabel: "caught",
  title: "Razor sharp",
  stats: [
    { label: "Caught", value: "5" },
    { label: "Missed", value: "1" },
  ],
  rows: rows.map(([label, level, marks]) => ({
    label,
    level,
    cards: marks.map((mark) => card(level, mark)),
  })),
  note: "1 false alarm",
  words: { heading: "", marks: { caught: "", found: "", missed: "" }, shown: "", line: "" },
  share: "",
  details: [],
});

const lay = (r: Report) =>
  shareLayout(r, { measure, site: "example.org/typo-hero", heading: "H", body: "B" });

describe("shareLayout", () => {
  it("colors an ending's sign by its place, never by its tone, so it gives nothing away", () => {
    const of = (tone: number) => {
      const r = report([["Endings", 1, Array<Mark>(8).fill("caught")]]);
      const cards = r.rows[0]!.cards.map((c) => ({ ...c, level: null, tone }));
      const particles = {} as Report["particles"];
      return lay({ ...r, level: null, tone, particles, rows: [{ ...r.rows[0]!, cards }] });
    };
    expect(of(2).marks.map((m) => m.tone)).toEqual([1, 2, 3, 4, 5, 6, 1, 2]);
    expect(of(5)).toEqual(of(2));
  });

  it("keeps the splotch when nothing was caught in the other modes", () => {
    const layout = lay({ ...report([["Mango", 1, ["missed"]]]), level: null });
    expect(layout.badge.tone).toBeUndefined();
  });

  it("puts one splotch per typo, in order, inside the card and clear of the labels", () => {
    const layout = lay(
      report([
        ["Mango", 1, ["caught", "missed"]],
        ["Persimmon", 2, ["found"]],
        ["Cherry", 4, ["caught", "caught", "caught"]],
      ]),
    );
    expect(layout.marks.map((m) => [m.seed, m.level, m.mark])).toEqual([
      [0, 1, "caught"],
      [1, 1, "missed"],
      [2, 2, "found"],
      [3, 4, "caught"],
      [4, 4, "caught"],
      [5, 4, "caught"],
    ]);
    const labelEnd = 24 + measure("Persimmon", "700 15px H");
    for (const m of layout.marks) {
      expect(m.x).toBeGreaterThan(labelEnd);
      expect(m.x + m.size).toBeLessThanOrEqual(WIDTH - 24);
      expect(m.y + m.size).toBeLessThan(layout.rule);
    }
    expect(layout.texts.map((t) => t.text)).toEqual(
      expect.arrayContaining([
        "Typo Hero",
        "DAILY CLIMB #3",
        "5/6",
        "Razor sharp",
        "Busy clip · Hard · 1 false alarm",
        "1/2",
        "3/3",
      ]),
    );
    expect(layout.texts.find((t) => t.text === "example.org/typo-hero")!.y).toBeLessThan(
      layout.height,
    );
  });

  it("wraps a long row and grows to fit", () => {
    const short = lay(report([["Mango", 1, Array<Mark>(3).fill("caught")]]));
    const long = lay(report([["Mango", 1, Array<Mark>(30).fill("caught")]]));
    const rows = new Set(long.marks.map((m) => m.y));
    expect(rows.size).toBeGreaterThan(1);
    expect(long.height - short.height).toBe((rows.size - 1) * 34);
    for (const m of long.marks) expect(m.x + m.size).toBeLessThanOrEqual(WIDTH - 24);
  });

  it("shrinks a long headline to fit its splotch and shortens a long title", () => {
    const r = report([["Mango", 1, ["caught"]]]);
    const layout = lay({ ...r, headline: "100%", title: "A".repeat(80) });
    const headline = layout.texts.find((t) => t.text === "100%")!;
    expect(measure("100%", headline.font)).toBeLessThanOrEqual(104 * 0.5);
    const title = layout.texts.find((t) => t.font.startsWith("800 24px"))!;
    expect(title.text.endsWith("…")).toBe(true);
    expect(title.x + measure(title.text, title.font)).toBeLessThanOrEqual(WIDTH - 24);
  });
});

describe("splotch", () => {
  it("draws the same shape for the same number, a different one for another", () => {
    expect(splotch(3).path).toBe(splotch(3).path);
    expect(splotch(3).path).not.toBe(splotch(4).path);
  });

  it("stays inside its square", () => {
    for (let seed = 0; seed < 50; seed++) {
      const numbers = splotch(seed, 32)
        .path.match(/-?\d+(\.\d+)?/g)!
        .map(Number);
      // Arc commands carry radii and flags, which are small; every point is in the square.
      for (const n of numbers) expect(n).toBeGreaterThanOrEqual(-3.5);
      for (const n of numbers) expect(n).toBeLessThanOrEqual(32);
    }
  });
});

describe("siteOf", () => {
  it("gives the app's address without the scheme or a trailing slash", () => {
    const site = "rookes.github.io/typo-hero";
    expect(siteOf("https://rookes.github.io/typo-hero/")).toBe(site);
    expect(siteOf("https://rookes.github.io/typo-hero/index.html?a=1#/gallery")).toBe(site);
    expect(siteOf("http://localhost:5173/")).toBe("localhost:5173");
  });
});

describe("sharing the results", () => {
  afterEach(() => vi.unstubAllGlobals());
  const results = { image: new Blob(["picture"], { type: "image/png" }), text: "3 of 4 caught" };
  /** A computer, which has no share sheet, so a picture is copied. */
  const computer = () => {
    const write = vi.fn(async () => undefined);
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
    vi.stubGlobal("navigator", { clipboard: { write } });
    vi.stubGlobal("ClipboardItem", class {});
    return write;
  };

  it("copies the picture when the app has no way of its own", async () => {
    const write = computer();
    expect(sharesAway(results.image, {})).toBe(false);
    expect(await sendResults(results, "typo-hero", {})).toBe("copied");
    expect(write).toHaveBeenCalledOnce();
  });

  it("goes the app's own way when it has one", async () => {
    const write = computer();
    const share = vi.fn(async () => undefined);
    expect(sharesAway(results.image, { share })).toBe(true);
    expect(await sendResults(results, "typo-hero", { share })).toBe("shared");
    expect(share).toHaveBeenCalledWith(results);
    expect(write).not.toHaveBeenCalled();
  });

  it("copies the picture when the app's own way fails", async () => {
    computer();
    const share = () => Promise.reject(new Error("offline"));
    expect(await sendResults(results, "typo-hero", { share })).toBe("copied");
  });
});
