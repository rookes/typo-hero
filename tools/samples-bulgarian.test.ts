// The Bulgarian samples are what Bulgarian players see first, so the Bulgarian pack must find
// plenty of typos to plant in them, with no house style and under Netflix's.
import { readdirSync, readFileSync } from "node:fs";
import { candidates, createRandom, loadPack, parseSubtitles, prepareTrack } from "@typo-hero/core";
import bulgarian, { netflixBulgarian } from "@typo-hero/pack-bulgarian";
import { describe, expect, it } from "vitest";

const folder = new URL("../packages/library-bulgarian-samples/media/", import.meta.url);

describe("the Bulgarian samples with the Bulgarian pack", () => {
  it("can plant a typo in nearly every line", { timeout: 120_000 }, async () => {
    for (const standard of [null, netflixBulgarian]) {
      const setup = await loadPack(bulgarian, { standard });
      for (const file of readdirSync(folder).filter((f) => f.endsWith(".srt"))) {
        const cues = await parseSubtitles(readFileSync(new URL(file, folder), "utf8"), "srt");
        const ctx = prepareTrack(setup, cues);
        const rng = createRandom(1);
        const planted = cues.filter((cue) => candidates(cue, ctx, rng).length > 0);
        expect(planted.length / cues.length, file).toBeGreaterThan(0.9);
      }
    }
  });
});
