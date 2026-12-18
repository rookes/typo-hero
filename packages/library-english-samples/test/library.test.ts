/// <reference types="node" />
// The tests read the media files from disk, so they use Node; the library itself does not.
import { readFile, stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { parseSubtitles } from "@typo-hero/core";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import englishSamples from "../src/index";

// In the app, subtitles load with fetch. Node's fetch cannot read files, so read them here.
beforeAll(() => {
  vi.stubGlobal("fetch", async (url: string) => new Response(await readFile(fileURLToPath(url))));
});
afterAll(() => vi.unstubAllGlobals());

/** The audio's length in seconds, from its size: the files are 48 kbps throughout. */
const seconds = async (url: string) => ((await stat(fileURLToPath(url))).size * 8) / 48_000;

describe("the English sample library", () => {
  it("lists its stories, each crediting its author, reader and text", async () => {
    const tracks = await englishSamples.tracks();
    expect(tracks.map((t) => t.id)).toEqual(["open-window", "gift-of-the-magi"]);
    for (const track of tracks) {
      expect(track.media).toMatchObject({ kind: "url", type: "audio" });
      expect(track.credits?.map((c) => c.role)).toEqual(["Written by", "Read by", "Text from"]);
    }
  });

  it("has subtitles that fit the screen and the recording", async () => {
    for (const track of await englishSamples.tracks()) {
      const cues = await parseSubtitles(await track.subtitles(), track.subtitleFormat);
      expect(cues.length, track.id).toBeGreaterThan(150);
      const length = await seconds((track.media as { url: string }).url);
      let previousEnd = 0;
      for (const cue of cues) {
        expect(cue.text.length, cue.text).toBeLessThanOrEqual(42);
        expect(cue.start, cue.text).toBeGreaterThanOrEqual(previousEnd - 0.001);
        expect(cue.end - cue.start, cue.text).toBeGreaterThanOrEqual(0.5);
        expect(cue.end - cue.start, cue.text).toBeLessThanOrEqual(7);
        previousEnd = cue.end;
      }
      // The last line ends just before the audio does: the closing words were trimmed off.
      expect(length - previousEnd, track.id).toBeGreaterThan(0.5);
      expect(length - previousEnd, track.id).toBeLessThan(3);
    }
  });
});
