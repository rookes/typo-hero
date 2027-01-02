// The Cantonese language layer: Jyutping, the dictionary, the measures and Simplified writing.
import {
  findEndings,
  loadLanguage,
  matchParticles,
  particlesProblem,
  readEnding,
  scriptOf,
  standardRules,
  type LoadedLanguage,
  type ParticleChart,
} from "@typo-hero/core";
import { SMALL_WORD } from "../src/language/lexicon";
import { beforeAll, describe, expect, it } from "vitest";
import {
  cantoneseLanguage,
  chooseForms,
  splitSyllable,
  syllableCost,
  toneIndex,
} from "../src/language";
import { JUDGED } from "../scripts/judged";
import { cantoCaptions } from "../src/standards";

let loaded: LoadedLanguage;
beforeAll(async () => {
  loaded = await loadLanguage(cantoneseLanguage);
});

const words = (text: string) => loaded.segment(text).map((p) => p.text);

describe("Jyutping", () => {
  it("splits a syllable into initial, final and tone", () => {
    expect(splitSyllable("gwong2")).toEqual({ initial: "gw", final: "ong", tone: "2" });
    expect(splitSyllable("ngo5")).toEqual({ initial: "ng", final: "o", tone: "5" });
    expect(splitSyllable("aa3")).toEqual({ initial: "", final: "aa", tone: "3" });
    expect(splitSyllable("m4")).toEqual({ initial: "", final: "m", tone: "4" });
    expect(splitSyllable("hello")).toBeNull();
  });

  it("makes easily confused syllables cheap, and others dear", () => {
    expect(syllableCost("hai6", "hai6")).toBe(0);
    // n and l are often merged, and tones 3 and 6 are close.
    expect(syllableCost("nei5", "lei5")).toBeCloseTo(0.035);
    expect(syllableCost("si3", "si6")).toBeCloseTo(0.025);
    expect(syllableCost("si4", "si6")).toBeCloseTo(0.1);
    expect(syllableCost("am1", "aam1")).toBeCloseTo(0.12);
    expect(syllableCost("hai6", "gaa3")).toBeGreaterThan(0.7);
    expect(syllableCost("nei5", "lei5")).toBe(syllableCost("lei5", "nei5"));
  });

  it("searches the tone patterns close to a word's, its own first", () => {
    expect(toneIndex.key(["lou5", "zou2"])).toBe("2:52");
    const near = toneIndex.nearby([["lou5"], ["zou2"]]);
    expect(near[0]).toBe("2:52");
    expect(near).toContain("2:62");
  });
});

describe("the dictionary", () => {
  it("holds written Cantonese, standard Chinese and English loanwords", () => {
    for (const word of ["而家", "鍾意", "嘢", "唔該", "電腦", "政府", "BB"])
      expect(loaded.lexicon.has(word), word).toBe(true);
  });

  it("knows how common words are, from the subtitles", () => {
    const lex = loaded.lexicon;
    expect(lex.freq("係")).toBeGreaterThan(lex.freq("系"));
    expect(lex.freq("而家")).toBeGreaterThan(lex.freq("宜家"));
    // An unlisted word made of common characters is still common.
    expect(lex.freq("食完飯")).toBeGreaterThan(0);
  });

  it("puts each character's commonest reading first", () => {
    const lex = loaded.lexicon;
    expect(lex.readingsOf("係")[0]).toBe("hai6");
    expect(lex.readingsOf("行")[0]).toBe("hang4");
    expect(lex.readingsOf("行")).toContain("hong4");
    expect(lex.sameSound("係")).toContain("系");
  });

  it("treats character variants as one, written the words.hk way", () => {
    const lex = loaded.lexicon;
    expect(lex.fold("小說")).toBe("小説");
    expect(lex.characterVariantsOf("裡")).toBe("裏裡");
    expect(lex.has("搵食")).toBe(true);
    // Different characters that look alike stay apart.
    expect(lex.fold("巿")).toBe("巿");
  });

  it("tags parts of speech and labels", () => {
    expect(loaded.lexicon.hasTag("啦", "particle")).toBe(true);
    expect(loaded.lexicon.hasTag("食", "verb")).toBe(true);
  });

  it("finds words that sound alike", () => {
    const found = loaded.lexicon.soundsLike([["si4"], ["gaan3"]], { maxDistance: 0.15 });
    expect(found[0]!.term).toBe("時間");
    expect(found.map((w) => w.term)).toEqual(expect.arrayContaining(["時價", "事關"]));
  });
});

