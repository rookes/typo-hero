// Last Word: finding endings, matching what players type, judging guesses, and the round.
// The chart here is made up, since nothing in the core may depend on one language.
import { describe, expect, it } from "vitest";
import {
  API_VERSION,
  buildLastWord,
  compareEnding,
  contextStart,
  createLastWord,
  createRandom,
  defineStandard,
  findEndings,
  LAST_WORD,
  canMatch,
  changesEnding,
  matchParticles,
  respellLine,
  standardRules,
  type Cue,
  type LastWordLine,
  type ParticleChart,
} from "../src/index";

const chart: ParticleChart = {
  particles: [
    { text: "啦", syllable: "laa", tone: "1", also: ["la1"] },
    { text: "喇", syllable: "laa", tone: "3", also: ["la3"] },
    { text: "嘞", syllable: "laak", tone: "3" },
    { text: "㗎", syllable: "gaa", tone: "3", also: ["ga3"] },
    { text: "啊", syllable: "aa", tone: "3" },
    { text: "咩", syllable: "me", tone: "1", alwaysLast: true },
    { text: "下", syllable: "haa", tone: "6", onlyInCompounds: true },
    { text: "哇", syllable: "waa", tone: "5" },
  ],
  compounds: ["下哇"],
};
const endings = (text: string) => findEndings(text, chart).map((e) => e.text);

describe("finding endings", () => {
  it("takes every particle that closes the line, and says where they are", () => {
    expect(findEndings("唔得㗎喇！", chart)).toEqual([
      { from: 2, to: 4, text: "㗎喇", particles: ["㗎", "喇"] },
    ]);
    expect(endings("我唔知")).toEqual([]);
  });

  it("finds the endings before a comma too, each in its place", () => {
    expect(endings("好啦，我明喇")).toEqual(["啦", "喇"]);
    expect(endings("係啊\n-快啲啦")).toEqual(["啊", "啦"]);
    expect(findEndings("好啦，我明喇", chart).map((e) => e.from)).toEqual([1, 5]);
  });

  it("leaves out interjections: a line, or a clause, of nothing but particles", () => {
    expect(endings("啊！")).toEqual([]);
    expect(endings("㗎喇？")).toEqual([]);
    expect(endings("啊，你嚟喇")).toEqual(["喇"]);
  });

  it("tells whether a change touches an ending, also in an interjection", () => {
    const changes = (was: string, now: string) => changesEnding(was, now, chart);
    // 咩 is a particle between two others as well, and a word after 做.
    expect(changes("你走㗎咩啊？", "你走喇咩啊？")).toBe(true);
    expect(changes("你做咩啊？", "你做乜啊？")).toBe(false);
    expect(changes("好啦，我明喇", "好喇，我明喇")).toBe(true);
    expect(changes("我明喇", "我明")).toBe(true);
    expect(changes("我明", "我明喇")).toBe(true);
    expect(changes("我明喇", "我明㗎喇")).toBe(true);
    expect(changes("啊！我明喇", "喇！我明喇")).toBe(true);
    // Elsewhere in the line, or beside the ending.
    expect(changes("好啦，我明喇", "好啦，你明喇")).toBe(false);
    expect(changes("我明喇", "我明白喇")).toBe(false);
  });

  it("counts a particle that needs a compound only in one", () => {
    expect(endings("睇下")).toEqual([]);
    expect(endings("睇下啦")).toEqual(["啦"]);
    expect(endings("走咗下哇？")).toEqual(["下哇"]);
  });

  it("knows a word from a particle that always comes last", () => {
    expect(endings("你做咩啊？")).toEqual(["啊"]);
    expect(endings("你走㗎咩？")).toEqual(["㗎咩"]);
  });

  it("counts a particle that asks only before a question mark, and never after a given word", () => {
    const asking = { text: "咩", syllable: "me", tone: "1", alwaysLast: true, asks: true };
    const particles = chart.particles.map((p) =>
      p.text === "咩" ? { ...asking, notAfter: ["做"] } : p,
    );
    const found = (text: string) => findEndings(text, { particles }).map((e) => e.text);
    expect(found("你唔信咩？")).toEqual(["咩"]);
    expect(found("你走㗎咩！？」")).toEqual(["㗎咩"]);
    expect(found("唔係咩?\n係啊")).toEqual(["咩", "啊"]);
    expect(found("如果我想啲咩…")).toEqual([]);
    expect(found("想啲咩 係咪？")).toEqual([]);
    expect(found("你想做咩？")).toEqual([]);
  });

  it("does not end a clause where a quotation opens", () => {
    expect(endings("借畀你㗎《書》呢")).toEqual([]);
    expect(endings("我講「快啲啦」，得喇")).toEqual(["啦", "喇"]);
  });

  it("ends clauses where the language does", () => {
    expect(findEndings("好啦 走喇", chart, /[\s，]/u).map((e) => e.text)).toEqual(["啦", "喇"]);
    expect(findEndings("好啦 ", chart).map((e) => [e.from, e.to])).toEqual([[1, 2]]);
  });
});

