import { describe, expect, it } from "vitest";
import english from "@typo-hero/pack-english";
import { levelNote } from "./levels";

describe("levelNote", () => {
  it("uses the pack's note for a level", () => {
    expect(levelNote(1, english)).toBe("Clear slips, like swapped or doubled letters.");
  });

  it("falls back to the app's general note", () => {
    expect(levelNote(1, { ...english, levelNotes: undefined })).toBe("The clearest typos.");
    expect(levelNote(3)).toBe("Typos that pass a quick glance.");
  });
});