describe("words", () => {
  it("are the longest dictionary words at each place", () => {
    expect(words("我哋而家去食飯")).toEqual(["我哋", "而家", "去", "食飯"]);
  });

  it("know which often stand side by side", () => {
    const { collocation, collocates } = loaded.lexicon;
    expect(collocation("淨", "係")).toBeGreaterThan(0.3);
    expect(collocation("係", "因為")).toBeGreaterThan(0.3);
    expect(collocation("該", "晒")).toBeLessThan(0.1);
    // The start and end of a phrase count as neighbors.
    expect(collocation("", "嘅")).toBeLessThan(0.2);
    expect(collocation("", "我")).toBeGreaterThan(0.4);
    expect(collocates("係", "after")).toEqual(expect.arrayContaining(["咪", "唔係"]));
  });

  it("know which are used alike, and which are small and said all the time", () => {
    const { usedLike, hasTag, timesSaid } = loaded.lexicon;
    expect(usedLike("我哋").map((c) => c.word)).toContain("佢哋");
    expect(usedLike("但係").map((c) => c.word)).toContain("不過");
    for (const word of ["嘅", "係", "就", "又"]) expect(hasTag(word, SMALL_WORD), word).toBe(true);
    for (const word of ["空", "垃圾"]) expect(hasTag(word, SMALL_WORD), word).toBe(false);
    expect(timesSaid("嘅")).toBeGreaterThan(timesSaid("垃圾"));
  });

  it("are counted as they are written, even where two forms are one word", () => {
    const { collocation, collocates, timesSaid, withTag } = loaded.lexicon;
    expect(timesSaid("嘅")).toBeGreaterThan(timesSaid("𠸏"));
    expect(collocation("咁", "多")).toBeGreaterThan(collocation("噉", "多"));
    expect(collocates("樣", "before")).toContain("噉");
    expect(collocates("多", "before")).not.toContain("噉");
    for (const word of ["嘅", "咁", "喇"]) expect(withTag(SMALL_WORD)).toContain(word);
    // The subtitles write 揾 and 為, and the other forms go by those.
    expect(timesSaid("搵")).toBe(timesSaid("揾"));
    expect(collocation("因", "爲")).toBe(collocation("因", "為"));
  });

  it("keep English words whole", () => {
    expect(words("佢好nice")).toEqual(["佢", "好", "nice"]);
  });

  it("are what a tap reaches", () => {
    expect(loaded.words("我哋而家去食飯")).toContainEqual({ from: 2, to: 4 });
  });
});