describe("matching what a player types", () => {
  const typed = (text: string) => matchParticles(text, chart).map((p) => p.join(""));

  it("narrows by syllable, then by tone", () => {
    expect(typed("laa")).toEqual(["啦", "喇", "嘞"]);
    expect(typed("laa3")).toEqual(["喇"]);
    expect(typed("3")).toEqual(["喇", "嘞", "㗎", "啊"]);
    expect(typed("")).toEqual([]);
    expect(typed("xyz")).toEqual([]);
  });

  it("takes other spellings, capitals, and the particle itself", () => {
    expect(typed("la3")).toEqual(["喇"]);
    expect(typed("LAA1")).toEqual(["啦"]);
    expect(typed("喇")).toEqual(["喇"]);
  });

  it("takes several typed together", () => {
    expect(matchParticles("gaa3 laa3", chart)).toEqual([["㗎", "喇"]]);
    expect(typed("ga3la")).toEqual(["㗎啦", "㗎喇", "㗎嘞"]);
    expect(typed("㗎喇")).toEqual(["㗎喇"]);
  });

  it("needs no tones, and applies any that are given", () => {
    expect(typed("gaalaa")).toEqual(["㗎啦", "㗎喇", "㗎嘞"]);
    expect(typed("gaa3laa")).toEqual(["㗎啦", "㗎喇", "㗎嘞"]);
    expect(typed("gaalaa1")).toEqual(["㗎啦"]);
    expect(typed("gaa1laa")).toEqual([]);
    expect(typed("laagaame")).toEqual(["啦㗎咩", "喇㗎咩"]);
  });

  it("reads as few particles as it can, unless a space parts them", () => {
    // "la" and "aa" are both readings, but "laa" is one particle.
    expect(typed("laa").every((p) => [...p].length === 1)).toBe(true);
    expect(typed("la aa")).toEqual(["啦啊", "喇啊"]);
    expect(typed("gaa laa3")).toEqual(["㗎喇"]);
    expect(typed("  ")).toEqual([]);
  });

  it("can say quickly whether anything matches, and always agrees", () => {
    const keys = [..."laagek13 "];
    let texts = [""];
    for (let n = 0; n < 5; n++) {
      texts = texts.flatMap((text) => [...new Set(keys)].map((key) => text + key));
      // Every short text, then a spread of the longer ones.
      texts = texts.filter((_, i) => texts.length < 400 || i % 7 === 0);
      for (const text of texts)
        expect(canMatch(text, chart), text).toBe(matchParticles(text, chart).length > 0);
    }
    expect(canMatch("gaalaagaalaa", chart)).toBe(true);
    // No more than can be typed at once.
    expect(canMatch("gaalaagaalaagaa", chart)).toBe(false);
  });

  it("puts the commonest endings first, then those made of common particles", () => {
    const counts = { 喇: 90, 啦: 70, 啊: 80, 㗎喇: 5, 㗎啦: 9 };
    const list = (text: string) =>
      matchParticles(text, { ...chart, counts }).map((p) => p.join(""));
    expect(list("laa")).toEqual(["喇", "啦", "嘞"]);
    expect(list("gaalaa")).toEqual(["㗎啦", "㗎喇", "㗎嘞"]);
    expect(list("aalaa")).toEqual(["啊喇", "啊啦", "啊嘞"]);
  });
});

describe("comparing a guess", () => {
  const clues = (guess: string, said: string) => {
    const result = compareEnding([...guess], [...said], chart);
    return [result.right, result.count, result.particles.map((p) => p.clue)];
  };

  it("says what was right about each particle", () => {
    expect(clues("喇", "喇")).toEqual([true, "same", ["right"]]);
    expect(clues("啦", "喇")).toEqual([false, "same", ["syllable"]]);
    expect(clues("啊", "喇")).toEqual([false, "same", ["tone"]]);
    expect(clues("咩", "喇")).toEqual([false, "same", ["neither"]]);
  });

  it("lines a guess of another length up where it fits best", () => {
    expect(clues("喇", "㗎喇")).toEqual([false, "more", ["right"]]);
    expect(clues("㗎喇", "喇")).toEqual([false, "fewer", ["neither", "right"]]);
    expect(compareEnding(["㗎", "啦"], ["喇"], chart).particles).toEqual([
      { text: "㗎", clue: "neither", said: null },
      { text: "啦", clue: "syllable", said: "喇" },
    ]);
  });
});

