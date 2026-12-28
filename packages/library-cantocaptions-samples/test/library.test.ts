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

  it("names the characters, as the subtitles write them", async () => {
    const tracks = await cantoCaptionsSamples.tracks();
    const all = (await Promise.all(tracks.map((t) => t.subtitles()))).join("\n");
    for (const track of tracks) expect(track.names).toEqual(data.names);
    for (const name of data.names) expect(all, name).toContain(name);
  });

  it("links each line to its place in CantoCaptions' own file", async () => {
    for (const track of await cantoCaptionsSamples.tracks()) {
      // Before the subtitles load, there is only the file to point to.
      expect(track.subtitleLink!(0)).toMatch(/\.srt$/);
      const text = await track.subtitles();
      const cues = await parseSubtitles(text, "srt");
      const lines = cues.map((c) => /#L(\d+)-L(\d+)$/.exec(track.subtitleLink!(c.start) ?? ""));
      lines.forEach((range, i) => {
        expect(range, `${track.id}: ${cues[i]!.text}`).toBeTruthy();
        const [from, to] = [Number(range![1]), Number(range![2])];
        // The time, then each row of the text.
        expect(to - from, track.id).toBeGreaterThanOrEqual(cues[i]!.text.split("\n").length);
        if (i) expect(from, track.id).toBeGreaterThan(Number(lines[i - 1]![2]));
      });
    }
    // Line 122 of this file is the time of its first story's first line, then come two rows.
    const story = (await cantoCaptionsSamples.tracks()).find((t) => t.id === "doraemon-519")!;
    const [first] = await parseSubtitles(await story.subtitles(), "srt");
    expect(story.subtitleLink!(first!.start)).toBe(
      "https://github.com/notHulK11/CantoCaptions/blob/main/Subtitles/Series/Dubbed/Doraemon%20--%20%E5%A4%9A%E5%95%A6A%E5%A4%A2/Doraemon.E519-520.cht.yue.srt#L122-L124",
    );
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
