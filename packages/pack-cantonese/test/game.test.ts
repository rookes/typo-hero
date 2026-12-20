// The Cantonese game pack and the CantoCaptions standard.
import {
  applyEdit,
  candidates,
  checkRule,
  createRandom,
  loadPack,
  prepareTrack,
  type Standard,
} from "@typo-hero/core";
import { beforeAll, describe, expect, it } from "vitest";
import cantonese, { cantoCaptions, standards } from "../src/index";

let setup: Awaited<ReturnType<typeof loadPack>>;
let styled: Awaited<ReturnType<typeof loadPack>>;
beforeAll(async () => {
  setup = await loadPack(cantonese);
  styled = await loadPack(cantonese, { standard: cantoCaptions });
});

/** Every line the pack could show for `text`, by one rule or all, under the standard or none. */
const shown = (text: string, rule?: string, standard: Standard | null = null) => {
  const ctx = prepareTrack(standard ? styled : setup, []);
  const rules = rule ? cantonese.rules.filter((r) => r.id === rule) : undefined;
  return candidates({ text, start: 0, end: 3 }, ctx, createRandom(1), { rules }).map((e) =>
    applyEdit(text, e),
  );
};

describe("the Cantonese pack", () => {
  it("every rule does what its examples say", () => {
    const ctx = prepareTrack(setup, []);
    for (const rule of cantonese.rules) expect(checkRule(rule, ctx), rule.id).toEqual([]);
  });

  it("is found by the app and tools as a pack", () => {
    expect(cantonese.language.id).toBe("cantonese");
    expect(standards.map((s) => s.id)).toEqual(["cantocaptions"]);
  });

  it("never drops or adds a word inside a dictionary word", () => {
    expect(shown("先生", "dropped-word")).toEqual([]);
    expect(shown("我哋", "doubled-word")).toEqual([]);
  });
});

describe("the CantoCaptions standard", () => {
  const view = () => styled.standard;

  it("prefers the Hong Kong forms of characters, inside any word", () => {
    expect(view().rejects("小說")).toBe(true);
    expect(view().rejects("小説")).toBe(false);
    expect(view().same("佢講小說", "佢講小説")).toBe(false);
    expect(setup.standard.same("佢講小說", "佢講小説")).toBe(true);
  });

  it("chooses among the forms of words it lists", () => {
    expect(view().rejects("宜家")).toBe(true);
    expect(view().rejects("而家")).toBe(false);
    expect(view().rejects("俾")).toBe(true);
    expect(view().corrects("俾", "畀")).toBe(true);
    expect(view().rejects("我地")).toBe(true);
  });

  it("gives each tone of a particle its own character", () => {
    expect(setup.standard.same("好啦", "好喇")).toBe(true);
    expect(view().same("好啦", "好喇")).toBe(false);
  });

  it("plays Simplified lines as Traditional", () => {
    expect(view().scripts).toEqual(["hant"]);
    expect(view().rejects("说话")).toBe(true);
  });

  it("is what the house-style kind plants", () => {
    expect(shown("我哋而家去", "other-word", cantoCaptions)).toContain("我哋宜家去");
    expect(shown("佢講小説", "other-character", cantoCaptions)).toContain("佢講小說");
    expect(shown("好啦", "other-character", cantoCaptions)).toContain("好喇");
    // With no standard, every form is right.
    expect(shown("我哋而家去", "other-word")).toEqual([]);
  });
});