/** Lines a second apart, each two seconds long, unless a start is given. */
const cuesOf = (texts: string[]): Cue[] =>
  texts.map((text, i) => ({ start: i * 3, end: i * 3 + 2, text }));

describe("the scene before a line", () => {
  it("reaches back a few lines, but not over a silence or too long a time", () => {
    const cues = cuesOf(["一", "二", "三", "四", "五啊"]);
    expect(contextStart(cues, 4)).toBe(1);
    expect(contextStart(cues, 0)).toBe(0);
    const apart = cues.map((c, i) => (i < 3 ? c : { ...c, start: c.start + 9, end: c.end + 9 }));
    expect(contextStart(apart, 4)).toBe(3);
    const slow = [
      { start: 0, end: 10, text: "一" },
      { start: 10, end: 14, text: "二啊" },
    ];
    expect(contextStart(slow, 1)).toBe(1);
    // A very short line needs more before it, even from over a silence.
    const short = [
      { start: 0, end: 2, text: "一" },
      { start: 5, end: 5.8, text: "二啊" },
    ];
    expect(contextStart(short, 1)).toBe(0);
    expect(contextStart(short, 1, 1)).toBe(1);
    // Nor over the start of the scene, where the track gives it.
    expect(contextStart(cues, 4, 3)).toBe(3);
  });
});

