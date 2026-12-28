// The fruit in a game of Proof, on a real story: players are to collect every kind in time, so
// each game has to hold several, and every kind has to come up often enough.
import { readFileSync } from "node:fs";
import { createPlanter, type Level, levelOf, parseSubtitles } from "@typo-hero/core";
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
  let kinds = 0;
  for (let seed = 1; seed <= games; seed++) {
    const segments = (await createPlanter(tracks, english, { seed })).segments();
    const fruit = new Set(segments.map((s) => levelOf(s.rating)));
    expect(fruit.size, `seed ${seed}`).toBeGreaterThanOrEqual(3);
    kinds += fruit.size;
    for (const level of fruit) held.set(level, (held.get(level) ?? 0) + 1);
    for (const { lines } of segments) expect(lines.length).toBeLessThanOrEqual(5);
  }
  expect(kinds / games).toBeGreaterThanOrEqual(3.75);
  for (const level of [1, 2, 3, 4, 5] as const)
    expect(held.get(level) ?? 0, `fruit ${level}`).toBeGreaterThanOrEqual(games / 4);
});
