/// <reference types="node" />
// The tests read the subtitle files from disk, so they use Node; the library itself does not.
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { parseSubtitles } from "@typo-hero/core";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import cantoCaptionsSamples from "../src/index";
import data from "../samples.json";

// In the app, subtitles load with fetch. Node's fetch cannot read files, so read them here.
beforeAll(() => {
  vi.stubGlobal("fetch", async (url: string) => new Response(await readFile(fileURLToPath(url))));
});
afterAll(() => vi.unstubAllGlobals());

describe("the Cantonese sample library", () => {
  it("lists a track a story, each a YouTube video credited to CantoCaptions", async () => {
    const tracks = await cantoCaptionsSamples.tracks();
    expect(tracks).toHaveLength(data.videos.flatMap((v) => v.stories).length);
    expect(new Set(tracks.map((t) => t.id)).size).toBe(tracks.length);
    for (const track of tracks) {
      expect(track.media).toMatchObject({ kind: "hosted", site: "youtube" });
      expect(track.byline).toMatch(/^多啦A夢 第\d+集$/);
      expect(track.credits?.map((c) => c.name)).toContain("CantoCaptions");
    }
  });

  it("has subtitles in order, within their video, without title cards or the theme song", async () => {
    for (const video of data.videos) {
      const tracks = (await cantoCaptionsSamples.tracks()).filter(
        (t) => t.media.kind === "hosted" && t.media.id === video.youtube,
      );
      let previousEnd = 0;
      for (const track of tracks) {
        const cues = await parseSubtitles(await track.subtitles(), track.subtitleFormat);
        expect(cues.length, track.id).toBeGreaterThan(100);
        expect(cues[0]!.start, track.id).toBeGreaterThanOrEqual(previousEnd);
        // The title card itself is left out.
        expect(cues[0]!.text.replace(/^[［[「]|[］\]」]$/g, ""), track.id).not.toBe(track.title);
        for (const cue of cues) {
          expect(cue.text, track.id).not.toMatch(/sha la la/);
          expect(cue.end, cue.text).toBeGreaterThan(cue.start);
          expect(cue.end, cue.text).toBeLessThan(video.seconds);
        }
        previousEnd = cues.at(-1)!.end;
      }
    }
  });
});
