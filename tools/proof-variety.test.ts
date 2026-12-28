// The fruit in a game of Proof, on a real story: players are to collect every kind in time, so
// each game has to hold several, and every kind has to come up often enough.
import { readFileSync } from "node:fs";
import {
  CLIMB_SCENES,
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
  /** Each segment's rating, and the mean rating of its typos. */
  const typing: { rating: number; typos: number }[] = [];
  let kinds = 0;
  for (let seed = 1; seed <= games; seed++) {
    const segments = (await createPlanter(tracks, english, { seed })).segments();
    const fruit = new Set(segments.map((s) => levelOf(s.rating)));
    expect(fruit.size, `seed ${seed}`).toBeGreaterThanOrEqual(3);
    kinds += fruit.size;
    for (const level of fruit) held.set(level, (held.get(level) ?? 0) + 1);
    for (const { lines, rating } of segments) {
      const typos = lines.flatMap((l) => l.typos.map((t) => t.difficulty));
      typing.push({ rating, typos: typos.reduce((sum, d) => sum + d, 0) / typos.length });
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
  // So a hard fruit has much subtler typos, not just harder lines.
  const typosOf = (from: number, to: number) =>
    mean(typing.filter((s) => s.rating >= from && s.rating <= to).map((s) => s.typos));
  expect(typosOf(3.5, 5)).toBeGreaterThan(typosOf(1, 2.4) + 1);
});

it(
  "makes a daily climb longer, with a hard fruit in many of them",
  { timeout: 60_000 },
  async () => {
    const tracks = [{ id: "open-window", cues: await parseSubtitles(srt, "srt") }];
    const games = 10;
    let plums = 0;
    for (let seed = 1; seed <= games; seed++) {
      const planter = await createPlanter(tracks, english, { seed });
      const climb = planter.segments({ scenes: CLIMB_SCENES });
      const lines = climb.flatMap(({ passed = [], lines }) => [...passed, ...lines]);
      expect(lines).toHaveLength(40);
      expect(climb.length).toBeGreaterThanOrEqual(7);
      // So many still have to fit across the top of a phone.
      expect(climb.length).toBeLessThanOrEqual(12);
      const fruit = new Set(climb.map((s) => levelOf(s.rating)));
      expect(fruit.size, `seed ${seed}`).toBeGreaterThanOrEqual(4);
      if (fruit.has(5)) plums++;
    }
    expect(plums).toBeGreaterThanOrEqual(games * 0.4);
  },
);

it("rates a segment by its typos, and a little by its words, pace and length", async () => {
  const setup = await loadPack(english);
  const paced = (seconds: number, typo: number, ...lines: string[]) =>
    rateSegment(
      setup,
      lines.map((original, i) => ({
        ...{ original, start: i * seconds, end: (i + 1) * seconds },
        typos: [{ start: 0, end: 1, difficulty: typo }],
      })),
    );
  const rate = (typo: number, ...lines: string[]) => paced(3, typo, ...lines);
  const plain = ["I went to the house with him.", "We had some good food there."];
  const rare = ["The melancholy sexton exhumed", "a verdigris reliquary."];
  const long = rate(1.5, ...plain, "Then they all came back again.", "It was a very good day.");
  expect(levelOf(long)).toBe(1);
  // Rare words and fast speech make it harder, but never by a whole fruit: with easy typos it is
  // an easy segment.
  for (const other of [rate(1.5, ...rare), paced(1.5, 1.5, ...plain)]) {
    expect(other).toBeGreaterThan(long);
    expect(other).toBeLessThan(long + 1);
  }
  expect(rate(3, ...plain)).toBeGreaterThan(long + 1);
  const longer = rate(3, ...plain, ...plain, ...plain);
  expect(longer).toBeGreaterThan(rate(3, ...plain));
  expect(longer).toBeLessThan(rate(3, ...plain) + 1);
});