describe("building a round", () => {
  const story = cuesOf([
    ...Array.from({ length: 30 }, (_, i) => `第${i}句啊`),
    "走喇",
    "快啲啦",
    "唔得㗎",
    "係咩",
    "冇喇，走啦",
    "啊！",
    "唔知",
  ]);
  const build = (seed: number, extra = {}) =>
    buildLastWord(story, chart, { rng: createRandom(seed), ...extra });

  it("picks different lines, in story order, with their scenes", () => {
    const round = build(1, { lines: 6 });
    expect(round).toHaveLength(6);
    const at = round.map((l) => l.index);
    expect(at).toEqual([...new Set(at)].sort((a, b) => a - b));
    expect(round.map((l) => l.number)).toEqual([0, 1, 2, 3, 4, 5]);
    for (const line of round) {
      expect(line.original).toBe(story[line.index]!.text);
      expect(line.context).toBe(contextStart(story, line.index));
      expect(line.endings.length).toBeGreaterThan(0);
    }
    expect(build(1, { lines: 6 })).toEqual(round);
  });

  it("does not let a common particle crowd out the rest", () => {
    for (let seed = 0; seed < 20; seed++) {
      const texts = build(seed, { lines: 6 }).flatMap((l) => l.endings.map((e) => e.text));
      expect(texts.filter((t) => t === "啊").length).toBeLessThanOrEqual(LAST_WORD.repeats);
    }
    // Once only common ones are left, they fill the round.
    expect(build(1, { lines: 20 })).toHaveLength(20);
    expect(build(1, { lines: 99 })).toHaveLength(35);
  });

  it("favors particles never named, and those missed last time", () => {
    const known = { named: 5, missed: false };
    const first = (history: Record<string, { named: number; missed: boolean }>) => {
      let count = 0;
      // Seeds far apart: the generator's first numbers are alike for seeds close together.
      for (let seed = 0; seed < 200; seed++)
        if (build(seed * 9_999_991, { lines: 1, history })[0]!.endings.some((e) => e.text === "咩"))
          count++;
      return count;
    };
    const rest = { 啊: known, 喇: known, 啦: known, 㗎: known };
    const usual = first({ ...rest, 咩: known });
    expect(first(rest)).toBeGreaterThan(usual * 1.5);
    expect(first({ ...rest, 咩: { named: 5, missed: true } })).toBeGreaterThan(usual * 1.5);
  });

  describe("on a track that lists its scenes", () => {
    // Ten scenes of four lines. Each scene's second and fourth lines end in a particle.
    const cut = cuesOf(
      Array.from({ length: 10 }, (_, i) => ["唔知", `第${i}句啊`, "唔知", `第${i}句喇`]).flat(),
    );
    const scenes = Array.from({ length: 10 }, (_, i) => ({ start: cut[i * 4]!.start }));
    const round = (lines: number, seed = 1) =>
      buildLastWord(cut, chart, { rng: createRandom(seed), scenes, lines });

    it("asks about the last ending of each scene, whatever the seed", () => {
      for (const seed of [1, 2, 3]) {
        const lines = round(10, seed);
        expect(lines.map((l) => l.index)).toEqual(scenes.map((_, i) => i * 4 + 3));
        // What leads up to a line never comes from the scene before.
        expect(lines.map((l) => l.scene)).toEqual(scenes.map((_, i) => i * 4));
        for (const l of lines) expect(l.context).toBe(l.scene);
      }
    });

    it("leaves a short line that opens a scene until there is nothing else", () => {
      // The first scene has one line that ends in a particle, and it is over in a moment.
      const lines = cuesOf(["三張啊", "唔知", "唔知", "我知啊", "唔知", "快啲啦"]).map((c, i) =>
        i ? c : { ...c, start: c.end - 0.8 },
      );
      const scenes = [{ start: 0 }, { start: lines[1]!.start }];
      const pick = (n: number) =>
        buildLastWord(lines, chart, { rng: createRandom(1), scenes, lines: n }).map((l) => l.index);
      expect(pick(2)).toEqual([3, 5]);
      expect(pick(3)).toEqual([0, 3, 5]);
    });

    it("says how early each line's media may start: where its scene is cut in", () => {
      expect(round(10).map((l) => l.earliest)).toEqual(scenes.map((s) => s.start));
      const whole = buildLastWord(cut, chart, { rng: createRandom(1) });
      expect(new Set(whole.map((l) => l.earliest))).toEqual(new Set([0]));
    });

    it("leaves no line unheard on a track cut to size", () => {
      // Two scenes of twelve lines, with two lines to ask about in each.
      const lines = cuesOf(
        Array.from({ length: 24 }, (_, i) => ([5, 8, 14, 21].includes(i) ? `第${i}句啊` : "唔知")),
      );
      const scenes = [{ start: 0 }, { start: lines[12]!.start }];
      const askAt = [5, 8, 14, 21].map((i) => lines[i]!.start);
      const build = (playWhole: boolean) =>
        buildLastWord(lines, chart, { rng: createRandom(1), scenes, askAt, playWhole });
      // Each starts from the line before it in the round, or its scene's first, and shows what
      // leads up to it all the same. The last in a scene goes on to its end.
      const heard = build(true).map((l) => [Math.min(l.context, l.index), l.until]);
      expect(heard.map(([from]) => from)).toEqual([0, contextStart(lines, 8), 12, 15]);
      expect(heard.map(([, until]) => until)).toEqual([5, 11, 14, 23]);
      const usual = build(false);
      expect(usual.map((l) => l.until)).toEqual([5, 8, 14, 21]);
      expect(usual.map((l) => l.context)).toEqual(
        usual.map((l) => contextStart(lines, l.index, l.scene)),
      );
    });

    it("turns to the other endings once it has used those", () => {
      const at = round(12).map((l) => l.index);
      expect(at.filter((i) => i % 4 === 3)).toHaveLength(10);
      expect(at).toHaveLength(12);
    });
  });

  it("asks only about the lines a track names, by when each starts", () => {
    const named = [30, 32, 33, 34];
    const askAt = named.map((i) => story[i]!.start + 0.01);
    for (const seed of [1, 2, 3]) expect(build(seed, { askAt }).map((l) => l.index)).toEqual(named);
    // With more than a round holds, it chooses among them. A line with no ending is passed over.
    const some = build(1, { askAt, lines: 2 }).map((l) => l.index);
    expect(some).toHaveLength(2);
    expect(named).toEqual(expect.arrayContaining(some));
    expect(build(1, { askAt: [story[36]!.start] })).toEqual([]);
  });

  it("is empty when no line ends in a particle", () => {
    expect(buildLastWord(cuesOf(["唔知"]), chart, { rng: createRandom(1) })).toEqual([]);
  });
});