describe("the measures", () => {
  const distance = (by: string, a: string, b: string) => loaded.measures.distance(by, a, b);

  it("hear the same sound in different characters", () => {
    expect(distance("sound", "係", "系")).toBe(0);
    expect(distance("sound", "時間", "事關")).toBeLessThan(0.2);
    expect(distance("sound", "時間", "電腦")).toBeGreaterThan(0.5);
  });

  it("read words that are not in the dictionary by their characters", () => {
    expect(loaded.measures.encode("sound", "食完飯")).not.toBeNull();
    expect(loaded.measures.encode("sound", "!!")).toBeNull();
  });

  it("see lookalike characters", () => {
    expect(distance("sight", "己", "已")).toBeLessThan(0.2);
    expect(distance("sight", "未來", "末來")).toBeLessThan(0.15);
    expect(distance("sight", "市", "巿")).toBeLessThan(0.05);
    expect(distance("sight", "己", "好")).toBe(1);
  });

  it("see characters as alike as people judge them to be", () => {
    const costs = (pairs: readonly string[]) =>
      pairs.flatMap((pair) => {
        const [a, b] = [...pair] as [string, string];
        return [distance("sight", a, b), distance("sight", b, a)];
      });
    expect(Math.max(...costs([...JUDGED.alike, ...JUDGED.wellKnown]))).toBeLessThan(0.5);
    expect(Math.min(...costs(JUDGED.somewhat))).toBeGreaterThan(0.55);
    expect(Math.max(...costs(JUDGED.somewhat))).toBeLessThan(1);
    expect(Math.min(...costs(JUDGED.unlike))).toBe(1);
  });

  it("do not take a radical in common for a likeness", () => {
    // 食, 貝, 礻 and 門 say what each is about, and the rest tells them apart.
    for (const [a, b] of ["飲飽", "貨賣", "神禍", "悶閂"].map((pair) => [...pair]))
      expect(distance("sight", a!, b!), a! + b!).toBe(1);
    // A part that gives the sound makes a family, and so does one that is nearly all there is.
    for (const [a, b] of ["抄炒", "檔擋", "間問", "線練"].map((pair) => [...pair]))
      expect(distance("sight", a!, b!), a! + b!).toBeLessThan(0.5);
  });

  it("do not take the word of one show for everyday", () => {
    // One show says 巨 a thousand times, and the other 36 hardly ever. They all say 男.
    const rarity = (text: string) => loaded.measures.encode("rarity", text) as number;
    expect(rarity("巨")).toBeGreaterThan(rarity("男"));
    expect(rarity("芙")).toBeGreaterThan(rarity("罪"));
    expect(rarity("男")).toBeGreaterThan(rarity("睇"));
  });

  it("see characters that share a large part as alike, and those that share a small one as not", () => {
    // 喎 and 禍 share 咼; 啊 holds 阿; 傢 holds 家; 衣 and 农 share 𧘇.
    for (const [a, b] of [
      ["喎", "禍"],
      ["啊", "阿"],
      ["傢", "家"],
      ["衣", "农"],
      ["而家", "而傢"],
    ] as const)
      expect(distance("sight", a, b), a + b).toBeLessThan(0.5);
    // 計 and 信 share 言, and 昔 is in 借 and 鵲, but on the other side.
    for (const [a, b] of [
      ["計", "信"],
      ["借", "鵲"],
    ] as const)
      expect(distance("sight", a, b), a + b).toBe(1);
    // The same parts the other way round are easy to mix up.
    expect(distance("sight", "陪", "部")).toBeLessThan(0.5);
    // 喎 and 啱 share only 口, which anyone who reads Chinese tells apart.
    expect(distance("sight", "喎", "啱")).toBe(1);
    expect(distance("sight", "噉", "咁")).toBe(1);
    // Close pairs with no shared part, and two ways to write one character.
    expect(distance("sight", "貴", "責")).toBeLessThan(0.15);
    expect(distance("sight", "說", "説")).toBeLessThanOrEqual(0.1);
    // Much the same shape at a glance, though many strokes differ; a pair counts both ways.
    for (const pair of ["鍾鐘", "鳥烏", "買賣", "傳傅", "貧貪", "瞓訓"]) {
      const [a, b] = [...pair] as [string, string];
      expect(distance("sight", a, b), pair).toBeLessThan(0.45);
      expect(distance("sight", b, a), pair).toBe(distance("sight", a, b));
    }
    // Particles that share a group only by sound do not look alike.
    expect(distance("sight", "啦", "喇")).toBe(1);
  });

  it("see how alike a character and its Simplified form are, at a glance", () => {
    expect(distance("sight", "來", "来")).toBeLessThan(0.15);
    expect(distance("sight", "講", "讲")).toBeGreaterThan(0.2);
    expect(distance("sight", "講", "讲")).toBeLessThan(0.5);
    expect(distance("sight", "個", "个")).toBeGreaterThan(0.7);
    // The same halves, the other way round.
    expect(distance("sight", "夠", "够")).toBeLessThan(distance("sight", "幫", "帮"));
    // They are not lookalikes: no search for those offers them.
    const similar = loaded.measures.similar("來", { sight: 0.5 }).map((w) => w.word);
    expect(similar).not.toContain("来");
  });

  it("find dictionary words one lookalike away", () => {
    const similar = loaded.measures.similar("己經", { sight: 0.2 }).map((w) => w.word);
    expect(similar).toContain("已經");
  });
});

describe("Simplified writing", () => {
  const simplified = () => loaded.scripts.find((s) => s.id === "hans")!;

  it("is told from Traditional by its telling characters", () => {
    expect(scriptOf("我头发好长", loaded.scripts)?.id).toBe("hans");
    expect(scriptOf("我頭髮好長", loaded.scripts)).toBeNull();
    expect(scriptOf("我好鍾意", loaded.scripts)).toBeNull();
  });

  it("is read as Hong Kong Traditional, and written back", () => {
    expect(simplified().toLexicon("头发")).toBe("頭髮");
    expect(simplified().toLexicon("发财")).toBe("發財");
    expect(simplified().fromLexicon("頭髮")).toBe("头发");
  });

  it("lets the dictionary choose Cantonese forms where OpenCC has no phrase", () => {
    const toLexicon = simplified().toLexicon;
    expect(toLexicon("我系学生")).toBe("我係學生");
    expect(toLexicon("系咪真㗎")).toBe("係咪真㗎");
    expect(toLexicon("关系")).toBe("關係");
    expect(toLexicon("系统")).toBe("系統");
    expect(toLexicon("食晒啲嘢")).toBe("食晒啲嘢");
  });

  it("keeps a conversion that changes a text's length as it is", () => {
    const longer = chooseForms((text) => text + "!", "系係系", loaded.lexicon);
    expect(longer("我系")).toBe("我系!");
  });
});

