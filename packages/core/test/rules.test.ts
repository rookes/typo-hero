import { describe, expect, it } from "vitest";
import {
  API_VERSION,
  applyEdit,
  buildCorpus,
  candidates,
  checkRule,
  createLexicon,
  createMeasures,
  createRandom,
  defineGamePack,
  defineRule,
  longestMatch,
  prepareTrack,
  R,
  rarityMeasure,
  readLine,
  setupPack,
  spellingMeasure,
  type GamePack,
  type Rule,
  type RuleContext,
} from "../src/index";
import { anyLanguage, generic } from "./fixtures/generic";

const ctxFor = (pack: GamePack, lexicon = createLexicon()) =>
  prepareTrack(setupPack(pack, lexicon), []);

const packWith = (rules: Rule[], kinds = ["k"]): GamePack =>
  defineGamePack({
    apiVersion: API_VERSION,
    id: "test",
    name: "Test",
    language: { ...anyLanguage, code: "en" },
    kinds: kinds.map((id) => ({ id, label: id })),
    rules,
  });

describe("rules", () => {
  it("every rule in the test pack does what its examples say", () => {
    const ctx = ctxFor(generic);
    for (const rule of generic.rules) expect(checkRule(rule, ctx), rule.id).toEqual([]);
  });

  it("a new rule can be added in a few lines", () => {
    const shout = defineRule({
      id: "shout",
      kind: "case",
      about: "Writes a lowercase letter in capitals.",
      where: R.eachChar({ is: (ch) => /[a-z]/.test(ch), at: "clause-start" }),
      change: (t) => [{ replacement: t.text.toUpperCase(), note: "capitalized" }],
      difficulty: [R.base(2), (_edit, line) => (line.chars.length > 10 ? 0.5 : 0)],
      examples: { "hi there": ["Hi there"] },
      never: ["HI"],
    });
    const pack = packWith([shout], ["case"]);
    const ctx = ctxFor(pack);
    expect(checkRule(shout, ctx)).toEqual([]);
    // A long line, so its reading speed adds nothing to the difficulty.
    const [edit] = candidates({ text: "well, sure", start: 0, end: 30 }, ctx, createRandom(1));
    expect(applyEdit("well, sure", edit!)).toBe("Well, sure");
    expect(edit!.rule).toBe("shout");
    expect(edit!.difficulty).toBe(2);
    expect(edit!.difficultyParts).toEqual([{ why: "base", amount: 2 }]);
  });

  it("badly written rules fail early with a plain message", () => {
    const ok: Rule = { id: "x", kind: "k", about: "Drops.", where: R.eachChar(), change: R.drop() };
    expect(() => defineRule({ ...ok, wehre: 1 } as unknown as Rule)).toThrow(
      /unknown field "wehre"/,
    );
    expect(() => defineRule({ ...ok, id: "" })).toThrow(/needs an "id"/);
    expect(() => defineRule({ ...ok, about: "" })).toThrow(/needs an "about"/);
    expect(() => defineRule({ ...ok, where: "everywhere" } as unknown as Rule)).toThrow(
      /"where" must be a function/,
    );
    expect(() => defineRule({ ...ok, difficulty: ["hard"] } as unknown as Rule)).toThrow(
      /"difficulty" part/,
    );
    expect(() => packWith([ok, ok])).toThrow(/two rules with the id "x"/);
    expect(() => packWith([{ ...ok, kind: "nope" }])).toThrow(/kind "nope"/);
    expect(() => defineGamePack({ ...generic, apiVersion: 1 as 3 })).toThrow(/interface version 1/);
  });

  it("a rule whose examples are wrong is reported", () => {
    const drop = defineRule({
      id: "drop-a",
      kind: "k",
      about: "Drops an a.",
      where: R.eachChar({ is: "a" }),
      change: R.drop(),
      examples: { cab: ["cb", "ab"] },
      never: ["banana"],
    });
    const problems = checkRule(drop, ctxFor(packWith([drop])));
    expect(problems).toHaveLength(2);
    expect(problems[0]).toMatch(/"cab" should be able to become "ab"/);
    expect(problems[1]).toMatch(/"banana" should be left alone/);
  });

  it("each edit records its rule and the parts of its difficulty", () => {
    const ctx = prepareTrack(setupPack(generic), [{ text: "hello there", start: 0, end: 1 }]);
    const all = candidates({ text: "hello there", start: 0, end: 3 }, ctx, createRandom(1));
    expect(new Set(all.map((e) => e.kind))).toEqual(
      new Set(["swap", "omit", "double", "transpose"]),
    );
    for (const e of all) {
      expect(generic.rules.some((r) => r.id === e.rule)).toBe(true);
      const total = e.difficultyParts.reduce((s, p) => s + p.amount, 0);
      expect(e.difficulty).toBe(Math.round(Math.min(5, Math.max(1, total)) * 10) / 10);
    }
  });
});

