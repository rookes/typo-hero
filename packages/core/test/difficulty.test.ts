// Difficulty by kind: a kind rates every typo it holds, unless a rule brings its own parts.
import { describe, expect, it } from "vitest";
import {
  API_VERSION,
  candidates,
  createLexicon,
  buildCorpus,
  createRandom,
  defineFactor,
  defineGamePack,
  editDistance,
  factors,
  likeness,
  prepareTrack,
  R,
  rateChange,
  setupPack,
  withReading,
  type DifficultyPart,
  type Edit,
  type Factor,
  type GamePack,
  type Rule,
} from "../src/index";
import { anyLanguage, generic } from "./fixtures/generic";

const drop: Rule = {
  id: "drop",
  kind: "omit",
  about: "Leaves out a letter.",
  where: R.eachChar({ is: { letter: true } }),
  change: R.drop(),
};

const packWith = (rules: Rule[], difficulty?: DifficultyPart | DifficultyPart[]): GamePack =>
  defineGamePack({
    apiVersion: API_VERSION,
    id: "test",
    name: "Test",
    language: anyLanguage,
    kinds: [{ id: "omit", label: "Dropped letter", ...(difficulty != null && { difficulty }) }],
    rules,
  });

// A slow cue, so the pack's reading speed adds nothing.
const cue = (text: string) => ({ text, start: 0, end: 30 });
const rated = (pack: GamePack, text = "abcd") =>
  candidates(cue(text), prepareTrack(setupPack(pack, createLexicon()), []), createRandom(1));

describe("difficulty by kind", () => {
  it("rates a rule's typos by its kind when the rule has no difficulty", () => {
    const edits = rated(packWith([drop], 4));
    expect(edits.length).toBeGreaterThan(0);
    expect(edits.every((e) => e.difficulty === 4)).toBe(true);
  });

  it("lets a rule's own difficulty replace its kind's", () => {
    const edits = rated(packWith([{ ...drop, difficulty: 1.5 }], 4));
    expect(edits.every((e) => e.difficulty === 1.5)).toBe(true);
  });

  it("falls back to 2.5 when neither the kind nor the rule rates", () => {
    expect(rated(packWith([drop])).every((e) => e.difficulty === 2.5)).toBe(true);
  });

  it("accepts a function that gives several reasons at once", () => {
    const byPlace: DifficultyPart = (edit) => [
      { why: "base", amount: 2 },
      { why: "first letter", amount: edit.start === 0 ? -1 : 0 },
      { why: "inside", amount: edit.start > 0 ? 1 : 0 },
    ];
    const [first, second] = rated(packWith([drop], byPlace));
    expect(first!.difficultyParts).toEqual([
      { why: "base", amount: 2 },
      { why: "first letter", amount: -1 },
    ]);
    expect(second!.difficulty).toBe(3);
  });

  it("adds the pack's shared parts to every kind", () => {
    const pack = { ...packWith([drop], 2), adjust: [R.part("everywhere", () => 0.5)] };
    expect(rated(pack).every((e) => e.difficulty === 2.5)).toBe(true);
  });

  describe("a typo that rules of several kinds make", () => {
    const dropAgain = { ...drop, id: "drop-again", kind: "slip" };
    const third = { ...drop, id: "drop-third", kind: "omit" };
    const packOf = (first: number, second: number, severalKinds?: number) =>
      defineGamePack({
        ...packWith([drop]),
        kinds: [
          { id: "omit", label: "Dropped letter", difficulty: first },
          { id: "slip", label: "Slip", difficulty: second },
        ],
        rules: [drop, dropAgain, third],
        ...(severalKinds != null && { severalKinds }),
      });

    it("keeps its first kind, and takes the hardest rating and a little more", () => {
      for (const [first, second] of [
        [2, 3],
        [3, 2],
      ] as const) {
        const edits = rated(packOf(first, second, 0.4));
        expect(edits).toHaveLength(rated(packWith([drop])).length);
        for (const edit of edits) {
          expect(edit).toMatchObject({ kind: "omit", rule: "drop", difficulty: 3.4 });
          expect(edit.alsoMadeBy).toEqual([{ kind: "slip", rule: "drop-again", factorValues: {} }]);
          expect(edit.difficultyParts).toEqual([
            { why: "base", amount: 3 },
            { why: "several kinds", amount: 0.4 },
          ]);
        }
      }
    });

    it("keeps the first rule's own rating, and adds only the extra", () => {
      const pack = packOf(2, 4, 0.4);
      const own = { ...pack, rules: [{ ...drop, difficulty: 1.5 }, dropAgain, third] };
      expect(rated(own).every((e) => e.difficulty === 1.9)).toBe(true);
    });

    it("stays on the scale, and is rated by its first kind alone by default", () => {
      expect(rated(packOf(4.9, 2, 0.4)).every((e) => e.difficulty === 5)).toBe(true);
      const alone = rated(packOf(2, 3));
      expect(alone.every((e) => e.difficulty === 2 && !e.alsoMadeBy)).toBe(true);
    });

    it("rejects a setting that is no number, or below 0", () => {
      for (const bad of [-1, Number.NaN]) expect(() => packOf(2, 3, bad)).toThrow(/severalKinds/);
    });
  });

  it("rejects a kind whose difficulty is not made of numbers, factors and functions", () => {
    expect(() => packWith([drop], ["hard"] as unknown as DifficultyPart[])).toThrow(
      /kind "omit": each "difficulty" part/,
    );
  });

  it("rates any change by its kind, whether or not a rule makes it", () => {
    const pack = packWith([drop], (edit) => (edit.replacement.length > 1 ? 4 : 2));
    const ctx = prepareTrack(setupPack(pack, createLexicon()), []);
    const change = { start: 1, end: 2, replacement: "xyz", kind: "omit" };
    expect(rateChange(cue("abcd"), change, ctx).difficulty).toBe(4);
    expect(rateChange(cue("abcd"), { ...change, replacement: "x" }, ctx).difficulty).toBe(2);
  });
});

