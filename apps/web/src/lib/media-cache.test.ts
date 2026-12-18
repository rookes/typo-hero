import { describe, expect, it } from "vitest";
import { appMediaUrl } from "./media-cache";

const page = "https://example.org/typo-hero/";

describe("appMediaUrl", () => {
  it("keeps media that ships with the app", () => {
    expect(appMediaUrl({ kind: "url", url: "./assets/story-1a2b.mp3", type: "audio" }, page)).toBe(
      "https://example.org/typo-hero/assets/story-1a2b.mp3",
    );
  });

  it("never keeps the player's own files", () => {
    const own = "blob:https://example.org/0b6a54c2-2f0e-4a51-9d6e-3f4f6f0c1d2e";
    expect(appMediaUrl({ kind: "url", url: own, type: "video" }, page)).toBeNull();
  });

  it("leaves media from other sites alone", () => {
    expect(
      appMediaUrl({ kind: "url", url: "https://media.example.com/a.mp3", type: "audio" }, page),
    ).toBeNull();
  });

  it("has nothing to keep when there is no media", () => {
    expect(appMediaUrl({ kind: "none" }, page)).toBeNull();
  });
});
