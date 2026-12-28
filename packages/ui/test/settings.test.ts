import { describe, expect, it } from "vitest";
import {
  DEFAULTS,
  hasDifficulty,
  loadSettings,
  MODES,
  modesFor,
  saveSettings,
  upgrade,
  withDifficulty,
  withReadingSpeed,
  withStandard,
} from "../src/lib/settings";

/** A stand-in for local storage. */
function memory(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    data,
  };
}

describe("the modes offered", () => {
  it("hold Last Word only where there is a particle chart, and fall back without it", () => {
    expect(modesFor(true, "last-word").mode).toBe("last-word");
    expect(modesFor(true, "hunt").offered).toContain("last-word");
    expect(modesFor(false, "last-word")).toEqual({
      offered: ["proof", "rush", "hunt", "clips"],
      mode: "proof",
    });
  });
});

describe("difficulty", () => {
  it("is for the modes that have it: Proof is the same for everyone", () => {
    expect(MODES.filter(hasDifficulty)).toEqual(["rush", "hunt", "clips"]);
  });
});

describe("settings", () => {
  it("start from the defaults", () => {
    expect(loadSettings(memory())).toEqual(DEFAULTS);
    expect(loadSettings(null)).toEqual(DEFAULTS);
  });

  it("are remembered", () => {
    const store = memory();
    saveSettings(
      {
        version: 5,
        mode: "rush",
        clips: 10,
        difficulties: { english: "hard" },
        paces: { english: 0.25 },
        standards: { english: "english-us" },
      },
      store,
    );
    expect(loadSettings(store)).toEqual({
      version: 5,
      mode: "rush",
      clips: 10,
      difficulties: { english: "hard" },
      paces: { english: 0.25 },
      standards: { english: "english-us" },
    });
  });

  it("keep what still makes sense from older or damaged settings", () => {
    expect(upgrade({ level: 2, clips: 3, standards: {}, language: "cantonese" })).toEqual({
      version: 5,
      mode: "proof",
      clips: 3,
      difficulties: {},
      paces: {},
      standards: {},
      language: "cantonese",
    });
    expect(
      upgrade({ mode: "drill", level: 3, clips: 7, standards: { english: 5, french: null } }),
    ).toEqual({
      version: 5,
      mode: "proof",
      clips: DEFAULTS.clips,
      difficulties: {},
      paces: {},
      standards: { french: null },
    });
    expect(loadSettings(memory({ "typo-hero:settings": "{not json" }))).toEqual(DEFAULTS);
  });

  it("start over on the new defaults once, keeping real choices", () => {
    // Version 1 saved its defaults as choices: Clips, and no standard.
    expect(
      upgrade({
        version: 1,
        mode: "clips",
        level: 3,
        clips: 10,
        standards: { cantonese: null, english: "english-us" },
        language: "cantonese",
      }),
    ).toEqual({
      version: 5,
      mode: "proof",
      clips: 10,
      difficulties: {},
      paces: {},
      standards: { english: "english-us" },
      language: "cantonese",
    });
    // From version 2 on, a mode and a choice of no standard are kept.
    expect(upgrade({ version: 2, mode: "clips", standards: { cantonese: null } })).toMatchObject({
      mode: "clips",
      standards: { cantonese: null },
    });
    // Rush was the default until version 5, so it moves on to Proof once. Chosen since, it stays.
    const before = { version: 4, mode: "rush", difficulties: { english: "hard" } };
    expect(upgrade(before)).toMatchObject({ mode: "proof", difficulties: { english: "hard" } });
    expect(upgrade({ ...before, version: 5 })).toMatchObject({ mode: "rush" });
    expect(upgrade({ ...before, mode: "hunt" })).toMatchObject({ mode: "hunt" });
  });

  it("keep a difficulty for each language, and drop one that is gone", () => {
    const difficulties = { english: "hard", cantonese: "expert", french: 3 };
    expect(upgrade({ version: 4, difficulties }).difficulties).toEqual({ english: "hard" });
    // A level chosen before version 3 was a fruit, not a difficulty: the trial is offered.
    expect(upgrade({ version: 2, mode: "hunt", level: 4 })).toMatchObject({
      mode: "hunt",
      difficulties: {},
    });
  });

  it("turn version 3's four difficulties into the nearest of the three", () => {
    const difficulties = { a: "easy", b: "normal", c: "hard", d: "hard", e: "expert", f: "plum" };
    const now = upgrade({ version: 3, difficulties, paces: { b: -0.25, d: 1 } });
    expect(now.difficulties).toEqual({
      a: "easy",
      b: "normal",
      c: "normal",
      d: "normal",
      e: "hard",
    });
    // Hard was Normal's pauses at a faster speed, unless the player had set their own.
    expect(now.paces).toEqual({ b: -0.25, c: 0.5, d: 1 });
    // Saved again, they stay as they are.
    expect(upgrade(now)).toEqual(now);
  });

  it("keep a reading speed for each language, until a difficulty is chosen", () => {
    const paces = { english: -0.25, cantonese: 0.3, french: "fast" };
    expect(upgrade({ version: 4, paces }).paces).toEqual({ english: -0.25 });
    const chosen = withDifficulty(
      { ...DEFAULTS, paces: { english: -0.25, cantonese: 1 } },
      "english",
      "hard",
    );
    expect(chosen.difficulties).toEqual({ english: "hard" });
    expect(chosen.paces).toEqual({ cantonese: 1 });
  });

  it("change one language's reading speed or house style, and leave the others", () => {
    const start = { ...DEFAULTS, paces: { cantonese: 1 }, standards: { cantonese: null } } as const;
    expect(withReadingSpeed(start, "english", 0.5).paces).toEqual({ cantonese: 1, english: 0.5 });
    expect(withStandard(start, "english", "en-GB").standards).toEqual({
      cantonese: null,
      english: "en-GB",
    });
    expect(withStandard(start, "english", null).standards.english).toBeNull();
  });

  it("carry on quietly when storage refuses them", () => {
    const refusing = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("full");
      },
    };
    expect(loadSettings(refusing)).toEqual(DEFAULTS);
    expect(() => saveSettings(DEFAULTS, refusing)).not.toThrow();
  });
});
