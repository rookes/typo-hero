import { describe, expect, it } from "vitest";
import {
  API_VERSION,
  applyEdit,
  candidates,
  classifySpeech,
  createLexicon,
  createMeasures,
  createRandom,
  defineGamePack,
  defineLanguage,
  defineMeasure,
  defineRule,
  defineStandard,
  editDistance,
  exactIndex,
  judgeEdit,
  loadPack,
  oneEditIndex,
  prepareTrack,
  R,
  rarityMeasure,
  readLine,
  segmentWords,
  setupPack,
  speechOf,
  spellingMeasure,
  standardView,
  type Measure,
  type RawEdit,
  type RuleContext,
  type StandardRules,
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
    // A capital that is the word's own, and one that only starts a sentence.
    const names = createLexicon({ freq: { red: 50, Red: 1, John: 40, john: 2 } });
    expect(R.ownCapital("John", names)).toBe(true);
    expect(R.ownCapital("Red", names)).toBe(false);
    expect(R.ownCapital("john", names)).toBe(false);
    // A capital may only start a sentence: "Red" (a rare name here) is as common as "red".
    const named = createLexicon({ freq: { red: 50, Red: 1, the: 100 } });
    expect(rarityMeasure(named, segment).encode("Red")).toBe(
      rarityMeasure(named, segment).encode("red"),
    );
  });

  it("rarity can go by count, which tells everyday words apart", () => {
    const freq = { the: 9999, good: 999, fine: 99, odd: 9, rest: 9, last: 9 };
    const by = (how: "rank" | "count") =>
      rarityMeasure(createLexicon({ freq }), segment, { by: how });
    const count = by("count");
    // Each time a word is ten times rarer adds the same.
    expect(["the", "good", "fine", "odd"].map((w) => count.encode(w))).toEqual([
      0,
      expect.closeTo(0.25),
      expect.closeTo(0.5),
      expect.closeTo(0.75),
    ]);
    expect(count.encode("qwxz")).toBe(1);
    expect(by("rank").encode("good")).toBeCloseTo(1 / 6);
  });

  it("forms that count as one word add their counts together", () => {
    const merged = createLexicon({
      freq: { 啦: 30, 喇: 12, 我: 50 },
      characterVariants: ["啦喇"],
    });
    expect([merged.freq("啦"), merged.freq("喇"), merged.freq("我")]).toEqual([42, 42, 50]);
  });

  it("a change can be kept believable: not far rarer than the text it replaces", () => {
    const freq = { the: 9999, good: 999, odd: 9 };
    const swapped = (from: string) => {
      const change = R.replace(["good", "odd"].map((to) => [from, to] as const));
      const rule = defineRule({
        id: "swap",
        kind: generic.kinds[0]!.id,
        about: "Writes one word as another.",
        where: R.text([from]),
        change: R.believable(change, { maxGap: 0.4 }),
      });
      const cue = { text: "see the odder end", start: 0, end: 2 };
      const ctx = prepareTrack(setupPack(generic, createLexicon({ freq })), []);
      return candidates(cue, ctx, createRandom(1), { rules: [rule] }).map((e) => e.replacement);
    };
    expect(swapped("the")).toEqual(["good"]);
    // Text of several words is as common as its commonest one.
    expect(swapped("the odder")).toEqual(["good"]);
    // Rare text may be written as anything.
    expect(swapped("odder")).toHaveLength(2);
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

  it("a standard can add variant groups the language lacks, and choose among them", () => {
    const loose = standardView(null, { variants: [["okay", "ok"]] }, lexicon, segment);
    expect(loose.same("It is okay", "It is ok")).toBe(true);
    expect(loose.formsOf("ok")).toEqual(["okay"]);
    const strict = standardView(
      "s",
      { variants: [["okay", "ok"]], prefer: ["okay"] },
      lexicon,
      segment,
    );
    expect(strict.same("It is okay", "It is ok")).toBe(false);
    expect(strict.rejects("ok") && strict.corrects("ok", "okay")).toBe(true);
    expect(strict.rejects("okay")).toBe(false);
  });

  it("lists a word's other forms", () => {
    expect(none.formsOf("colour")).toContain("color");
    expect(none.formsOf("red")).toEqual([]);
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

  it("accepted characters count as the same inside every word, and end any preference", () => {
    const view = standardView("s", { prefer: ["o"], accept: [["o", "0"]] }, lexicon, segment);
    expect(view.same("one good dog", "0ne g0od dog")).toBe(true);
    expect(view.rejects("g0od")).toBe(false);
    expect(view.same("one good dog", "one good d1g")).toBe(false);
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
    expect(() => defineGamePack({ ...generic, material: { variety: [0.8, 0.6] } })).toThrow(
      /"material.variety" must be two shares/,
    );
    const mix = (level: object) => [level, level, level, level, level] as never;
    const fruits = ["plum", "plum", "lemon", "orange", "durian"] as const;
    expect(() => defineGamePack({ ...generic, fruits })).toThrow(/five different fruits/);
    expect(() => defineGamePack({ ...generic, fruits: ["pear"] as never })).toThrow(/from: cherry/);
    expect(() => defineGamePack({ ...generic, levelMix: [{ swap: 1 }] as never })).toThrow(
      /five mixes/,
    );
    expect(() => defineGamePack({ ...generic, levelMix: mix({ nope: 5 }) })).toThrow(
      /names the kind "nope"/,
    );
    expect(() => defineGamePack({ ...generic, levelMix: mix({ swap: 120 }) })).toThrow(
      /percentage from 0 to 100/,
    );
    expect(() => defineGamePack({ ...generic, levelMix: mix({ swap: 0 }) })).toThrow(
      /nothing could be planted/,
    );
    expect(() =>
      defineGamePack({ ...generic, levelMix: mix({ swap: 60, omit: 40 }) }),
    ).not.toThrow();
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

describe("character variants", () => {
  const apostrophes = createLexicon({
    words: [
      ["it's", []],
      ["its", []],
      ["dog's", []],
    ],
    freq: { "it's": 50 },
    variants: [{ forms: ["its", "it's"], speech: "same" }],
    characterVariants: ["'’"],
  });

  it("lookups treat character variants as one character", () => {
    expect(apostrophes.has("it’s")).toBe(true);
    expect(apostrophes.freq("it’s")).toBe(50);
    expect(apostrophes.fold("it’s dog’s")).toBe("it's dog's");
    expect(apostrophes.characterVariantsOf("’")).toBe("'’");
    expect(apostrophes.characterVariantsOf("a")).toBe("");
    expect(apostrophes.variantsOf("it’s")).toHaveLength(1);
  });

  it("standards and the rule kit match across character variants", () => {
    const view = standardView(null, {}, apostrophes, segment);
    expect(view.same("It’s here", "It's here")).toBe(true);
    const line = readLine({ text: "It’s the dog’s.", start: 0, end: 1 }, anyLanguage, apostrophes);
    const ctx = { lexicon: apostrophes } as unknown as RuleContext;
    expect(R.tokens({ is: ["it's"], ignoreCase: true })(line, ctx)).toHaveLength(1);
    expect(R.text(["dog's"])(line, ctx).map((t) => t.text)).toEqual(["dog’s"]);
  });

  it("a typo is written in the line's own style", () => {
    const pack = defineGamePack({
      ...generic,
      id: "apostrophes",
      kinds: [{ id: "k", label: "k" }],
      rules: [
        {
          id: "its",
          kind: "k",
          about: "Writes its as it's.",
          where: R.tokens({ is: ["its"] }),
          change: () => [{ replacement: "it's" }],
        },
      ],
    });
    const ctx = prepareTrack(setupPack(pack, apostrophes, { rules: { prefer: ["its"] } }), []);
    const shown = (text: string) =>
      candidates({ text, start: 0, end: 3 }, ctx, createRandom(1)).map((e) => applyEdit(text, e));
    expect(shown("Wag its tail, dog’s friend.")).toEqual(["Wag it’s tail, dog’s friend."]);
    expect(shown("Wag its tail.")).toEqual(["Wag it's tail."]);
  });

  it("a rule can plant a replacement exactly as written", () => {
    const pack = defineGamePack({
      ...generic,
      id: "apostrophes",
      kinds: [{ id: "k", label: "k" }],
      rules: [
        {
          id: "straight",
          kind: "k",
          about: "Writes a curly apostrophe as a straight one.",
          where: R.text(["’"]),
          change: () => [{ replacement: "'", asWritten: true }],
        },
      ],
    });
    const shown = (rules: StandardRules) => {
      const ctx = prepareTrack(setupPack(pack, apostrophes, { rules }), []);
      return candidates({ text: "dog’s", start: 0, end: 3 }, ctx, createRandom(1)).map((e) =>
        applyEdit("dog’s", e),
      );
    };
    // Planted as written, it is a typo only under a standard that prefers the curly one.
    expect(shown({})).toEqual([]);
    expect(shown({ prefer: ["’"] })).toEqual(["dog's"]);
  });
});

describe("reverse lookups", () => {
  const sequences: [string, string[]][] = [
    ["cat", ["k", "a", "t"]],
    ["cut", ["k", "u", "t"]],
    ["at", ["a", "t"]],
    ["cart", ["k", "a", "r", "t"]],
    ["dog", ["d", "o", "g"]],
  ];

  it("an exact index finds equal forms", () => {
    const near = exactIndex(sequences.concat([["kat", ["k", "a", "t"]]]), (f) => f.join(""));
    expect([...near(["k", "a", "t"], 0)].sort()).toEqual(["cat", "kat"]);
  });

  it("a one-edit index finds every form one change away", () => {
    const near = oneEditIndex(() => sequences);
    // Same form, one replaced (cut), one dropped (at) and one added (cart); never dog.
    expect([...near(["k", "a", "t"], 1)].sort()).toEqual(["at", "cart", "cat", "cut"]);
  });

  it("finds similar words by several measures, using the first that can look up", () => {
    const sound: Measure<string[]> = {
      id: "letters",
      role: "sound",
      about: "Letters as sounds.",
      encode: (t) => sequences.find(([w]) => w === t)?.[1] ?? null,
      compare: (a, b) => editDistance(a, b) / Math.max(a.length, b.length),
      near: oneEditIndex(() => sequences),
    };
    const measures = createMeasures([sound], [rarityMeasure(lexicon, segment), spellingMeasure]);
    // Closest first; "at" and "cut" tie, so they come in alphabetical order.
    expect(measures.similar("cat", { sound: 0.34 }).map((s) => s.word)).toEqual([
      "cart",
      "at",
      "cut",
    ]);
    expect(measures.similar("cat", { sound: 0.34 }, 1)[0]!.distances).toEqual({ sound: 0.25 });
    // A word the sound measure does not know has no sound-alikes.
    expect(measures.similar("cot", { sound: 0.34 })).toEqual([]);
  });

  it("without an index, every word is checked, with one warning", () => {
    const warnings: string[] = [];
    const measures = createMeasures([], [spellingMeasure], {
      warn: (m) => warnings.push(m),
      words: () => ["the", "then", "than", "zebra"],
    });
    expect(measures.similar("then", { spelling: 0.25 }).map((s) => s.word)).toEqual([
      "than",
      "the",
    ]);
    measures.similar("than", { spelling: 0.25 });
    expect(warnings).toHaveLength(1);
  });

  it("the rule kit swaps words for common ones that sound the same", () => {
    const heard: Record<string, string> = {
      there: "DHR",
      their: "DHR",
      "they're": "DHR",
      Thayer: "DHR",
      thur: "DHR",
      "I'll": "L",
      aisle: "L",
      isle: "L",
    };
    const homophones = createLexicon({
      words: Object.keys(heard).map((w) => [w, []] as const),
      freq: {
        there: 90,
        their: 80,
        "they're": 70,
        Thayer: 60,
        "I'll": 50,
        aisle: 40,
        isle: 30,
        thur: 1,
      },
      characterVariants: ["'’"],
    });
    const sound: Measure<string> = {
      id: "toy-sound",
      role: "sound",
      about: "A toy.",
      encode: (t) => heard[homophones.fold(t)] ?? heard[homophones.fold(t).toLowerCase()] ?? null,
      compare: (a, b) => (a === b ? 0 : 1),
      near: exactIndex(Object.entries(heard)),
    };
    const ctx = {
      measures: setupPack(generic, homophones, { measures: [sound] }).measures,
    } as unknown as RuleContext;
    const swap = R.similarWords({ by: { sound: 0 }, maxRarity: 0.8 });
    const offered = (text: string) => {
      const line = readLine({ text, start: 0, end: 1 }, anyLanguage, homophones);
      return swap(R.target(line, 0, line.tokens[0]!.end), line, ctx).map((s) => s.replacement);
    };
    // No names for a lowercase word, nothing too rare (thur), and the line's own capital.
    expect(offered("there")).toEqual(["their", "they're"]);
    expect(offered("There")).toEqual(["Thayer", "Their", "They're"]);
    // A capital the word always has is not passed on; a curly apostrophe matches too.
    expect(offered("I’ll")).toEqual(["aisle", "isle"]);
    // Inside a sentence, a capital belongs to the word, even after a comma.
    const line = readLine({ text: "So, There", start: 0, end: 1 }, anyLanguage, homophones);
    expect(line.sentenceStartsAt(4)).toBe(false);
    const quoted = readLine({ text: "Go. 'There", start: 0, end: 1 }, anyLanguage, homophones);
    expect(quoted.sentenceStartsAt(5)).toBe(true);
    const inside = swap(R.target(line, 4, 9), line, ctx).map((s) => s.replacement);
    expect(inside).toEqual(["Thayer", "their", "they're"]);
  });

  it("a sound measure says whether variant spellings sound the same", () => {
    const sound: Measure<string> = {
      id: "s",
      role: "sound",
      about: "A toy.",
      encode: (t) => ({ color: "KLR", colour: "KLR", toward: "TRD", towards: "TRDZ" })[t] ?? null,
      compare: (a, b) => (a === b ? 0 : 1),
    };
    expect(speechOf(["color", "colour"], sound)).toBe("same");
    expect(speechOf(["toward", "towards"], sound)).toBe("different");
    expect(speechOf(["toward", "toowards"], sound)).toBeNull();
  });

  it("learns silent spelling differences from the variants the sound measure knows", () => {
    const known: Record<string, string> = {
      color: "KLR",
      colour: "KLR",
      honor: "HNR",
      honour: "HNR",
      favor: "FVR",
      favour: "FVR",
      toward: "TRD",
      towards: "TRDZ",
      among: "MNG",
      amongst: "MNGST",
    };
    const sound: Measure<string> = {
      id: "s",
      role: "sound",
      about: "A toy.",
      encode: (t) => known[t] ?? null,
      compare: (a, b) => (a === b ? 0 : 1),
    };
    const groups = [
      ["color", "colour"],
      ["honor", "honour"],
      ["favor", "favour"],
      ["toward", "towards"],
      ["harbor", "harbour"], // unknown, but "u" was silent three times out of three
      ["afterward", "afterwards"], // unknown, and "s" was heard: left for the caller
      ["vapor", "vapour"],
    ];
    expect(classifySpeech(groups, sound)).toEqual([
      "same",
      "same",
      "same",
      "different",
      "same",
      null,
      "same",
    ]);
    // Needing more examples leaves the unknown groups unclassed.
    expect(classifySpeech(groups, sound, { minSeen: 4 })[4]).toBeNull();
    // One pair heard differently in five is within the default share of 80%.
    const heard: Record<string, string> = {
      ...known,
      vapor: "VPR",
      vapour: "VPR",
      armor: "RMR",
      armour: "RMRU",
    };
    const noisy: Measure<string> = { ...sound, encode: (t) => heard[t] ?? null };
    const withArmor = [...groups, ["armor", "armour"]];
    expect(classifySpeech(withArmor, noisy)[4]).toBe("same");
    expect(classifySpeech(withArmor, noisy, { minShare: 0.9 })[4]).toBeNull();
  });
});
