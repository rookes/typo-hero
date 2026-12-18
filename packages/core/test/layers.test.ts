import { describe, expect, it } from "vitest";
import {
  API_VERSION,
  applyEdit,
  candidates,
  createLexicon,
  createMeasures,
  createRandom,
  defineGamePack,
  defineLanguage,
  defineMeasure,
  defineStandard,
  editDistance,
  judgeEdit,
  loadPack,
  prepareTrack,
  R,
  rarityMeasure,
  readLine,
  segmentWords,
  setupPack,
  spellingMeasure,
  standardView,
  type Measure,
  type RawEdit,
  type RuleContext,
} from "../src/index";
import { anyLanguage, generic } from "./fixtures/generic";

const segment = (text: string) => segmentWords(text, "en");

// A small English-like dictionary: color and colour sound the same; learned and learnt don't.
const lexicon = createLexicon({
  words: ["the", "color", "colour", "learned", "learnt", "red", "zymurgy"].map(
    (w) => [w, []] as const,
  ),
  freq: { the: 100, red: 50, color: 30, colour: 30, learned: 20, learnt: 10, zymurgy: 1 },
  variants: [
    { forms: ["color", "colour"], speech: "same" },
    { forms: ["learned", "learnt"], speech: "different" },
  ],
});

describe("measures", () => {
  it("edit distance counts a swap of neighbours as one change, in characters", () => {
    expect(editDistance([..."form"], [..."from"])).toBe(1);
    expect(editDistance([..."kitten"], [..."sitting"])).toBe(3);
    expect(editDistance([..."𠮶個"], [..."嘅個"])).toBe(1);
    expect(editDistance([], [..."abc"])).toBe(3);
    expect(spellingMeasure.compare([..."form"], [..."from"])).toBe(0.25);
  });

  it("rarity runs from 0 for the commonest word to 1 for an unknown one", () => {
    const rarity = rarityMeasure(lexicon, segment);
    expect(rarity.encode("the")).toBe(0);
    expect(rarity.encode("The")).toBe(0);
    expect(rarity.encode("zymurgy")).toBeCloseTo(6 / 7);
    expect(rarity.encode("qwxz")).toBe(1);
    // A longer text averages its words; punctuation alone cannot be rated.
    expect(rarity.encode("the qwxz")).toBe(0.5);
    expect(rarity.encode("…!")).toBeNull();
    expect(rarity.compare(0.2, 0.7)).toBeCloseTo(0.5);
  });

  it("a measure is found by id or role, and a missing one falls back with one warning", () => {
    const warnings: string[] = [];
    const vowels = defineMeasure<string>({
      id: "vowels",
      role: "sound",
      about: "Compares only the vowels.",
      encode: (text) => text.replace(/[^aeiou]/g, "") || null,
      compare: (a, b) => (a === b ? 0 : 1),
    });
    const measures = createMeasures([vowels], [spellingMeasure], {
      warn: (m) => warnings.push(m),
      language: "Test",
    });
    expect(measures.get("vowels")).toBe(vowels);
    expect(measures.get("sound")).toBe(vowels);
    expect(measures.distance("sound", "bat", "cap")).toBe(0);
    // "xyz" has no vowels, so this pair is compared by spelling instead.
    expect(measures.distance("sound", "xyz", "xyw")).toBeCloseTo(1 / 3);

    expect(measures.has("sight")).toBe(false);
    expect(measures.get("sight")).toBe(spellingMeasure);
    measures.distance("sight", "a", "b");
    expect(warnings).toEqual(['Test has no "sight" measure, so edit distance is used instead.']);
  });

  it("a language's own measure replaces the built-in one with the same role", () => {
    const flat: Measure<number> = {
      id: "flat-rarity",
      role: "rarity",
      about: "Everything is equally rare.",
      encode: () => 0.5,
      compare: () => 0,
    };
    const measures = createMeasures([flat], [rarityMeasure(lexicon, segment), spellingMeasure]);
    expect(measures.get("rarity")).toBe(flat);
    expect(measures.list().map((m) => m.id)).toEqual(["flat-rarity", "edit-distance"]);
  });
});