describe("difficulty factors", () => {
  /** A factor that reads where the edit starts, and counts how often it reads. */
  const counting = () => {
    const seen = { reads: 0 };
    const factor: Factor = defineFactor({
      id: "place",
      about: "Where the typo starts.",
      settings: {
        perPlace: { value: 1, min: -2, max: 2, step: 0.1, about: "Added for each place in." },
      },
      read: (edit) => (seen.reads++, edit.start),
      rate: (start, s) => ({ why: "place", amount: start * s.perPlace! }),
    });
    return { factor, seen };
  };

  it("rates a kind from a factor with its settings, and keeps what the factor read", () => {
    const { factor } = counting();
    const edits = rated(packWith([drop], [1, R.use(factor, { perPlace: 0.5 })]));
    const third = edits.find((e) => e.start === 2)!;
    expect(third.difficultyParts).toEqual([
      { why: "base", amount: 1 },
      { why: "place", amount: 1 },
    ]);
    expect(third.difficulty).toBe(2);
    expect(third.factorValues).toEqual({ place: 2 });
  });

  it("fills in default settings and rejects unknown ones", () => {
    const { factor } = counting();
    expect(R.use(factor).settings).toEqual({ perPlace: 1 });
    expect(() => R.use(factor, { perPlaec: 1 })).toThrow(/no setting "perPlaec".*perPlace/);
  });

  it("checks how a factor is written", () => {
    const { factor } = counting();
    expect(() => defineFactor({ ...factor, id: "Place here" })).toThrow(/written like a variable/);
    const wide = { value: 5, min: 0, max: 2, step: 1, about: "Too big." };
    expect(() => defineFactor({ ...factor, settings: { wide } })).toThrow(/min ≤ value ≤ max/);
  });

  it("takes a formula that uses only the number read, the settings and clamp", () => {
    const { factor } = counting();
    const formula = "clamp(place * perPlace, 0, 3)";
    expect(defineFactor({ ...factor, reads: "place", formula }).formula).toBe(formula);
    expect(() => defineFactor({ ...factor, formula })).toThrow(/needs|with "reads" beside it/);
    expect(() => defineFactor({ ...factor, reads: "place", formula: "place * perWord" })).toThrow(
      /uses "perWord", but it may only use: place, perPlace, clamp/,
    );
  });

  it("rates a change with the features its rule would give it", () => {
    const pack = packWith([drop], [2, R.use(factors.readsNaturally, { ifOddly: -1, ifWell: 1 })]);
    const ctx = prepareTrack(setupPack(pack, createLexicon()), []);
    const change = { start: 1, end: 1, replacement: "x", kind: "omit" };
    expect(rateChange(cue("abcd"), change, ctx).difficulty).toBe(2);
    const rate = (reads: number) =>
      rateChange(cue("abcd"), { ...change, features: { reads } }, ctx).difficulty;
    expect([rate(0), rate(1)]).toEqual([1, 3]);
  });

  it("rejects a kind that uses the same factor twice", () => {
    const { factor } = counting();
    expect(() => packWith([drop], [R.use(factor), R.use(factor)])).toThrow(/"place" twice/);
  });

  it("reads a word-only factor once for each pair of words", () => {
    const seen = { reads: 0 };
    const byWord = defineFactor({
      id: "byWordProbe",
      about: "Reads the word.",
      byWord: true,
      settings: {},
      read: (_edit, _line, _ctx, { was }) => (seen.reads++, was ? 1 : 0),
      rate: () => null,
    });
    const pack = packWith([drop], [2, R.use(byWord)]);
    const ctx = prepareTrack(setupPack(pack, createLexicon()), []);
    const change = { start: 1, end: 2, replacement: "", kind: "omit" };
    rateChange(cue("abcd"), change, ctx);
    rateChange(cue("abcd"), change, ctx);
    expect(seen.reads).toBe(1);
  });

  it("reads word length, word edges and lines", () => {
    const pack = packWith(
      [drop],
      [
        2.5,
        R.use(factors.wordLength, { amountPerLetter: -0.5, usualLength: 3 }),
        R.use(factors.wordEdge, { atFirstLetter: -1, atLastLetter: -0.5 }),
      ],
    );
    const ctx = prepareTrack(setupPack(pack, createLexicon()), []);
    const rate = (start: number) =>
      rateChange(cue("abcd"), { start, end: start + 1, replacement: "", kind: "omit" }, ctx);
    expect(rate(0).factorValues).toEqual({ wordLength: 4, wordEdge: 1 });
    expect(rate(0).difficultyParts).toEqual([
      { why: "base", amount: 2.5 },
      { why: "longer word", amount: -0.5 },
      { why: "first letter", amount: -1 },
    ]);
    expect(rate(1).factorValues.wordEdge).toBe(0);
    expect(rate(3).factorValues.wordEdge).toBe(2);
  });

  it("rates a typo harder when it writes a form readers see all the time", () => {
    const pack = packWith(
      [drop],
      [2, R.use(factors.familiarForm, { maxAmount: 1.5, fadesAt: 0.8 })],
    );
    const lexicon = createLexicon({
      words: ["cat", "cot", "cut", "cit", "cet", "dog"].map((w) => [w, [w]] as const),
      // "cot" is the commonest word, "cut" in the middle, "cet" among the rarest.
      freq: { cot: 1000, dog: 800, cat: 600, cut: 300, cit: 20, cet: 10 },
    });
    const ctx = prepareTrack(setupPack(pack, lexicon), []);
    const rate = (replacement: string) =>
      rateChange(cue("cat"), { start: 1, end: 2, replacement, kind: "omit" }, ctx);
    const familiar = rate("o");
    expect(familiar.difficultyParts.map((p) => p.why)).toContain("familiar form");
    // Commoner forms add more; a form that is no word, or very rare, adds nothing.
    const amount = (e: ReturnType<typeof rate>) =>
      e.difficultyParts.find((p) => p.why === "familiar form")?.amount ?? 0;
    expect(amount(familiar)).toBeGreaterThan(amount(rate("u")));
    expect(amount(rate("u"))).toBeGreaterThan(0);
    expect(amount(rate("e"))).toBe(0);
    expect(amount(rate("q"))).toBe(0);
  });

  it("rates a typo easier in a word everyone knows, but not text added or left out", () => {
    const pack = packWith(
      [drop],
      [3, R.use(factors.everydayWord, { amount: -1, knownTo: 0.2, fadesAt: 0.7 })],
    );
    const lexicon = createLexicon({
      words: ["cat", "cut", "cog", "dog"].map((w) => [w, [w]] as const),
      freq: { cat: 1000, cut: 500, dog: 200, cog: 10 },
    });
    const ctx = prepareTrack(setupPack(pack, lexicon), []);
    const rate = (word: string, replacement: string, start = 1, end = 2) =>
      rateChange(cue(word), { start, end, replacement, kind: "omit" }, ctx).difficulty;
    expect(rate("cat", "x")).toBe(2);
    // The commoner the word, the easier; a rare or unknown one changes nothing.
    expect(rate("cut", "x")).toBeGreaterThanOrEqual(rate("cat", "x"));
    expect(rate("dog", "x")).toBeGreaterThan(rate("cut", "x"));
    expect(rate("dog", "x")).toBeLessThan(3);
    expect(rate("xyz", "q")).toBe(3);
    // There is no wrong form to see where text is missing, or was put in.
    expect(rate("cat", "")).toBe(3);
    expect(rate("cat", "x", 1, 1)).toBe(3);
  });

  it("rates a typo harder the more naturally its line still reads", () => {
    const { readsNaturally } = factors;
    const amount = (reads: number) => {
      const { settings } = R.use(readsNaturally, { ifOddly: -1, ifWell: 1, oddly: 0.4, well: 0.8 });
      return (readsNaturally.rate(reads, settings) as { amount: number } | null)?.amount ?? 0;
    };
    expect([0, 0.4, 0.6, 0.8, 1].map((x) => Math.round(amount(x) * 100) / 100 + 0)).toEqual([
      -1, -1, 0, 1, 1,
    ]);
    // It says nothing of a typo no rule measured.
    const pack = packWith([drop], [3, R.use(readsNaturally)]);
    const ctx = prepareTrack(setupPack(pack), []);
    const change = { start: 1, end: 1, replacement: "x", kind: "omit" };
    expect(rateChange(cue("cat"), change, ctx).difficulty).toBe(3);
  });

  it("rates a typo easier in a short phrase, or where a phrase starts", () => {
    const rate = (text: string, start: number, part: ReturnType<typeof R.use>) => {
      const ctx = prepareTrack(setupPack(packWith([drop], [3, part])), []);
      const change = { start, end: start + 1, replacement: "", kind: "omit" };
      return rateChange(cue(text), change, ctx).difficulty;
    };
    const short = R.use(factors.shortPhrase, { amount: -2, longEnough: 5 });
    expect(rate("ab", 0, short)).toBe(1);
    expect(rate("abcdefg", 0, short)).toBe(3);
    expect(rate("abcd", 0, short)).toBe(2);
    // Only its own phrase counts, however long the line.
    expect(rate("abcdefg, xy", 9, short)).toBe(1);
    const start = R.use(factors.phraseStart, { amount: -1 });
    expect(rate("abcd, xyz", 6, start)).toBe(2);
    expect(rate("abcd, xyz", 7, start)).toBe(3);
    // The start of a line has a factor of its own.
    expect(rate("abcd, xyz", 0, start)).toBe(3);
  });

  it("falls for a change of more than one character", () => {
    const rate = (from: number, to: number, replacement: string) => {
      const bigger = R.use(factors.biggerChange, { perCharacter: -0.5 });
      const ctx = prepareTrack(setupPack(packWith([drop], [3, bigger])), []);
      const change = { start: from, end: to, replacement, kind: "omit" };
      return rateChange(cue("abcdefg"), change, ctx).difficulty;
    };
    expect(rate(1, 2, "x")).toBe(3);
    expect(rate(1, 3, "xy")).toBe(2.5);
    // The longer of the two texts counts.
    expect(rate(1, 2, "xyz")).toBe(2);
    expect(rate(1, 4, "")).toBe(2);
  });

  it("can compare only what a typo changes, however long its word", () => {
    const alike = (of: "word" | "change") =>
      likeness({
        id: "alike",
        measure: "spelling",
        of,
        about: "How alike it is.",
        alike: "alike",
        different: "different",
        neutralDistance: 0.5,
      });
    const rate = (word: string, of: "word" | "change") => {
      const ctx = prepareTrack(setupPack(packWith([drop], [3, R.use(alike(of))])), []);
      const change = { start: 0, end: 1, replacement: "x", kind: "omit" };
      return rateChange(cue(word), change, ctx).difficulty;
    };
    expect(rate("cataloging", "word")).toBeGreaterThan(rate("cat", "word"));
    expect(rate("cataloging", "change")).toBe(rate("cat", "change"));
  });

  it("rates a typo easier at the start of a line, and a little easier at the end", () => {
    const pack = packWith(
      [drop],
      [
        3,
        R.use(factors.lineStart, { first: -1, near: -0.3, nearby: 2 }),
        R.use(factors.lineEnd, { last: -0.4 }),
      ],
    );
    const ctx = prepareTrack(setupPack(pack, createLexicon()), []);
    const at = (text: string, start: number, end = start + 1) => {
      const { difficulty } = rateChange(
        cue(text),
        { start, end, replacement: "", kind: "omit" },
        ctx,
      );
      return Math.round(difficulty * 10) / 10;
    };
    // Places are words, and any letter of the first word is at the start.
    const words = "one two three four five six";
    expect([at(words, 0), at(words, 2)]).toEqual([2, 2]);
    expect([at(words, 4), at(words, 8), at(words, 14)]).toEqual([2.7, 2.7, 3]);
    expect(at(words, 24)).toBe(2.6);
    // In Chinese every character is a place, whatever words they make; marks are not.
    const han = "「我哋一齊去睇戲。」";
    expect([1, 2, 3, 4, 7].map((k) => at(han, k))).toEqual([2, 2.7, 2.7, 3, 2.6]);
    // A line of one word is both.
    expect(at("one", 1)).toBe(1.6);
  });

  it("rates a typo easier the rarer its text is than the text it replaces", () => {
    const pack = packWith(
      [drop],
      [3, R.use(factors.rarerText, { amount: -1, noGap: 0.1, fullGap: 0.5 })],
    );
    const lexicon = createLexicon({
      words: ["cat", "cot", "cut"].map((w) => [w, [w]] as const),
      freq: { cat: 1000, cot: 900, cut: 1 },
    });
    const ctx = prepareTrack(setupPack(pack, lexicon), []);
    const rate = (replacement: string, text = "cat") =>
      rateChange(cue(text), { start: 0, end: 3, replacement, kind: "omit" }, ctx).difficulty;
    expect(rate("qqq")).toBe(2); // no word at all
    expect(rate("cut")).toBeLessThan(rate("cot"));
    // Commoner text, and text left out, change nothing.
    expect(rate("cat", "cut")).toBe(3);
    expect(rate("")).toBe(3);
  });

  it("ranks the words of the subtitles being played", () => {
    const corpus = buildCorpus([{ text: "The cat and the dog." }, { text: "THE END" }]);
    expect(corpus.wordRank("the")).toBe(1);
    expect(corpus.wordRank("The")).toBe(1);
    expect(corpus.wordRank("cat")).toBeGreaterThan(1);
    expect(corpus.wordRank("bird")).toBeNull();
  });
});

