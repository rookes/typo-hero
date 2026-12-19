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
      { version: 1, mode: "rush", level: 4, clips: 10, standards: { english: "english-us" } },
      store,
    );
    expect(loadSettings(store)).toEqual({
      version: 1,
      mode: "rush",
      level: 4,
      clips: 10,
      standards: { english: "english-us" },
    });
  });

  it("keep what still makes sense from older or damaged settings", () => {
    expect(upgrade({ level: 2, clips: 3, standards: {}, ownLanguage: "cantonese" })).toEqual({
      version: 1,
      mode: "clips",
      level: 2,
      clips: 3,
      standards: {},
      ownLanguage: "cantonese",
    });
    expect(
      upgrade({ mode: "drill", level: 3, clips: 7, standards: { english: 5, french: null } }),
    ).toEqual({
      version: 1,
      mode: "clips",
      level: 3,
      clips: DEFAULTS.clips,
      standards: { french: null },
    });
    expect(loadSettings(memory({ "typo-hero:settings": "{not json" }))).toEqual(DEFAULTS);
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
