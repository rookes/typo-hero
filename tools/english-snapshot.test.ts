// The English typos for fixed seeds, kept in a file. Changes to the core made for other
// languages must leave English exactly as it was: if this test fails, either the change
// altered English by mistake, or it was meant to, and the snapshot is updated on purpose
// (`npx vitest run tools/english-snapshot.test.ts -u`).
import { readFileSync } from "node:fs";
import { buildSession, createPlanter, type Edit, parseSubtitles } from "@typo-hero/core";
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
    for (const level of [1, 3, 5] as const) {
      for (const standard of [null, americanSpelling]) {
        const session = await buildSession(tracks, english, {
          level,
          clips: 5,
          seed: 1000 + level,
          standard,
        });
        out[`clips L${level} ${standard?.id ?? "none"}`] = session.clips.map((c) => ({
          track: c.track,
          rate: c.rate,
          pauses: c.lines.flatMap((l, k) => (l.pause ? [`${k}: ${l.pause}s`] : [])),
          lines: c.lines.filter((l) => l.edit).map((l) => `${l.index}: ${brief(l.edit)}`),
        }));
      }
      const planter = await createPlanter(tracks, english, { seed: 2000 + level });
      out[`run L${level}`] = planter
        .run({ level })
        .map(
          (l) =>
            `${l.track}#${l.index} L${l.level} ×${l.rate} +${l.pause}s: ${l.typos.map(brief).join(" | ")}`,
        );
      out[`page L${level}`] = planter
        .page(level)
        .map((l) => `${l.track}#${l.index}: ${l.typos.map(brief).join(" | ")}`);
    }
    await expect(JSON.stringify(out, null, 1)).toMatchFileSnapshot(
      "./fixtures/english-snapshot.json",
    );
  });
});
