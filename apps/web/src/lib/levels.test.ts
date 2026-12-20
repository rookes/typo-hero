import { describe, expect, it } from "vitest";
import english from "@typo-hero/pack-english";
import { levelNote } from "./levels";

describe("levelNote", () => {
  it("gives each level a short feel, not a list of typo kinds", () => {
    expect(levelNote(1)).toBe("Taking it easy");
    expect(levelNote(5)).toBe("Blink and it's gone");
    // The packs leave it to the app, since reading speed matters as much as the typos.
    expect(levelNote(3, english)).toBe("Keeping up");
  });

  it("uses a pack's own note when it has one", () => {
    expect(levelNote(2, { ...english, levelNotes: ["a", "b", "Mine", "d", "e"] })).toBe("b");
  });
});
