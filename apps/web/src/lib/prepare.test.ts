import { API_VERSION, defineGamePack, defineLanguage, defineLibrary } from "@typo-hero/core";
import english from "@typo-hero/pack-english";
import { describe, expect, it } from "vitest";
import { chosenPack, languagePacks, librariesFor, needsConnection, showsPicture } from "./prepare";

const cantonese = defineGamePack({
  ...english,
  id: "cantonese",
  name: "Cantonese",
  language: defineLanguage({
    ...english.language,
    id: "cantonese",
    name: "Cantonese",
    code: "yue-Hant-HK",
  }),
});

describe("the languages offered", () => {
  const samples = (language: string) =>
    defineLibrary({
      apiVersion: API_VERSION,
      id: `samples-${language}`,
      name: "Samples",
      language,
      credits: [],
      tracks: async () => [],
    });

  it("are the packs with samples, in the order they are listed", () => {
    const both = [samples("yue-Hant-HK"), samples("en")];
    expect(languagePacks([english, cantonese], both)).toEqual([english, cantonese]);
    expect(languagePacks([english, cantonese], [samples("en")])).toEqual([english]);
    // With no samples at all, every pack, for the player's own files.
    expect(languagePacks([english, cantonese], [])).toEqual([english, cantonese]);
    expect(librariesFor(cantonese, [english, cantonese], both)).toEqual([both[0]]);
  });

  it("start from the one the player chose, or the first", () => {
    expect(chosenPack("cantonese", [english, cantonese])).toBe(cantonese);
    expect(chosenPack(undefined, [english, cantonese])).toBe(english);
    expect(chosenPack("cantonese", [english])).toBe(english);
    expect(chosenPack(undefined, [])).toBeNull();
  });
});

describe("media", () => {
  it("shows a picture for videos and video sites, and needs a connection for sites", () => {
    expect(showsPicture({ kind: "hosted", site: "youtube", id: "x" })).toBe(true);
    expect(showsPicture({ kind: "url", url: "a.mp4", type: "video" })).toBe(true);
    expect(showsPicture({ kind: "url", url: "a.mp3", type: "audio" })).toBe(false);
    expect(needsConnection({ kind: "hosted", site: "youtube", id: "x" })).toBe(true);
    expect(needsConnection({ kind: "url", url: "a.mp3", type: "audio" })).toBe(false);
  });
});
