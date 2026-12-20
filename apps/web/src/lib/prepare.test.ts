import {
  API_VERSION,
  defineGamePack,
  defineLanguage,
  defineLibrary,
  defineStandard,
} from "@typo-hero/core";
import english from "@typo-hero/pack-english";
import { describe, expect, it } from "vitest";
import {
  chosenPack,
  defaultStandardFor,
  languagePacks,
  librariesFor,
  needsConnection,
  showsPicture,
  startingStandard,
} from "./prepare";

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

describe("the standard to start on", () => {
  const style = (id: string, byDefault = false) =>
    defineStandard({
      apiVersion: API_VERSION,
      id,
      name: id,
      language: "cantonese",
      about: "A style.",
      ...(byDefault && { byDefault }),
    });
  const [main, other] = [style("main", true), style("other")];
  const list = [other, main, { ...main, id: "english-us", language: "english", byDefault: false }];

  it("is the language's default until the player chooses", () => {
    expect(defaultStandardFor(cantonese, list)).toBe(main);
    expect(defaultStandardFor(english, list)).toBeNull();
    expect(startingStandard(cantonese, undefined, list)).toBe(main);
  });

  it("is what they chose, including none", () => {
    expect(startingStandard(cantonese, "other", list)).toBe(other);
    expect(startingStandard(cantonese, null, list)).toBeNull();
    // A choice that has gone starts over on the default.
    expect(startingStandard(cantonese, "gone", list)).toBe(main);
  });
});