describe("playing a round", () => {
  const lineOf = (text: string, number = 0): LastWordLine => ({
    number,
    index: number,
    context: number,
    scene: 0,
    until: number,
    earliest: 0,
    start: number,
    end: number + 1,
    original: text,
    endings: findEndings(text, chart),
  });

  it("names a line on the first guess", () => {
    const game = createLastWord([lineOf("唔得㗎喇"), lineOf("好啦", 1)], chart);
    const heard: unknown[] = [];
    game.events.on("named", (e) => heard.push(e));
    expect(game.guess([["㗎", "喇"]])).toEqual({ result: "right", done: true });
    expect(heard).toEqual([{ line: 0, blank: 0, first: true }]);
    expect(game.blanks[0]!.result).toBe("first");
    expect(game.next()?.original).toBe("好啦");
    expect(game.guessesLeft).toBe(3);
  });

  it("asks for every ending of a line, and keeps the ones that are right", () => {
    const game = createLastWord([lineOf("好啦，我明喇")], chart);
    expect(game.guess([["啦"], []])).toEqual({ result: "incomplete", done: false });
    expect(game.guessesLeft).toBe(3);
    expect(game.guess([["啦"], ["啦"]])).toEqual({ result: "wrong", done: false });
    expect(game.blanks.map((b) => b.result)).toEqual(["first", null]);
    expect(game.guess([[], ["啦"]]).result).toBe("repeated");
    expect(game.guess([[], ["喇"]])).toEqual({ result: "right", done: true });
    expect(game.blanks.map((b) => b.result)).toEqual(["first", "later"]);
  });

  it("shows the answer after three guesses, or when the player gives up", () => {
    const game = createLastWord([lineOf("走喇"), lineOf("走喇", 1)], chart);
    expect(game.next()?.number).toBe(0); // not finished yet
    game.guess([["啦"]]);
    game.guess([["啊"]]);
    expect(game.guess([["咩"]])).toEqual({ result: "wrong", done: true });
    expect(game.blanks[0]!.result).toBe("missed");
    expect(game.guess([["喇"]]).result).toBe("ignored");
    game.next();
    game.reveal();
    expect(game.blanks[0]!.result).toBe("missed");
    expect(game.next()).toBeNull();
    expect(game.over).toBe(true);
  });

  it("sums up the round: what was named, the mix-ups, and the history", () => {
    const lines = ["唔得㗎喇", "走喇", "好啦", "係啊"].map(lineOf);
    const game = createLastWord(lines, chart, { history: { 啦: { named: 2, missed: true } } });
    game.guess([["㗎", "啦"]]);
    game.guess([["㗎", "喇"]]);
    game.next();
    game.guess([["啦"]]);
    game.reveal();
    game.next();
    game.guess([["啦"]]);
    game.next(); // 係啊 is left unfinished, so it does not count
    const result = game.finish();
    expect([result.first, result.later, result.missed]).toEqual([1, 1, 1]);
    expect(result.lines).toHaveLength(3);
    expect(result.heardAs).toEqual([{ said: "喇", heard: "啦", count: 2 }]);
    expect(result.history).toEqual({
      㗎: { named: 1, missed: false },
      喇: { named: 0, missed: true },
      啦: { named: 3, missed: false },
    });
  });
});

describe("an ending with two spellings", () => {
  // 㗎咩 is written 啊咩 here.
  const respell = { ...chart, respell: { 㗎咩: "啊咩" } };
  const line = (text: string) => respellLine(text, respell);

  it("is written the chart's way where a clause ends, and nowhere else", () => {
    expect(line("你去㗎咩？")).toBe("你去啊咩？");
    expect(line("去㗎咩，唔去㗎咩")).toBe("去啊咩，唔去啊咩");
    expect(line("去喇㗎咩\n㗎咩！")).toBe("去喇啊咩\n啊咩！");
    expect(line("㗎咩佢")).toBe("㗎咩佢");
    expect(line("㗎咩「佢」")).toBe("㗎咩「佢」");
    expect(line("你去㗎")).toBe("你去㗎");
    expect(respellLine("你去㗎咩？", chart)).toBe("你去㗎咩？");
  });

  it("counts as one ending in what is typed and guessed", () => {
    expect(matchParticles("gaa3me1", respell)).toEqual([["啊", "咩"]]);
    const cues = [{ start: 0, end: 4, text: "你去啊咩？" }];
    const lines = buildLastWord(cues, respell, { rng: createRandom(1) });
    const game = createLastWord(lines, respell);
    expect(game.guess([["㗎", "咩"]])).toEqual({ result: "right", done: true });
    expect(game.blanks[0]!.guesses[0]!.particles).toEqual(["啊", "咩"]);
  });
});

