// The fruit in a game of Proof, on a real story: players are to collect every kind in time, so
// each game has to hold several, and every kind has to come up often enough.
import { readFileSync } from "node:fs";
import {
  createPlanter,
  type Level,
  levelOf,
  loadPack,
  parseSubtitles,
  rateSegment,
} from "@typo-hero/core";
import english from "@typo-hero/pack-english";
import { expect, it } from "vitest";

const srt = readFileSync(
  new URL("../packages/library-english-samples/media/open-window.srt", import.meta.url),
  "utf8",
);

it("gives each game of Proof a variety of fruit", { timeout: 60_000 }, async () => {
  const tracks = [{ id: "open-window", cues: await parseSubtitles(srt, "srt") }];
  const games = 12;
  const held = new Map<Level, number>();
  /** The lines of each easy segment, and of each hard one. */
  const easy: number[] = [];
  const hard: number[] = [];
  let kinds = 0;
  for (let seed = 1; seed <= games; seed++) {
    const segments = (await createPlanter(tracks, english, { seed })).segments();
    const fruit = new Set(segments.map((s) => levelOf(s.rating)));
    expect(fruit.size, `seed ${seed}`).toBeGreaterThanOrEqual(3);
    kinds += fruit.size;
    for (const level of fruit) held.set(level, (held.get(level) ?? 0) + 1);
    for (const { lines, rating } of segments) {
      expect(lines.length).toBeGreaterThan(2);
      expect(lines.length).toBeLessThanOrEqual(5);
      const level = levelOf(rating);
      if (level !== 3) (level < 3 ? easy : hard).push(lines.length);
    }
  }
  expect(kinds / games).toBeGreaterThanOrEqual(3.75);
  for (const level of [1, 2, 3, 4, 5] as const)
    expect(held.get(level) ?? 0, `fruit ${level}`).toBeGreaterThanOrEqual(games / 4);
  // An easy one is about as long as a hard one: it is the words and the typos that differ.
  const mean = (list: number[]) => list.reduce((sum, n) => sum + n, 0) / list.length;
  expect(mean(easy)).toBeGreaterThanOrEqual(4);
  expect(mean(hard) - mean(easy)).toBeLessThan(1);
});

it("rates a segment by its words, its typos and its pace, but not by its length", async () => {
  const setup = await loadPack(english);
  const paced = (seconds: number, typo: number, ...lines: string[]) =>
    rateSegment(
      setup,
      lines.map((original, i) => ({
        ...{ original, start: i * seconds, end: (i + 1) * seconds },
        typos: [{ difficulty: typo }],
      })),
    );
  const rate = (typo: number, ...lines: string[]) => paced(3, typo, ...lines);
  const plain = ["I went to the house with him.", "We had some good food there."];
  const rare = ["The melancholy sexton exhumed", "a verdigris reliquary."];
  const long = rate(1.5, ...plain, "Then they all came back again.", "It was a very good day.");
  expect(levelOf(long)).toBe(1);
  expect(rate(1.5, ...rare)).toBeGreaterThan(long + 1);
  expect(rate(3, ...plain)).toBeGreaterThan(long + 1);
  expect(rate(3, ...plain, ...plain)).toBe(rate(3, ...plain));
  expect(paced(1.5, 3, ...plain)).toBeGreaterThan(rate(3, ...plain) + 0.5);
});
