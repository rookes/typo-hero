// Languages written in characters: words found by a segmenter, a second script read through
// a converter, line sizes set by the pack, and standards that tell characters apart.
import { describe, expect, it } from "vitest";
import {
  API_VERSION,
  applyEdit,
  candidates,
  chars,
  createLexicon,
  createPlanter,
  createRandom,
  defineGamePack,
  defineLanguage,
  defineMeasure,
  defineRule,
  defineStandard,
  fitScript,
  loadLanguage,
  longestMatch,
  prepareTrack,
  R,
  readLine,
  type Script,
  setupPack,
  tapAt,
  whyNoTypo,
  wordsOf,
  apart,
  type Edit,
} from "../src/index";
import { namesIn, touchesName } from "../src/names";
import { generic } from "./fixtures/generic";

// A toy Simplified script. Both 髮 (hair) and 發 (to issue) are 发 in Simplified, so a
// typo that swaps one for the other does not exist there.
const T2S: Record<string, string> = { 頭: "头", 髮: "发", 發: "发", 這: "这", 説: "说", 長: "长" };
const S2T: Record<string, string> = { 头: "頭", 发: "發", 这: "這", 说: "説", 长: "長" };
const simplified: Script = {
  id: "hans",
  name: "Simplified",
  share(text) {
    const c = chars(text);
    const own = c.filter((ch) => ch in S2T).length;
    const other = c.filter((ch) => ch in T2S).length;
    return own + other ? own / (own + other) : 0;
  },
  toLexicon: (text) =>
    chars(text.replaceAll("头发", "頭髮"))
      .map((ch) => S2T[ch] ?? ch)
      .join(""),
  fromLexicon: (text) =>
    chars(text)
      .map((ch) => T2S[ch] ?? ch)
      .join(""),
};

const lexicon = createLexicon({
  words: [
    ["頭髮", ["tau4 faat3"]],
    ["發財", ["faat3 coi4"]],
    ["這個", ["ze2 go3"]],
    ["小説", ["siu2 syut3"]],
    ["食飯", ["sik6 faan6"]],
  ],
  readings: { 髮: ["faat3"], 發: ["faat3"], 法: ["faat3"] },
  freq: { 髮: 10, 發: 50, 法: 40 },
  characterVariants: ["説說", "啦喇"],
});

const chinese = defineLanguage({
  apiVersion: API_VERSION,
  id: "test-chinese",
  name: "Test Chinese",
  code: "yue",
  script: "hant",
  wordBreaks: "segmenter",
  clauseBreaks: /[\s\p{P}\n]/u,
  segment: (text, lex) => longestMatch(lex)(text),
  loadLexicon: async () => lexicon,
  loadScripts: () => [simplified],
});

const pack = defineGamePack({
  apiVersion: API_VERSION,
  id: "test-chinese",
  name: "Test Chinese",
  language: chinese,
  kinds: [{ id: "sound", label: "Same sound" }],
  rules: [
    {
      id: "same-sound",
      kind: "sound",
      about: "A common character with the same sound.",
      where: R.eachChar({ is: { han: true } }),
      change: R.sameSound({ minFreq: 0 }),
    },
  ],
});

const cue = (text: string) => ({ text, start: 0, end: 2 });
const setup = (standard: NonNullable<Parameters<typeof setupPack>[2]>["standard"] = null) =>
  setupPack(pack, lexicon, { scripts: [simplified], standard });
const shownFor = (text: string, s = setup()) =>
  candidates(cue(text), prepareTrack(s, [cue(text)]), createRandom(1)).map((e) =>
    applyEdit(text, e),
  );