describe("particles nobody can be sure to tell apart at the end", () => {
  const alike = { ...chart, alikeAtEnd: [["喇", "嘞"]] };
  const play = (text: string) => {
    const lines = buildLastWord([{ start: 0, end: 4, text }], alike, { rng: createRandom(1) });
    return createLastWord(lines, alike);
  };

  it("takes either, and keeps the one that was said", () => {
    for (const [text, guess, said] of [
      ["我走嘞", ["喇"], ["嘞"]],
      ["我走喇", ["嘞"], ["喇"]],
      ["唔得㗎喇", ["㗎", "嘞"], ["㗎", "喇"]],
      ["唔得㗎嘞", ["㗎", "喇"], ["㗎", "嘞"]],
    ] as const) {
      const game = play(text);
      expect(game.guess([guess])).toEqual({ result: "right", done: true });
      expect(game.blanks[0]!.guesses[0]!.particles).toEqual(said);
      const { heardAs, history } = game.finish();
      expect(heardAs).toEqual([]);
      expect(history[said.at(-1)!]).toEqual({ named: 1, missed: false });
    }
  });

  it("can take one particle for two", () => {
    const pairs = { ...chart, alikeAtEnd: [["哇", "啊咩"]] };
    const guess = (text: string, picks: string[]) => {
      const cues = [{ start: 0, end: 4, text }];
      const lines = buildLastWord(cues, pairs, { rng: createRandom(1) });
      const game = createLastWord(lines, pairs);
      return [game.guess([picks]).result, game.blanks[0]!.guesses[0]!.particles.join("")];
    };
    expect(guess("你走啊咩", ["哇"])).toEqual(["right", "啊咩"]);
    expect(guess("你走哇", ["啊", "咩"])).toEqual(["right", "哇"]);
    expect(guess("你走㗎哇", ["㗎", "啊", "咩"])).toEqual(["right", "㗎哇"]);
    // Neither half is enough, nor another particle before 咩.
    expect(guess("你走哇", ["咩"])).toEqual(["wrong", "咩"]);
    expect(guess("你走哇", ["喇", "咩"])).toEqual(["wrong", "喇咩"]);
  });

  it("tells them apart before another particle", () => {
    const game = play("你走喇咩");
    expect(game.guess([["嘞", "咩"]]).result).toBe("wrong");
    expect(game.guess([["喇", "咩"]]).result).toBe("right");
  });

  it("still gives clues for the rest of a guess, and knows it when it is repeated", () => {
    const game = play("唔得㗎嘞");
    expect(game.guess([["啊", "喇"]]).result).toBe("wrong");
    expect(game.blanks[0]!.guesses[0]!.clues.particles.map((c) => c.clue)).toEqual([
      "tone",
      "right",
    ]);
    expect(game.guess([["啊", "嘞"]]).result).toBe("repeated");
    expect(play("我走嘞").guess([["啦"]]).result).toBe("wrong");
  });
});

describe("a standard's particle chart", () => {
  const base = {
    apiVersion: API_VERSION,
    id: "test",
    name: "Test",
    language: "any",
    about: "For tests.",
  } as const;

  it("is loaded with the rest of the standard", async () => {
    const standard = defineStandard({ ...base, load: async () => ({ particles: chart }) });
    expect((await standardRules(standard)).particles).toBe(chart);
    expect((await standardRules(defineStandard(base))).particles).toBeUndefined();
  });

  it("is checked, with problems in plain words", () => {
    const define = (particles: unknown) => () =>
      defineStandard({ ...base, particles: particles as ParticleChart });
    expect(define(chart)).not.toThrow();
    expect(define({ particles: [] })).toThrow(/must list its "particles"/);
    expect(define({ particles: [{ text: "啦" }] })).toThrow(/a "syllable" and a "tone"/);
    expect(define({ particles: [chart.particles[0], chart.particles[0]] })).toThrow(/twice/);
    expect(define({ ...chart, compounds: ["定啦"] })).toThrow(/not made of its particles/);
    expect(define({ ...chart, contours: { "1": [7, 5] } })).toThrow(/tone "1" a pitch/);
    expect(define({ ...chart, respell: { 嘅啫: "㗎" } })).toThrow(/respells "嘅啫" as "㗎"/);
    expect(define({ ...chart, contours: { "1": [5, 5] } })).not.toThrow();
    expect(define({ ...chart, alikeAtEnd: [["喇"]] })).toThrow(/two or more endings/);
    expect(define({ ...chart, alikeAtEnd: [["喇", "定"]] })).toThrow(/"定" in "alikeAtEnd"/);
    expect(define({ ...chart, alikeAtEnd: [["喇", "嘞"]] })).not.toThrow();
  });
});