describe("the CantoCaptions particle chart", () => {
  let chart: ParticleChart;
  beforeAll(async () => {
    chart = (await standardRules(cantoCaptions)).particles!;
  });
  const endings = (text: string) =>
    findEndings(text, chart, cantoneseLanguage.clauseBreaks).map((e) => e.text);
  const typed = (text: string) => matchParticles(text, chart).map((p) => p.join(""));

  it("is sound, and gives each syllable and tone one character", () => {
    expect(particlesProblem(chart)).toBeNull();
    const cells = chart.particles.map((p) => p.syllable + p.tone);
    expect(new Set(cells).size).toBe(cells.length);
    for (const cell of cells) expect(splitSyllable(cell), cell).not.toBeNull();
  });

  it("finds the particles of real lines", () => {
    expect(endings("你唔好再講喇")).toEqual(["喇"]);
    expect(endings("好啦，我明喇")).toEqual(["啦", "喇"]);
    expect(endings("唔係㗎嘛？")).toEqual(["㗎嘛"]);
    expect(endings("吓？你講咩啊？")).toEqual(["啊"]);
    expect(endings("我呢，就唔去㗎喇")).toEqual(["呢", "㗎喇"]);
    expect(endings("畀我睇下")).toEqual([]);
    expect(endings("試下啦")).toEqual(["啦"]);
    expect(endings("佢走咗下哇？")).toEqual(["下哇"]);
    expect(endings("啊！")).toEqual([]);
  });

  it("tells the particle 咩 from the word for what, and joining 嘅 from the particle", () => {
    expect(endings("乜你唔知咩？")).toEqual(["咩"]);
    expect(endings("你走㗎咩？")).toEqual(["㗎咩"]);
    expect(endings("如果我哋想啲咩…")).toEqual([]);
    expect(endings("以後我去邊度做啲咩")).toEqual([]);
    expect(endings("你哋喺度做咩？")).toEqual([]);
    expect(endings("你到底知道啲咩？")).toEqual([]);
    expect(endings("鬼殺隊嘅「柱」？")).toEqual([]);
    expect(endings("佢教頭嚟嘅")).toEqual(["嘅"]);
  });

  it("says how the pitch of every tone moves", async () => {
    const chart = (await standardRules(cantoCaptions)).particles!;
    for (const { tone } of chart.particles) expect(chart.contours![tone], tone).toHaveLength(2);
    // Tone 2 rises to the top, tone 4 falls, and tone 1 stays above tones 3 and 6.
    expect(chart.contours).toMatchObject({ "2": [2, 5], "4": [2, 1] });
    const level = (t: string) => chart.contours![t]![0]!;
    expect(level("1")).toBeGreaterThan(level("3"));
    expect(level("3")).toBeGreaterThan(level("6"));
  });

  it("offers characters for typed Jyutping, however it is commonly written", () => {
    expect(typed("laa3")).toEqual(["喇"]);
    // The commonest first.
    expect(typed("laa")).toEqual(["喇", "啦", "嗱", "𠸎", "嚹", "嘞"]);
    expect(typed("gaalaa").slice(0, 3)).toEqual(["㗎喇", "㗎啦", "㗎嗱"]);
    expect(typed("aaho2")[0]).toBe("啊嗬");
    expect(typed("aaho2")).toContain("呀嗬");
    expect(typed("la1")).toEqual(["啦"]);
    expect(typed("ne1")).toEqual(["呢"]);
    expect(typed("naa4")).toEqual(["嗱"]);
    expect(typed("gaa3laa3")).toEqual(["㗎喇"]);
    expect(typed("ga3 ne1")).toContain("嘅呢");
  });

  it("offers only the CantoCaptions spelling of an ending written two ways", () => {
    const both = ["㗎呢", "嘅啫", "嘅唧", "嘅喎"];
    expect(Object.entries(chart.respell!).sort()).toEqual(
      both.map((from, i) => [from, ["嘅呢", "㗎啫", "㗎唧", "㗎喎"][i]]).sort(),
    );
    for (const text of ["ga3 ne1", "gaa3 le1", "ge3 le1"]) {
      expect(typed(text)).toContain("嘅呢");
      expect(typed(text)).not.toContain("㗎呢");
    }
    expect(typed("ge3 ze1")).toEqual(["㗎啫"]);
    expect(typed("ga3 zek1")).toEqual(["㗎唧"]);
    expect(typed("ge3 wo3")).toEqual(["㗎喎"]);
    for (const text of both) expect(chart.compounds).not.toContain(text);
  });

  it("does not ask anyone to hear a clipped end, and keeps nearly all others apart", () => {
    const reading = (text: string) => {
      const { syllable, tone } = chart.particles.find((p) => p.text === text)!;
      return syllable + tone;
    };
    const readings = chart.alikeAtEnd!.map((group) =>
      group.map((text) => readEnding(text, chart)!.map(reading).join(" ")),
    );
    expect(readings).toEqual([
      ["laa3", "laak3"],
      ["gaa3", "gaak3"],
      ["aa3", "aak3"],
      ["aa2", "aa3 haa2"],
    ]);
  });
});