// ---- The kit ------------------------------------------------------------------------------

const lexicon = createLexicon({
  words: [
    ["食飯", ["sik6 faan6"]],
    ["屈辱", ["wat1 juk6"]],
    ["there", []],
    ["form", []],
  ],
  tags: { verb: "食屈走", particle: "啦喇" },
  readings: { 食: ["sik6"], 蝕: ["sik6"], 飯: ["faan6"] },
  freq: { 食: 468, 蝕: 30, 飯: 212 },
  freqFromCharacters: true,
});
const zh = { segment: longestMatch(lexicon), code: "yue" };
const view = (text: string) => readLine({ text, start: 0, end: 1 }, zh, lexicon);
const en = (text: string) => readLine({ text, start: 0, end: 1 }, { code: "en" }, lexicon);
const ctx = {
  lexicon,
  corpus: buildCorpus([]),
  rng: createRandom(1),
  measures: createMeasures([], [rarityMeasure(lexicon, zh.segment), spellingMeasure]),
} as unknown as RuleContext;
const texts = (targets: { start: number; text: string }[]) =>
  targets.map((t) => `${t.start}:${t.text}`);

describe("rule kit", () => {
  it("eachChar finds characters by set, tag, position and neighbors", () => {
    const line = view("食飯啦，走啦");
    expect(texts(R.eachChar({ is: "啦" })(line, ctx))).toEqual(["2:啦", "5:啦"]);
    expect(texts(R.eachChar({ is: { tag: "verb" } })(line, ctx))).toEqual(["0:食", "4:走"]);
    expect(texts(R.eachChar({ is: { tag: "particle" }, at: "clause-end" })(line, ctx))).toEqual([
      "2:啦",
      "5:啦",
    ]);
    expect(
      texts(
        R.eachChar({ is: { han: true, not: { tag: "particle" } }, after: { tag: "verb" } })(
          line,
          ctx,
        ),
      ),
    ).toEqual(["1:飯"]);
    // A neighbor test fails where there is no character: nothing comes before position 0.
    expect(texts(R.eachChar({ after: { not: "x" } })(view("走"), ctx))).toEqual([]);
  });

  it("gaps, text, spans and tokens", () => {
    expect(R.gaps({ after: { tag: "verb" } })(view("食飯走"), ctx).map((t) => t.start)).toEqual([
      1, 3,
    ]);
    expect(R.gaps({ at: "clause-end" })(view("走，食"), ctx).map((t) => t.start)).toEqual([1, 3]);
    expect(R.gaps({ at: "word-edge" })(view("食飯走"), ctx).map((t) => t.start)).toEqual([0, 2, 3]);
    expect(texts(R.text(["哈哈"])(view("哈哈哈"), ctx))).toEqual(["0:哈哈", "1:哈哈"]);
    expect(texts(R.spans({ max: 2, every: { not: "，" } })(view("ab，c"), ctx))).toEqual([
      "0:a",
      "0:ab",
      "1:b",
      "3:c",
    ]);
    expect(texts(R.tokens({ tag: "verb" })(view("食飯，走"), ctx))).toEqual(["3:走"]);
    expect(
      texts(R.tokens({ is: ["the"], ignoreCase: true })(en("The cat, the end."), ctx)),
    ).toEqual(["0:The", "9:the"]);
    expect(texts(R.tokens({ words: true })(en("Hi, you!"), ctx))).toEqual(["0:Hi", "4:you"]);
  });

  it("conditions: keepsWords, inWord and all", () => {
    // Both 屈 and 走 are verbs, but adding a word after 屈 would split 屈辱.
    const line = view("屈辱走");
    const found = R.gaps({ after: { tag: "verb" } })(line, ctx);
    expect(found.map((g) => g.start)).toEqual([1, 3]);
    expect(found.filter((g) => R.keepsWords()(g, line, ctx)).map((g) => g.start)).toEqual([3]);
    const words = en("I am here.");
    const letters = R.eachChar({ is: { letter: true } })(words, ctx);
    expect(
      letters
        .filter((t) => R.inWord({ minLength: 3 })(t, words, ctx))
        .map((t) => t.text)
        .join(""),
    ).toBe("here");
    expect(R.all(R.minSpoken(3), R.inWord())(letters[0]!, words, ctx)).toBe(true);
    expect(R.minSpoken(99)(letters[0]!, words, ctx)).toBe(false);
  });

  it("change helpers", () => {
    const t = (text: string, extra = {}) => ({ start: 0, end: chars(text), text, ...extra });
    const chars = (s: string) => Array.from(s).length;
    const reps = (list: { replacement: string }[]) => list.map((c) => c.replacement);
    expect(
      reps(
        R.replace([
          ["係", "系"],
          ["係", "喺"],
        ])(t("係"), view("係"), ctx),
      ),
    ).toEqual(["系", "喺"]);
    expect(reps(R.swapWithin(["啦喇嘞"])(t("喇"), view("喇"), ctx))).toEqual(["啦", "嘞"]);
    expect(
      reps(
        R.swapWithin([["their", "there", "they're"]], { ignoreCase: true })(
          t("Their"),
          en("Their"),
          ctx,
        ),
      ),
    ).toEqual(["There", "They're"]);
    expect(reps(R.insert("咗緊")(t(""), view(""), ctx))).toEqual(["咗", "緊"]);
    expect(R.transpose()(t("a", { after: "b" }), view("ab"), ctx)).toEqual([
      { end: 2, replacement: "ba", note: "neighbors swapped" },
    ]);
    expect(R.transpose()(t("a", { after: "a" }), view("aa"), ctx)).toEqual([]);
    expect(reps(R.sameSound({ minFreq: 20 })(t("食"), view("食"), ctx))).toEqual(["蝕"]);
    expect(R.matchCase("HELLO", "bye")).toBe("BYE");
    expect(R.matchCase("Hello", "bye")).toBe("Bye");
    expect(R.matchCase("hello", "Bye")).toBe("Bye");
  });

  it("counts syllables within sameWithin as the same sound, and leaves them to sameSound", () => {
    const readings = { 試: ["si3"], 事: ["si6"], 時: ["si4"] };
    const tones = createLexicon({
      words: Object.entries(readings),
      readings,
      freq: { 試: 50, 事: 200, 時: 300 },
      soundCost: (a, b) => (a === b ? 0 : /[36]$/.test(a) && /[36]$/.test(b) ? 0.02 : 0.1),
      soundIndex: { key: (s) => String(s.length), nearby: (o) => [String(o.length)] },
    });
    const line = readLine({ text: "試", start: 0, end: 1 }, zh, tones);
    const target = { start: 0, end: 1, text: "試", before: "", after: "" };
    const offered = (change: ReturnType<typeof R.sameSound>) =>
      Array.from(change(target, line, ctx), (s) => s.replacement);
    expect(offered(R.sameSound())).toEqual([]);
    expect(offered(R.sameSound({ sameWithin: 0.03 }))).toEqual(["事"]);
    expect(offered(R.soundAlike())).toEqual(["事", "時"]);
    expect(offered(R.soundAlike({ sameWithin: 0.03 }))).toEqual(["時"]);
  });

  it("misspells words the way people really do, commoner mistakes likelier", () => {
    const lexicon = createLexicon({
      misspellings: [
        ["knight", "nite", 3],
        ["knight", "night", 5000],
        ["a lot", "alot", 900],
      ],
    });
    expect(lexicon.misspellingsOf("knight").map((m) => m.text)).toEqual(["night", "nite"]);
    expect(lexicon.misspellingsOf("day")).toEqual([]);

    const plant = (text: string, words?: number) => {
      const rule = defineRule({
        id: "real",
        kind: "k",
        about: "Misspells.",
        where: R.tokens({ words: true }),
        change: R.misspelled(words ? { words } : {}),
      });
      const cue = { text, start: 0, end: 2 };
      return candidates(cue, ctxFor(packWith([rule]), lexicon), createRandom(1));
    };
    const one = plant("Knight, eat a lot");
    expect(one.map((e) => applyEdit("Knight, eat a lot", e))).toEqual([
      "Night, eat a lot",
      "Nite, eat a lot",
    ]);
    expect(one[0]!.weight).toBeGreaterThan(one[1]!.weight);
    // Several words in a row, joined into one.
    expect(plant("Knights eat a lot", 2).map((e) => applyEdit("Knights eat a lot", e))).toEqual([
      "Knights eat alot",
    ]);
  });

  describe("collocates", () => {
    let asked = 0;
    const own = createLexicon({
      words: ["我", "係", "為", "因", "因為", "佢", "淨", "喇"].map((w) => [w, []] as const),
      collocations: () => {
        asked++;
        return [
          ["淨", "係", 0.5],
          ["因", "為", 0.8],
          ["係", "因為", 0.4],
          ["我", "淨", 0.3],
          ["係", "喇", 0.3],
          ["佢", "佢", 0.9],
          ["為", "我", 0.1],
        ];
      },
    });
    const line = (text: string) =>
      readLine({ text, start: 0, end: 1 }, { ...zh, segment: longestMatch(own) }, own);
    const added = (text: string, at: number, options = {}) => {
      const l = line(text);
      const gap = R.gaps({ at: "word-edge" })(l, ctx).find((t) => t.start === at)!;
      return R.collocates(options)(gap, l, ctx).map((s) => [s.replacement, s.features!.bothSides]);
    };

    it("adds words that go with the one beside them, and says if they fit both sides", () => {
      expect(added("佢係", 1)).toEqual([["淨", 0]]);
      expect(added("我係", 1)).toEqual([["淨", 0.3]]);
      // 因 joins 為 into 因為, which 係 goes with and 我 does not.
      expect(added("我為佢", 1)).toContainEqual(["因", 0]);
      expect(added("係為佢", 1)[0]).toEqual(["因", 0.4]);
    });

    it("keeps the words it goes with from other typos", () => {
      const kept = (text: string, at: number, word: string) => {
        const l = line(text);
        const gap = R.gaps({ at: "word-edge" })(l, ctx).find((t) => t.start === at)!;
        return R.collocates()(gap, l, ctx).find((s) => s.replacement === word)!.keeps;
      };
      expect(kept("佢係", 1, "淨")).toEqual({ from: 1, to: 2 }); // 係, and not 佢
      expect(kept("我係", 1, "淨")).toEqual({ from: 0, to: 2 }); // both go with it
      expect(kept("我為佢", 1, "因")).toEqual({ from: 1, to: 2 });
      expect(kept("係為佢", 1, "因")).toEqual({ from: 0, to: 2 }); // 係 goes with 因為
    });

    it("leaves out weak pairs, doubled characters and what the rule refuses", () => {
      expect(added("為佢", 1)).toEqual([]);
      expect(added("佢", 1)).toEqual([]);
      expect(added("係佢", 1)).toContainEqual(["喇", 0]);
      expect(added("係佢", 1, { not: (w: string) => w === "喇" })).toEqual([["因為", 0]]);
      expect(added("係佢", 1, { limit: 1 })).toHaveLength(1);
    });

    it("reads the pairs once, and only when asked", () => {
      expect(asked).toBeLessThanOrEqual(1);
      expect(own.collocation("淨", "係")).toBe(0.5);
      expect(own.collocation("係", "淨")).toBe(0);
      expect(own.collocates("係", "before")).toEqual([{ word: "淨", strength: 0.5 }]);
      expect(own.collocates("走", "after")).toEqual([]);
      expect(asked).toBe(1);
      expect(createLexicon().collocation("淨", "係")).toBe(0);
    });
  });

  describe("usedAlike", () => {
    const own = createLexicon({
      words: ["我", "佢", "有", "冇", "錢", "事", "食", "好"].map((w) => [w, []] as const),
      freq: { 有: 900, 冇: 500, 食: 20, 我: 900 },
      collocations: () => [
        ["我", "有", 0.4],
        ["我", "冇", 0.3],
        ["有", "錢", 0.5],
        ["冇", "錢", 0.6],
        ["有", "事", 0.2],
        ["冇", "事", 0.4],
        ["我", "食", 0.5],
        ["食", "錢", 0.1],
        ["佢", "有", 0.4],
      ],
    });
    const swaps = (text: string, options = {}) => {
      const l = readLine({ text, start: 0, end: 1 }, { ...zh, segment: longestMatch(own) }, own);
      const t = R.tokens({ is: ["有"] })(l, ctx)[0]!;
      return R.usedAlike(options)(t, l, ctx);
    };

    it("finds words that go with the same ones on both sides, most alike first", () => {
      const like = own.usedLike("有");
      expect(like.map((c) => c.word)).toEqual(["冇", "食"]);
      expect(like[0]!.strength).toBeGreaterThan(0.7);
      expect(like[0]!.strength).toBeLessThanOrEqual(1);
      expect(own.usedLike("冇").find((c) => c.word === "有")!.strength).toBeCloseTo(
        like[0]!.strength,
      );
      expect(own.usedLike("好")).toEqual([]);
      expect(createLexicon().usedLike("有")).toEqual([]);
    });

    it("swaps one in where it goes with both neighbors, and says how well", () => {
      const [first, ...rest] = swaps("我有錢", { minFreq: 100 });
      expect(first).toMatchObject({ replacement: "冇", features: { bothSides: 0.3 } });
      expect(first!.keeps).toEqual({ from: 0, to: 3 });
      expect(rest).toEqual([]);
      // 佢 and 冇 are no pair here.
      expect(swaps("佢有錢")).toEqual([]);
      // At the edge of a line, the other side decides.
      expect(swaps("有事")[0]).toMatchObject({ features: { bothSides: 0.4 } });
      expect(swaps("有")).toEqual([]);
    });

    it("leaves out rare words, those less alike and what the rule refuses", () => {
      const words = (options = {}) => swaps("我有錢", options).map((s) => s.replacement);
      expect(words()).toEqual(["冇", "食"]);
      expect(words({ limit: 1 })).toEqual(["冇"]);
      expect(words({ minAlike: 0.82 })).toEqual(["冇"]);
      expect(words({ minAlike: (_: string, now: string) => (now === "冇" ? 1.1 : 0) })).toEqual([
        "食",
      ]);
      expect(words({ not: (w: string) => w === "冇" })).toEqual(["食"]);
      expect(words({ minFreq: 1000 })).toEqual([]);
    });
  });

  it("dropWord and doubleWord keep the spacing tidy", () => {
    const line = en("Go to the shop");
    const the = R.tokens({ is: ["the"] })(line, ctx)[0]!;
    const [dropped] = R.dropWord()(the, line, ctx);
    expect(
      applyEdit(line.text, {
        start: dropped!.start ?? the.start,
        end: dropped!.end ?? the.end,
        replacement: "",
      }),
    ).toBe("Go to shop");
    const last = en("Go to the shop");
    const shop = R.tokens({ is: ["shop"] })(last, ctx)[0]!;
    const [end] = R.dropWord()(shop, last, ctx);
    expect(
      applyEdit(last.text, {
        start: end!.start ?? shop.start,
        end: end!.end ?? shop.end,
        replacement: "",
      }),
    ).toBe("Go to the");
    const [twice] = R.doubleWord()(the, line, ctx);
    expect(
      applyEdit(line.text, {
        start: twice!.start!,
        end: twice!.end!,
        replacement: twice!.replacement,
      }),
    ).toBe("Go to the the shop");
  });

  it("difficulty parts explain themselves", () => {
    const raw = (start: number, end: number, replacement: string) => ({
      start,
      end,
      replacement,
      kind: "k",
      rule: "r",
      note: "",
      weight: 1,
      features: {},
    });
    // "from" → "form" leaves a real word; "from" → "frmo" does not.
    const line = en("Back from work");
    expect(R.ifShownIsWord(1, -0.5)(raw(6, 8, "or"), line, ctx)).toEqual({
      why: "still a real word",
      amount: 1,
    });
    expect(R.ifShownIsWord(1, -0.5)(raw(7, 9, "mo"), line, ctx)).toEqual({
      why: "not a word",
      amount: -0.5,
    });
    expect(R.ifShownIsWord(1)(raw(4, 5, ""), en("Back, from"), ctx)).toBeNull();
    expect(R.ifRare(-0.7)(raw(0, 1, "蝕"), view("食"), ctx)).toBeNull();
    expect(R.ifRare(-0.7)(raw(0, 1, "x"), view("食"), ctx)).toEqual({
      why: "rare replacement",
      amount: -0.7,
    });
    expect(R.perExtraChar(-0.3)(raw(0, 1, "abc"), line, ctx)).toBeCloseTo(-0.6);
    expect(R.perExtraChar(-0.3).why).toBe("bigger change");
  });
});