describe("names a track lists", () => {
  const sound = defineMeasure<string[]>({
    id: "readings",
    role: "sound",
    about: "Whether two texts are read the same.",
    encode: (text) => (text ? chars(text).flatMap((ch) => lexicon.readingsOf(ch)) : null),
    compare: (a, b) => (a.join() === b.join() ? 0 : 1),
  });
  const heard = setupPack(pack, lexicon, { scripts: [simplified], measures: [sound] });
  const shownWith = (names: string[], text: string, s = heard) =>
    candidates(cue(text), prepareTrack(s, [cue(text)], names), createRandom(1)).map((e) =>
      applyEdit(text, e),
    );

  it("are never written with other characters", () => {
    expect(shownWith([], "阿發嚟")).toContain("阿法嚟");
    expect(shownWith(["阿發"], "阿發嚟")).toEqual([]);
    // The same character outside the name is still fair.
    expect(shownWith(["阿發"], "阿發發財")).toContain("阿發法財");
    expect(shownWith(["阿發"], "阿發發財")).not.toContain("阿法發財");
  });

  it("are why a change is no typo, for tools that ask", () => {
    const change = { start: 1, end: 2, replacement: "法" };
    const why = (names: string[]) =>
      whyNoTypo(cue("阿發嚟"), change, prepareTrack(heard, [], names));
    expect(why([])).toBeNull();
    expect(why(["阿發"])).toBe("name");
  });

  it("are found in a line written in another script", () => {
    expect(shownWith([], "这个头发")).toContain("这个头法");
    for (const name of ["头发", "頭髮"]) expect(shownWith([name], "这个头发")).toEqual([]);
  });

  it("are found wherever they are, and as one where they overlap", () => {
    const track = (names: string[]) => prepareTrack(heard, [], names);
    const at = (names: string[], text: string) => namesIn(text, track(names));
    expect(at(["阿發"], "阿發同阿發")).toEqual([
      { from: 0, to: 2 },
      { from: 3, to: 5 },
    ]);
    expect(at(["阿發", "發仔"], "阿發仔")).toEqual([{ from: 0, to: 3 }]);
    expect(at(["阿發", "仔"], "阿發仔")).toEqual([
      { from: 0, to: 2 },
      { from: 2, to: 3 },
    ]);
    expect(at([], "阿發")).toEqual([]);
  });

  it("may have text added or dropped beside them, but none that repeats their edge", () => {
    const text = "嗱阿發發嚟";
    const ctx = prepareTrack(heard, [cue(text)], ["阿發"]);
    const line = readLine(cue(text), ctx.language, ctx.lexicon);
    const touches = (start: number, end: number, replacement: string) =>
      touchesName({ start, end, replacement }, line, ctx);
    // Inside: another character, one dropped, and one added.
    expect([touches(2, 3, "法"), touches(1, 2, ""), touches(2, 2, "嘅")]).toEqual([
      true,
      true,
      true,
    ]);
    // Beside: a copy of its last character, and of its first.
    expect([touches(3, 3, "發"), touches(3, 4, ""), touches(1, 1, "阿")]).toEqual([
      true,
      true,
      true,
    ]);
    expect([touches(3, 3, "又"), touches(0, 1, ""), touches(3, 4, "法")]).toEqual([
      false,
      false,
      false,
    ]);
  });
});

describe("words in a language written without spaces", () => {
  it("come from the segmenter, given the dictionary", () => {
    const words = setup().words("食飯啦，走啦");
    expect(words).toEqual([
      { from: 0, to: 2 },
      { from: 2, to: 3 },
      { from: 4, to: 5 },
      { from: 5, to: 6 },
    ]);
  });

  it("stay the runs between spaces by default", () => {
    expect(setupPack(generic).words).toBe(wordsOf);
  });

  it("are what a tap reaches: a word, or both words beside a mark", () => {
    const words = setup().words;
    expect(tapAt("食飯啦，走啦", 1, words)).toEqual({ from: 0, to: 2, gap: false });
    expect(tapAt("食飯啦，走啦", 3, words)).toEqual({ from: 2, to: 5, gap: true });
  });

  it("keep two typos a whole word apart", () => {
    const words = setup().words;
    const at = (start: number): Edit =>
      ({ start, end: start + 1, replacement: "X" }) as unknown as Edit;
    const typos = (...starts: number[]) => starts.map((s) => ({ edit: at(s), on: true }));
    // Checked on the line as shown, where a typo breaks its word into characters.
    expect(apart("食飯啦食飯啦", typos(0, 1), words)).toBe(false);
    expect(apart("食飯啦食飯啦", typos(0, 3), words)).toBe(true);
  });
});

describe("a line in another script", () => {
  it("is read in the dictionary's script, and its typos are written in its own", () => {
    const ctx = prepareTrack(setup(), [cue("头发长")]);
    expect(ctx.script?.id).toBe("hans");
    expect(shownFor("头发长")).toContain("头法长");
  });

  it("gets no typo that disappears in its script", () => {
    // 頭髮 → 頭發 is a typo in Traditional, but both are 头发 in Simplified.
    expect(shownFor("頭髮長")).toEqual(["頭發長", "頭法長"]);
    expect(shownFor("头发长")).toEqual(["头法长"]);
  });

  it("reads the same in either script with no standard", () => {
    const view = setup().standard;
    expect(view.same("头发长", "頭髮長")).toBe(true);
    expect(view.rejects("头发")).toBe(false);
  });

  it("is loaded with the dictionary, so a script can choose conversions by it", async () => {
    let given: unknown = null;
    const loaded = await loadLanguage({
      ...chinese,
      loadScripts: (lex) => ((given = lex), [simplified]),
    });
    expect(given).toBe(lexicon);
    expect(loaded.scripts).toEqual([simplified]);
  });

  it("is a mistake under a standard that accepts only the dictionary's script", () => {
    const traditional = defineStandard({
      apiVersion: API_VERSION,
      id: "traditional",
      name: "Traditional only",
      language: "test-chinese",
      about: "Traditional characters only.",
      scripts: ["hant"],
    });
    const view = setup(traditional).standard;
    expect(view.scripts).toEqual(["hant"]);
    expect(view.same("头发长", "頭髮長")).toBe(false);
    expect(view.rejects("头发")).toBe(true);
    expect(view.corrects("头发", "頭髮")).toBe(true);
    // Before play, such lines are rewritten in the dictionary's script.
    expect(fitScript(setup(traditional), [cue("头发长")])[0]!.text).toBe("頭髮長");
    expect(fitScript(setup(), [cue("头发长")])[0]!.text).toBe("头发长");
  });
});

