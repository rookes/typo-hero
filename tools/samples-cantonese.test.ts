// The Cantonese samples are what Cantonese players see first, so the Cantonese pack must find
// plenty of typos to plant in them, with no house style and under CantoCaptions.
import { readdirSync, readFileSync } from "node:fs";
import {
  buildLastWord,
  candidates,
  createRandom,
  findEndings,
  loadPack,
  matchParticles,
  parseSubtitles,
  prepareTrack,
  respellLine,
  standardRules,
} from "@typo-hero/core";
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

describe("the Cantonese samples in Last Word", () => {
  it("give every story varied rounds, with endings a player can type", async () => {
    const chart = (await standardRules(cantoCaptions)).particles!;
    const breaks = cantonese.language.clauseBreaks!;
    for (const file of readdirSync(folder).filter((f) => f.endsWith(".srt"))) {
      const read = await parseSubtitles(readFileSync(new URL(file, folder), "utf8"), "srt");
      const cues = read.map((c) => ({ ...c, text: respellLine(c.text, chart, breaks) }));
      const endings = cues.flatMap((c) => findEndings(c.text, chart, breaks));
      expect(new Set(endings.map((e) => e.text)).size, file).toBeGreaterThanOrEqual(12);
      for (const { text, particles } of endings) {
        // 下 ends many lines (睇下), but it is a particle only in 下哇.
        expect(text.replace("下哇", ""), file).not.toContain("下");
        const typed = particles.map((p) => {
          const { syllable, tone } = chart.particles.find((x) => x.text === p)!;
          return syllable + tone;
        });
        const found = matchParticles(typed.join(" "), chart).map((p) => p.join(""));
        expect(found, `${file}: ${typed.join(" ")}`).toContain(text);
        // With no tones, it is still among the first choices, which are all the app shows.
        const bare = typed.join("").replace(/\d/g, "");
        const first = matchParticles(bare, chart).slice(0, 12);
        expect(
          first.map((p) => p.join("")),
          `${file}: ${bare}`,
        ).toContain(text);
      }
      const round = buildLastWord(cues, chart, { rng: createRandom(12345), breaks });
      expect(round, file).toHaveLength(10);
      const kinds = new Set(round.flatMap((l) => l.endings.flatMap((e) => e.particles)));
      expect(kinds.size, file).toBeGreaterThanOrEqual(6);
    }
  });
});
