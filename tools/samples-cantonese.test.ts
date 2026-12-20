// The Cantonese samples are what Cantonese players see first, so the Cantonese pack must find
// plenty of typos to plant in them, with no house style and under CantoCaptions.
import { readdirSync, readFileSync } from "node:fs";
import { candidates, createRandom, loadPack, parseSubtitles, prepareTrack } from "@typo-hero/core";
import cantonese, { cantoCaptions } from "@typo-hero/pack-cantonese";
import { describe, expect, it } from "vitest";

const folder = new URL("../packages/library-cantocaptions-samples/media/", import.meta.url);

describe("the Cantonese samples with the Cantonese pack", () => {
  it("can plant a typo in nearly every line", { timeout: 120_000 }, async () => {
    for (const standard of [null, cantoCaptions]) {
      const setup = await loadPack(cantonese, { standard });
      // Every fourth story, which is plenty and keeps the test quick.
      const files = readdirSync(folder).filter((f, i) => f.endsWith(".srt") && i % 4 === 0);
      for (const file of files) {
        const cues = await parseSubtitles(readFileSync(new URL(file, folder), "utf8"), "srt");
        const ctx = prepareTrack(setup, cues);
        const rng = createRandom(1);
        const planted = cues.filter((cue) => candidates(cue, ctx, rng).length > 0);
        expect(planted.length / cues.length, file).toBeGreaterThan(0.9);
      }
    }
  });
});