describe("standards that tell characters apart", () => {
  const standard = (fields: object) =>
    defineStandard({
      apiVersion: API_VERSION,
      id: "house",
      name: "House style",
      language: "test-chinese",
      about: "A house style.",
      ...fields,
    });

  it("can prefer one character of a variant group inside any word", () => {
    expect(setup().standard.same("小説", "小說")).toBe(true);
    const view = setup(standard({ prefer: ["説"] })).standard;
    expect(view.same("小説", "小說")).toBe(false);
    expect(view.same("小説啦", "小説啦")).toBe(true);
    expect(view.rejects("小說")).toBe(true);
    expect(view.rejects("小説")).toBe(false);
    expect(view.corrects("小說", "小説")).toBe(true);
  });

  it("can tell apart forms the language counts as one", () => {
    expect(setup().standard.same("好啦", "好喇")).toBe(true);
    const view = setup(standard({ distinguish: [["啦", "喇"]] })).standard;
    expect(view.same("好啦", "好喇")).toBe(false);
    expect(view.same("好啦", "好啦")).toBe(true);
  });
  it("lists a word's other forms one character at a time", () => {
    expect(setup().standard.formsOf("小説")).toEqual(["小說"]);
    const view = setup(standard({ prefer: ["説"] })).standard;
    expect(view.formsOf("小説").filter(view.rejects)).toEqual(["小說"]);
  });

  it("validates its variant groups", () => {
    expect(() => standard({ variants: [["而家"]] })).toThrow(/two or more forms/);
    expect(() => standard({ byDefault: "yes" as unknown as boolean })).toThrow(/byDefault/);
  });
});

describe("line sizes set by the game pack", () => {
  const lines = ["食飯啦走啦", "這個頭髮", "發財食飯"].map((text, i) => ({
    text,
    start: i * 2,
    end: i * 2 + 2,
  }));

  it("leave short lines alone by default", async () => {
    const planter = await createPlanter([{ id: "t", cues: lines }], pack, { seed: 1 });
    expect(planter.page({ rating: 3 }, 3).every((l) => !l.typos.length)).toBe(true);
  });

  it("let a pack for a dense script plant in short lines", async () => {
    const dense = defineGamePack({
      ...pack,
      density: { fewestLetters: 3, fewestToTopUp: 3, lettersPerTypo: 4 },
    });
    const planter = await createPlanter([{ id: "t", cues: lines }], dense, { seed: 1 });
    expect(planter.page({ rating: 3 }, 3).filter((l) => l.typos.length).length).toBeGreaterThan(0);
    expect(planter.words("食飯啦")).toEqual([
      { from: 0, to: 2 },
      { from: 2, to: 3 },
    ]);
  });

  it("are checked when the pack is defined", () => {
    expect(() => defineGamePack({ ...pack, density: { lettersPerTypo: 0 } })).toThrow(
      /density.lettersPerTypo/,
    );
    const reading = (weights: Record<string, number>) =>
      defineGamePack({ ...pack, reading: { easy: 3, hard: 6, weights } });
    expect(() => reading({ Han: 1, other: 0.5 })).not.toThrow();
    expect(() => reading({ Chinese: 1 })).toThrow(/not a Unicode script/);
    expect(() => reading({ Latin: -1 })).toThrow(/reading.weights.Latin/);
  });
});

describe("a character from the other script", () => {
  const rule = defineRule({
    id: "other-script",
    kind: "swap",
    about: "Writes a character as the other script writes it.",
    where: R.eachChar({ is: { han: true } }),
    change: R.otherScript(),
  });
  const shown = (text: string, forms?: Script["forms"]) => {
    const scripts = [{ ...simplified, ...(forms && { forms }) }];
    const setup = setupPack({ ...pack, rules: [rule] }, lexicon, { scripts });
    const cues = [{ text, start: 0, end: 3 }];
    return candidates(cues[0]!, prepareTrack(setup, cues), createRandom(1)).map((e) =>
      applyEdit(text, e),
    );
  };
  const forms = new Map([["頭", "头"]]);

  it("is offered where the script lists a form", () => {
    expect(shown("這個頭髮長", forms)).toEqual(["這個头髮長"]);
    expect(shown("這個髮長", forms)).toEqual([]);
    expect(shown("這個頭髮長")).toEqual([]);
  });

  it("is no typo in a line written in that script", () => {
    expect(shown("这个头发长", forms)).toEqual([]);
  });
});