describe("edit distance with costs", () => {
  const ch = (s: string) => [...s];

  it("counts every change as one by default", () => {
    expect(editDistance(ch("but"), ch("bust"))).toBe(1);
    expect(editDistance(ch("the"), ch("teh"))).toBe(1);
    expect(editDistance(ch(""), ch("abc"))).toBe(3);
  });

  it("uses the costs given for each kind of change", () => {
    const costs = {
      change: () => 0.5,
      add: (c: string) => (c === "u" ? 0.25 : 1),
      remove: () => 2,
      swap: () => 0.1,
    };
    expect(editDistance(ch("but"), ch("bat"), costs)).toBe(0.5);
    expect(editDistance(ch("but"), ch("buut"), costs)).toBe(0.25);
    expect(editDistance(ch("buut"), ch("but"), costs)).toBe(2);
    expect(editDistance(ch("the"), ch("teh"), costs)).toBe(0.1);
    expect(editDistance(ch("ab"), ch(""), costs)).toBe(4);
  });
});

describe("ratings in play", () => {
  const edit = (difficulty: number): Edit => ({
    start: 0,
    end: 1,
    replacement: "x",
    kind: "a",
    rule: "a",
    note: "",
    weight: 1,
    features: {},
    difficulty,
    difficultyParts: [{ why: "base", amount: difficulty }],
    factorValues: {},
  });

  it("come mostly from the reading: the typo itself adds up to 1.6", () => {
    const gentle = { speed: 0, level: 0 };
    expect([1, 3, 5].map((d) => withReading(edit(d), gentle).difficulty)).toEqual([1, 1.8, 2.6]);
    const fast = withReading(edit(3), { speed: 2, level: 0.7 });
    expect(fast.difficulty).toBe(4.5);
    // The parts still add up to the rating, so it can be explained.
    expect(fast.difficultyParts.reduce((sum, p) => sum + p.amount, 0)).toBeCloseTo(4.5);
    expect(withReading(edit(5), { speed: 3.5, level: 1 }).difficulty).toBe(5);
  });

  it("are the typo's own where nothing says how hard the reading is, as in Hunt", () => {
    expect(withReading(edit(4), null)).toEqual(edit(4));
  });

  it("can be tuned by the pack, within reason", () => {
    expect(withReading(edit(3), { speed: 1, level: 0 }, { typoShare: 1 }).difficulty).toBe(4);
    expect(() =>
      defineGamePack({ ...generic, reading: { easy: 3, hard: 6, typoShare: 2 } }),
    ).toThrow(/typoShare/);
  });
});
