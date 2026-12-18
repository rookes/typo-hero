// The sample library is what new players see first, so the English pack must find plenty of
// typos to plant in it.
import { readFileSync } from "node:fs";
import { candidates, createRandom, loadPack, parseSubtitles, prepareTrack } from "@typo-hero/core";
import english from "@typo-hero/pack-english";
import { describe, expect, it } from "vitest";

const samples = ["open-window", "gift-of-the-magi"];
const srt = (id: string) =>
  readFileSync(
    new URL(`../packages/library-english-samples/media/${id}.srt`, import.meta.url),
    "utf8",
  );

describe("the English samples with the English pack", () => {
  it("can plant a typo in nearly every line", { timeout: 60_000 }, async () => {
    const setup = await loadPack(english);
    for (const id of samples) {
      const cues = await parseSubtitles(srt(id), "srt");
      const ctx = prepareTrack(setup, cues);
      const rng = createRandom(1);
      const planted = cues.filter((cue) => candidates(cue, ctx, rng).length > 0);
      expect(planted.length / cues.length, id).toBeGreaterThan(0.95);
    }
  });
});
