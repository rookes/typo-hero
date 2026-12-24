import { describe, expect, it } from "vitest";
import { DEFAULTS, loadSettings, saveSettings, upgrade } from "./settings";

/** A stand-in for local storage. */
function memory(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    data,
  };
}

describe("settings", () => {
  it("start from the defaults", () => {
    expect(loadSettings(memory())).toEqual(DEFAULTS);
    expect(loadSettings(null)).toEqual(DEFAULTS);
  });

  it("are remembered", () => {
    const store = memory();
    saveSettings(
      {
        version: 3,
        mode: "rush",
        clips: 10,
        difficulties: { english: "hard" },
        standards: { english: "english-us" },
      },
      store,
    );
    expect(loadSettings(store)).toEqual({
      version: 3,
      mode: "rush",
      clips: 10,
      difficulties: { english: "hard" },
      standards: { english: "english-us" },
    });
  });

  it("keep what still makes sense from older or damaged settings", () => {
    expect(upgrade({ level: 2, clips: 3, standards: {}, language: "cantonese" })).toEqual({
      version: 3,
      mode: "rush",
      clips: 3,
      difficulties: {},
      standards: {},
      language: "cantonese",
    });
    expect(
      upgrade({ mode: "drill", level: 3, clips: 7, standards: { english: 5, french: null } }),
    ).toEqual({
      version: 3,
      mode: "rush",
      clips: DEFAULTS.clips,
      difficulties: {},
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
      version: 3,
      mode: "rush",
      clips: 10,
      difficulties: {},
      standards: { english: "english-us" },
      language: "cantonese",
    });
    // From version 2 on, a mode and a choice of no standard are kept.
    expect(upgrade({ version: 2, mode: "clips", standards: { cantonese: null } })).toMatchObject({
      mode: "clips",
      standards: { cantonese: null },
    });
  });

  it("keep a difficulty for each language, and drop one that is gone", () => {
    const difficulties = { english: "expert", cantonese: "plum", french: 3 };
    expect(upgrade({ version: 3, difficulties }).difficulties).toEqual({ english: "expert" });
    // A level chosen before version 3 was a fruit, not a difficulty: the trial is offered.
    expect(upgrade({ version: 2, mode: "hunt", level: 4 })).toMatchObject({
      mode: "hunt",
      difficulties: {},
    });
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
