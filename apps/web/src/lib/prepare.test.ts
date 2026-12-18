import { defineGamePack, defineLanguage } from "@typo-hero/core";
import english from "@typo-hero/pack-english";
import { describe, expect, it } from "vitest";
import { ownPackFor } from "./prepare";

const cantonese = defineGamePack({
  ...english,
  id: "cantonese",
  name: "Cantonese",
  language: defineLanguage({
    ...english.language,
    id: "cantonese",
    name: "Cantonese",
    code: "yue",
  }),
});

describe("ownPackFor", () => {
  it("plays the player's own files with the language they chose", () => {
    expect(ownPackFor("cantonese", [english, cantonese])).toBe(cantonese);
  });

  it("uses the first pack until they choose, or when their choice is gone", () => {
    expect(ownPackFor(undefined, [english, cantonese])).toBe(english);
    expect(ownPackFor("cantonese", [english])).toBe(english);
    expect(ownPackFor(undefined, [])).toBeNull();
  });
});