describe("parser and lexicon", () => {
  it("the default parser splits words with the built-in segmenter, in code points", () => {
    const line = readLine(
      { text: "𠮶個 ok, fine!", start: 0, end: 1 },
      { code: "en" },
      createLexicon(),
    );
    expect(
      line.tokens.map((t) => [t.text, t.start, t.end]).filter(([t]) => /[a-z]/.test(String(t))),
    ).toEqual([
      ["ok", 3, 5],
      ["fine", 7, 11],
    ]);
    const fine = line.tokens.find((t) => t.text === "fine")!;
    expect(fine.tags.has("clause-start") && fine.tags.has("clause-end")).toBe(true);
    expect(
      readLine({ text: "It's fine", start: 0, end: 1 }, { code: "en" }, createLexicon()).tokens[0]!
        .text,
    ).toBe("It's");
  });

  it("clauses break at punctuation, not at spaces, unless the pack says so", () => {
    const tags = (text: string, pack = { code: "en" } as { code: string; clauseBreaks?: RegExp }) =>
      readLine({ text, start: 0, end: 1 }, pack, createLexicon()).tokens.map(
        (t) =>
          `${t.text}:${t.tags.has("clause-start") ? "s" : ""}${t.tags.has("clause-end") ? "e" : ""}`,
      );
    expect(tags("Go home, now.\nThe well-known end")).toEqual([
      "Go:s",
      "home:e",
      ",:",
      "now:se",
      ".:e",
      "The:s",
      "well:", // the segmenter splits at the hyphen, but the hyphen does not end a clause
      "-:",
      "known:",
      "end:e",
    ]);
    expect(tags("It's 'fine'")).toEqual(["It's:se", "':", "fine:se", "':e"]);
    expect(tags("好 走", { code: "yue", clauseBreaks: /[\s\p{P}]/u })).toEqual(["好:se", "走:se"]);
  });

  it("longest-match splitting uses the lexicon and tags each word", () => {
    const line = view("食飯啦，ok");
    expect(line.tokens.map((t) => t.text)).toEqual(["食飯", "啦", "，", "ok"]);
    expect(line.tokens[1]!.tags.has("particle") && line.tokens[1]!.tags.has("clause-end")).toBe(
      true,
    );
    expect(line.tokens[2]!.tags.has("punctuation")).toBe(true);
    expect(line.tokenAt(1)!.text).toBe("食飯");
  });

  it("the lexicon answers word, tag, frequency and sound questions", () => {
    expect(lexicon.has("食飯") && !lexicon.has("飯食")).toBe(true);
    expect(lexicon.hasTag("食", "verb")).toBe(true);
    expect([...lexicon.withTag("particle")]).toEqual(["啦", "喇"]);
    expect(lexicon.freq("食飯")).toBe(212);
    expect(lexicon.freq("食")).toBe(468);
    expect(lexicon.freq("unknown")).toBe(0);
    expect(lexicon.sameSound("食")).toEqual(["蝕"]);
    const english = createLexicon({ freq: new Map([["the", 99]]) });
    expect(english.freq("the")).toBe(99);
    // Without freqFromCharacters, an unknown word is not given its letters' counts.
    expect(createLexicon({ freq: { t: 50, h: 50, e: 50 } }).freq("the")).toBe(0);
  });

  it("sound search finds close words, closest first", () => {
    // Syllables cost 0 when equal, 0.2 when they share a first letter, else 1.
    const sounds = createLexicon({
      words: [
        ["老祖", ["lou5 zou2"]],
        ["路做", ["lou6 zou6"]],
        ["好", ["hou2"]],
      ],
      soundCost: (a, b) => (a === b ? 0 : a[0] === b[0] ? 0.2 : 1),
      soundIndex: { key: (s) => String(s.length), nearby: (o) => [String(o.length)] },
    });
    const near = sounds.soundsLike([["lou6"], ["zou6"]], { maxDistance: 0.25 });
    expect(near.map((w) => w.term)).toEqual(["路做", "老祖"]);
    expect(near[1]!.distance).toBeCloseTo(0.2);
    expect(sounds.soundsLike([["lou6"], ["zou6"]], { exclude: "路做" }).map((w) => w.term)).toEqual(
      ["老祖"],
    );
    expect(createLexicon().soundsLike([["a"]])).toEqual([]);
  });

  it("sound search can ask every syllable to be close, not only the whole", () => {
    const sounds = createLexicon({
      words: [
        ["老祖", ["lou5 zou2"]],
        ["路人", ["lou6 jan4"]],
        ["鬼做", ["gwai2 zou6"]],
      ],
      soundCost: (a, b) => (a === b ? 0 : a[0] === b[0] ? 0.2 : 0.5),
      soundIndex: { key: (s) => String(s.length), nearby: (o) => [String(o.length)] },
    });
    const near = (maxSyllable?: number) =>
      sounds
        .soundsLike([["lou6"], ["zou6"]], {
          ...{ maxDistance: 0.25 },
          ...(maxSyllable != null && { maxSyllable }),
        })
        .map((w) => w.term);
    expect(near()).toHaveLength(3);
    expect(near(0.3)).toEqual(["老祖"]);
  });

  it("the corpus lists the letters used in the subtitles", () => {
    const c = buildCorpus([{ text: "ab, a!" }, { text: "c" }]);
    expect(c.letters).toEqual(["a", "b", "c"]);
    expect(c.charCount.get("a")).toBe(2);
  });
});
