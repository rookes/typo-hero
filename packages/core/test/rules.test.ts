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

  it("a rule may keep only some of its typos for the easy fruits", () => {
    const rule: Rule = {
      id: "x",
      kind: "k",
      about: "Writes an a as an e, or as two of them.",
      where: R.eachChar({ is: "a" }),
      change: () => [{ replacement: "e" }, { replacement: "ee" }],
      upToLevel: (_target, { replacement }) => (replacement.length > 1 ? 2 : undefined),
    };
    const made = candidates(
      { text: "cat", start: 0, end: 30 },
      ctxFor(packWith([rule])),
      createRandom(1),
    );
    expect(Object.fromEntries(made.map((e) => [e.replacement, e.upToLevel]))).toEqual({
      e: undefined,
      ee: 2,
    });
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
    expect(() => defineRule({ ...ok, upToLevel: 6 } as unknown as Rule)).toThrow(
      /a level from 1 to 5/,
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

  it("takes a word's sound from the dictionary, and a character's from its main reading", () => {
    // 期 has a second reading, which it never has in 假期.
    const readings = {
      假: ["gaa3"],
      期: ["kei4", "gei1"],
      基: ["gei1"],
      家: ["gaa1"],
      奇: ["kei4", "gei1"],
    };
    const words: [string, string[]][] = [
      ["假期", ["gaa3 kei4"]],
      ["家基", ["gaa3 gei1"]],
    ];
    for (const [ch, list] of Object.entries(readings)) words.push([ch, list]);
    const sounds = createLexicon({
      ...{ words, readings, freq: { 家基: 50, 奇: 50 } },
      soundCost: (a, b) => (a === b ? 0 : 1),
      soundIndex: { key: (s) => String(s.length), nearby: (o) => [String(o.length)] },
    });
    const own = { segment: longestMatch(sounds), code: "yue" };
    const offered = (text: string) => {
      const line = readLine({ text, start: 0, end: 1 }, own, sounds);
      const target = { start: 0, end: text.length, text, before: "", after: "" };
      return Array.from(R.soundAlike()(target, line, ctx), (s) => s.replacement);
    };
    expect(offered("假期")).toEqual([]);
    expect(offered("基")).toEqual([]);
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

  describe("how words are used", () => {
    let asked = 0;
    // 我 and 佢 are said before 有 and 冇, which go with 錢. 食 starts phrases but never follows 我.
    const own = createLexicon({
      words: ["我", "佢", "有", "冇", "冇有", "錢", "食", "好", "因", "為", "因為"].map(
        (w) => [w, []] as const,
      ),
      freq: { 我: 900, 有: 900, 冇: 500, 冇有: 5, 因為: 90, 食: 20, 好: 100, 為: 40 },
      collocations: () => {
        asked++;
        return {
          words: [
            ["", 400, 400],
            ["我", 200, 200],
            ["佢", 40, 40],
            ["有", 200, 200],
            ["冇", 100, 100],
            ["錢", 200, 200],
            ["食", 50, 50],
            ["好", 50, 50],
            ["為", 40, 40],
            ["因為", 60, 60],
            ["*", 100, 100],
          ],
          pairs: [
            ["", "我", 180],
            ["我", "有", 120],
            ["有", "錢", 110],
            ["錢", "", 190],
            ["我", "冇", 60],
            ["冇", "錢", 70],
            ["", "佢", 30],
            ["佢", "因為", 30],
            ["因為", "有", 25],
            ["", "食", 40],
            ["*", "有", 40],
          ],
          alike: [
            ["有", "食", 0.4],
            ["有", "冇", 0.9],
            ["冇", "有", 0.9],
            ["我", "佢", 0.8],
            ["佢", "我", 0.8],
          ],
        };
      },
    });
    const line = (text: string) =>
      readLine({ text, start: 0, end: 1 }, { ...zh, segment: longestMatch(own) }, own);
    const track = ctxFor(
      packWith(generic.rules.slice(0, 1), ["swap", "omit", "double", "transpose"]),
      own,
    );
    const ctx = { ...track, rng: createRandom(1) };
    /** What a change makes of the first target it is given, as whole lines. */
    const results = (
      text: string,
      where: ReturnType<typeof R.tokens>,
      change: ReturnType<typeof R.collocates>,
    ) => {
      const l = line(text);
      return where(l, ctx).flatMap((t) =>
        change(t, l, ctx).map((s) => ({
          ...s,
          text: applyEdit(text, {
            start: s.start ?? t.start,
            end: s.end ?? t.end,
            replacement: s.replacement,
          }),
        })),
      );
    };
    const texts = (...of: Parameters<typeof results>) => results(...of).map((s) => s.text);

    it("counts are read once, and only when asked for", () => {
      const before = asked;
      expect(own.timesSaid("我")).toBe(200);
      expect(own.timesSaid("冇有")).toBe(0);
      own.collocation("我", "有");
      expect(asked - before).toBeLessThanOrEqual(1);
      expect(asked).toBe(1);
      expect(createLexicon().collocation("我", "有")).toBe(0);
      expect(createLexicon().timesSaid("我")).toBe(0);
      expect(createLexicon().usedLike("有")).toEqual([]);
    });

    it("tells pairs people say from pairs they do not", () => {
      expect(own.collocation("我", "有")).toBeGreaterThan(0.7);
      expect(own.collocation("有", "我")).toBeLessThan(0.3);
      // The edge of a phrase is a neighbor like any other.
      expect(own.collocation("", "我")).toBeGreaterThan(0.6);
      expect(own.collocation("", "錢")).toBeLessThan(0.2);
      // 佢 was never counted before 有, but 我 was, which is used like it.
      expect(own.collocation("佢", "有")).toBeGreaterThan(0.5);
      expect(own.collocation("好", "有")).toBeLessThan(own.collocation("佢", "有"));
      // A word that was not counted is taken for any rare one.
      expect(own.collocation("叮", "有")).toBe(own.collocation("噹", "有"));
      expect(own.collocation("叮", "有")).toBeGreaterThan(0.5);
    });

    it("lists the words said beside a word, and those used like it", () => {
      expect(own.collocates("錢", "before")).toEqual(["有", "冇"]);
      expect(own.collocates("我", "after")).toEqual(["有", "冇"]);
      expect(own.collocates("好", "after")).toEqual([]);
      expect(own.usedLike("有").map((c) => c.word)).toEqual(["冇", "食"]);
      expect(own.usedLike("好")).toEqual([]);
    });

    it("collocates offers the companions of the words on both sides", () => {
      const gap = R.gaps({ at: "word-edge" });
      expect(texts("我錢", gap, R.collocates())).toEqual(
        expect.arrayContaining(["我有錢", "我冇錢"]),
      );
      expect(texts("我錢", gap, R.collocates({ among: 1 }))).not.toContain("我冇錢");
    });

    it("readsWell keeps what still reads naturally, and says how well", () => {
      const add = R.readsWell(R.collocates(), { min: 0.6 });
      const [best] = results("我錢", R.gaps({ at: "word-edge" }), add);
      expect(best!.features!.reads).toBeGreaterThanOrEqual(0.6);
      // It relies on the words on both sides, so no other typo may change them.
      expect(best!.keeps).toEqual({ from: 0, to: 2 });
      const drop = (text: string, word: string) =>
        texts(text, R.tokens({ is: [word] }), R.readsWell(R.drop(), { min: 0.4 }));
      expect(drop("我有錢", "我")).toEqual([]);
      expect(drop("好我有錢", "好")).toEqual(["我有錢"]);
      expect(
        texts(
          "我錢",
          R.gaps({ at: "word-edge" }),
          R.readsWell(R.collocates(), { min: 0.6, limit: 1 }),
        ),
      ).toHaveLength(1);
      expect(
        texts("我錢", R.gaps({ at: "word-edge" }), R.readsWell(R.collocates(), { min: () => 1 })),
      ).toEqual([]);
    });

    it("asOftenAsSaid makes a word likelier the more often it is said there", () => {
      const gap = R.gaps({ at: "word-edge" });
      const all = results("我錢", gap, R.asOftenAsSaid(R.collocates()));
      const weightOf = (text: string) => all.find((s) => s.text === text)!.weight!;
      expect(weightOf("我有錢")).toBeGreaterThan(weightOf("我冇錢"));
      expect(texts("我錢", gap, R.asOftenAsSaid(R.collocates(), { limit: 1 }))).toContain("我有錢");
    });

    it("readsWell can rate a change without making it any less likely", () => {
      const drop = (likely: boolean) =>
        results(
          "好我有錢",
          R.tokens({ is: ["好"] }),
          R.readsWell(R.drop(), { min: 0.4, likely }),
        )[0]!;
      const [slip, mishearing] = [drop(true), drop(false)];
      expect(mishearing.features!.reads).toBe(slip.features!.reads);
      expect(mishearing.features!.reads).toBeLessThan(1);
      expect(mishearing.weight! / slip.weight!).toBeCloseTo(1 / slip.features!.reads!, 2);
    });

    it("reads a character that joins its neighbor as the word they make", () => {
      const l = line("佢為有");
      const alone = R.reads({ start: 1, end: 1, replacement: "好" }, l);
      const joined = R.reads({ start: 1, end: 1, replacement: "因" }, l);
      expect(joined).toBeGreaterThan(0.5);
      expect(joined).toBeGreaterThan(alone);
      // Letters that make no word people say read as nothing.
      expect(R.reads({ start: 1, end: 2, replacement: "叮噹" }, l)).toBe(0);
      expect(R.reads({ start: 1, end: 2, replacement: "，" }, l)).toBe(0);
    });

    it("usedAlike swaps a word for one used in the same places", () => {
      const swap = (options = {}) =>
        texts("我有錢", R.tokens({ is: ["有"] }), R.usedAlike(options));
      expect(swap()).toEqual(["我冇錢", "我食錢"]);
      expect(swap({ minSaid: 80 })).toEqual(["我冇錢"]);
      expect(swap({ minSaid: 500 })).toEqual([]);
      expect(swap({ minAlike: 0.5 })).toEqual(["我冇錢"]);
      expect(swap({ minAlike: (_: string, now: string) => (now === "冇" ? 1.1 : 0) })).toEqual([
        "我食錢",
      ]);
      expect(swap({ not: (w: string) => w === "冇" })).toEqual(["我食錢"]);
    });

    it("shorter and longer turn a word into another that people say", () => {
      expect(texts("佢因為有", R.tokens({ is: ["因為"] }), R.shorter())).toEqual(["佢為有"]);
      expect(texts("佢為有", R.tokens({ is: ["為"] }), R.longer())).toEqual(["佢因為有"]);
      expect(texts("佢為有", R.tokens({ is: ["為"] }), R.longer({ minSaid: 61 }))).toEqual([]);
      // 冇有 is in the dictionary, but nobody says it.
      expect(texts("我冇錢", R.tokens({ is: ["冇"] }), R.longer())).toEqual([]);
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