describe("standards", () => {
  const none = standardView(null, {}, lexicon, segment);

  it("with no standard, forms that sound the same count as the same", () => {
    expect(none.same("The colour red.", "The color red.")).toBe(true);
    expect(none.same("Colour me red", "Color me red")).toBe(true);
    expect(none.same("I learned it", "I learnt it")).toBe(false);
    expect(none.same("a  b ", "a b")).toBe(true);
    expect(none.rejects("colour")).toBe(false);
  });

  it("a standard can prefer forms, accept spoken variants and normalize characters", () => {
    const us = standardView(
      "us",
      {
        prefer: ["color"],
        accept: [["learned", "learnt"]],
        normalize: (t) => t.replace(/’/g, "'"),
      },
      lexicon,
      segment,
    );
    expect(us.same("The colour red.", "The color red.")).toBe(false);
    expect(us.rejects("colour")).toBe(true);
    expect(us.rejects("color")).toBe(false);
    expect(us.same("I learned it", "I learnt it")).toBe(true);
    expect(us.same("It’s red", "It's red")).toBe(true);
    expect(us.corrects("colour", "color") && us.corrects("Colour", "Color")).toBe(true);
    expect(us.corrects("color", "colour") || none.corrects("colour", "color")).toBe(false);
  });

  it("the engine never plants a change that is still correct under the standard", () => {
    const shown = (standard: Parameters<typeof setupPack>[2]) => {
      const ctx = prepareTrack(setupPack(generic, lexicon, standard), []);
      const cue = { text: "The colour red.", start: 0, end: 9 };
      return candidates(cue, ctx, createRandom(1)).map((e) => applyEdit(cue.text, e));
    };
    // Dropping the u gives "color": the same word with no standard, a typo under one that
    // prefers "colour".
    expect(shown({})).not.toContain("The color red.");
    expect(shown({ rules: { prefer: ["colour"] } })).toContain("The color red.");
  });

  it("a fix in any accepted form counts as a correct fix", () => {
    const line = {
      original: "The colour red.",
      shown: "The colpur red.",
      edit: { start: 7, end: 8, replacement: "p" },
    };
    expect(judgeEdit(line, "The color red.").fixed).toBe(false);
    expect(judgeEdit(line, "The color red.", null, none.same)).toEqual({
      result: "catch",
      fixed: true,
    });
  });
});

describe("defining and loading the layers", () => {
  it("badly written layers fail early with a plain message", () => {
    expect(() => defineLanguage({ ...anyLanguage, code: "" })).toThrow(/needs a language "code"/);
    expect(() =>
      defineStandard({ apiVersion: API_VERSION, id: "x", name: "X", language: "any", about: "" }),
    ).toThrow(/needs an "about"/);
    expect(() =>
      defineStandard({
        apiVersion: API_VERSION,
        id: "x",
        name: "X",
        language: "any",
        about: "A test.",
        accept: [["alone"]],
      }),
    ).toThrow(/two or more forms/);
    expect(() => defineMeasure({ ...spellingMeasure, role: "" } as unknown as Measure)).toThrow(
      /needs a "role"/,
    );
    expect(() => defineGamePack({ ...generic, needs: [""] })).toThrow(/"needs" must be a list/);
  });

  it("a game pack that needs a missing measure still loads, with a warning", async () => {
    const warnings: string[] = [];
    const pack = defineGamePack({ ...generic, id: "needy", needs: ["sound", "rarity"] });
    const setup = await loadPack(pack, { warn: (m) => warnings.push(m) });
    expect(warnings).toEqual([
      'The game pack "needy" needs a "sound" measure, but Any language has none; edit distance is used instead.',
    ]);
    expect(setup.measures.get("rarity").id).toBe("rarity");
    expect(setup.standard.id).toBeNull();
  });

  it("a language can say which characters join two letters into one word", () => {
    const tags = (joiners?: RegExp) =>
      readLine(
        { text: "rock/roll", start: 0, end: 1 },
        { code: "en", ...(joiners && { joiners }) },
        lexicon,
      ).tokens.filter((t) => t.tags.has("clause-start")).length;
    expect(tags()).toBe(2);
    expect(tags(/\//u)).toBe(1);
  });

  it("a fast line is rated harder only when the game pack asks", () => {
    const setup = setupPack(generic, lexicon);
    const slow = { text: "the red", start: 0, end: 6 };
    const fast = { text: "the red", start: 0, end: 0.5 };
    const ctx = prepareTrack(setup, [slow, slow, fast]);
    const part = R.fastLine(1);
    const edit = {
      start: 0,
      end: 1,
      replacement: "",
      kind: "k",
      rule: "r",
      note: "",
      weight: 1,
      features: {},
    };
    const rule = { ...ctx, rng: createRandom(1) } as RuleContext;
    expect(part(edit, readLine(slow, anyLanguage, lexicon), rule)).toBe(0);
    expect(part(edit, readLine(fast, anyLanguage, lexicon), rule)).toBe(1);
    // The engine itself adds nothing: the generic pack has no fast-line part.
    const all = candidates(fast, ctx, createRandom(1));
    expect(all.every((e) => e.difficultyParts.every((p) => p.why !== "fast line"))).toBe(true);
  });

  it("difficulty parts can use any measure by name", () => {
    const line = readLine({ text: "the red", start: 0, end: 1 }, anyLanguage, lexicon);
    const ctx = { measures: setupPack(generic, lexicon).measures } as unknown as RuleContext;
    const edit: RawEdit = {
      start: 4,
      end: 7,
      replacement: "zymurgy",
      kind: "k",
      rule: "r",
      note: "",
      weight: 1,
      features: {},
    };
    expect(R.originalWord(edit, line)).toBe("red");
    expect(R.shownWord(edit, line)).toBe("zymurgy");
    const part = R.byMeasure("rarity", (gap) => (gap > 0.5 ? -0.5 : 0));
    expect(part.why).toBe("rarity distance");
    expect(part(edit, line, ctx)).toBe(-0.5);
  });
});
