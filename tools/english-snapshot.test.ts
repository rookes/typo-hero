// The English typos for fixed seeds, kept in a file. Changes to the core made for other
// languages must leave English exactly as it was: if this test fails, either the change
// altered English by mistake, or it was meant to, and the snapshot is updated on purpose
// (`npx vitest run tools/english-snapshot.test.ts -u`).
import { readFileSync } from "node:fs";
import {
  buildSession,
  createPlanter,
  DIFFICULTIES,
  type Edit,
  parseSubtitles,
  sectionsOf,
} from "@typo-hero/core";
import english, { americanSpelling } from "@typo-hero/pack-english";
import { describe, expect, it } from "vitest";

const srt = (id: string) =>
  readFileSync(
    new URL(`../packages/library-english-samples/media/${id}.srt`, import.meta.url),
    "utf8",
  );

const brief = (e: Edit | null) =>
  e && `${e.start}-${e.end} ${JSON.stringify(e.replacement)} ${e.rule} ${e.difficulty}`;

describe("English typos for fixed seeds", () => {
  it("stay the same", { timeout: 120_000 }, async () => {
    const tracks = await Promise.all(
      ["open-window", "gift-of-the-magi"].map(async (id) => ({
        id,
        cues: await parseSubtitles(srt(id), "srt"),
      })),
    );
    const out: Record<string, unknown> = {};
    for (const [i, difficulty] of DIFFICULTIES.entries()) {
      for (const standard of [null, americanSpelling]) {
        const session = await buildSession(tracks, english, {
          difficulty,
          clips: 5,
          seed: 1000 + i,
          standard,
        });
        out[`clips ${difficulty.id} ${standard?.id ?? "none"}`] = session.clips.map((c) => ({
          track: c.track,
          rate: c.rate,
          pauses: c.lines.flatMap((l, k) => (l.pause ? [`${k}: ${l.pause}s`] : [])),
          lines: c.lines.filter((l) => l.edit).map((l) => `${l.index}: ${brief(l.edit)}`),
        }));
      }
      const planter = await createPlanter(tracks, english, { seed: 2000 + i });
      out[`run ${difficulty.id}`] = planter
        .run(sectionsOf(difficulty.stages, difficulty.load))
        .map(
          (l) =>
            `${l.track}#${l.index} S${l.section + 1} ×${l.rate} +${l.pause}s: ${l.typos.map(brief).join(" | ")}`,
        );
      out[`page ${difficulty.id}`] = planter
        .page(difficulty.stages[2]!)
        .map((l) => `${l.track}#${l.index}: ${l.typos.map(brief).join(" | ")}`);
    }
    await expect(JSON.stringify(out, null, 1)).toMatchFileSnapshot(
      "./fixtures/english-snapshot.json",
    );
  });
});
