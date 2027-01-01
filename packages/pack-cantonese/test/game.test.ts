// The Cantonese game pack and the CantoCaptions standard.
import {
  applyEdit,
  buildSession,
  createPlanter,
  candidates,
  chars,
  checkRule,
  createRandom,
  fitScript,
  levelOf,
  loadPack,
  prepareTrack,
  rateChange,
  rateSegment,
  type Standard,
} from "@typo-hero/core";
import { beforeAll, describe, expect, it } from "vitest";
import { digitSlips, valueOf } from "../src/game/numbers";
import { WRITTEN } from "../src/game/written";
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

/** How hard it is to spot `now` in place of `was`, under the standard. */
const rate = (text: string, was: string, now: string) =>
  candidates({ text, start: 0, end: 30 }, prepareTrack(styled, []), createRandom(1)).find(
    (e) => applyEdit(text, e) === text.replace(was, now),
  )!.difficulty;

describe("the Cantonese pack", () => {
  it("every rule does what its examples say", () => {
    const ctx = prepareTrack(setup, []);
    for (const rule of cantonese.rules) expect(checkRule(rule, ctx), rule.id).toEqual([]);
  });

  it("changes nothing in a name", () => {
    const text = "大雄你返咗嚟嗱？";
    const all = (names: string[]) =>
      candidates({ text, start: 0, end: 3 }, prepareTrack(styled, [], names), createRandom(1));
    expect(all(["大雄"]).filter((e) => e.start < 2 && e.end > 0)).toEqual([]);
    // Nor is its last character said twice after it. The rest of the line is as it was.
    const outside = (names: string[]) =>
      all(names).filter((e) => e.start >= 2 && !(e.start === 2 && e.replacement.endsWith("雄")));
    expect(all(["大雄"]).map((e) => applyEdit(text, e))).not.toContain("大雄雄你返咗嚟嗱？");
    expect(outside(["大雄"])).toEqual(outside([]));
    expect(outside(["大雄"]).length).toBeGreaterThan(0);
  });

  it("is found by the app and tools as a pack", () => {
    expect(cantonese.language.id).toBe("cantonese");
    expect(standards.map((s) => s.id)).toEqual(["cantocaptions"]);
  });

  it("never drops or adds a word inside a dictionary word", () => {
    expect(shown("先生", "dropped-word")).toEqual([]);
    expect(shown("我哋", "doubled-word")).toEqual([]);
  });

  it("never leaves out the particle that ends a sentence", () => {
    const lines = ["佢嚟咗喇", "你食咗飯未啊", "係我嘅", "佢走咗喇，我知㗎", "都只係跳舞𠸏"];
    for (const text of lines)
      for (const line of shown(text)) {
        const ends = (t: string) => t.split("，").map((clause) => clause.at(-1));
        if ([...line].length < [...text].length) expect(ends(line), line).toEqual(ends(text));
      }
    // Inside a clause, the same word can still be missed.
    expect(shown("我買咗佢嘅舊書返嚟睇")).toContain("我買咗佢舊書返嚟睇");
  });

  it("never writes an everyday character as one that is rare in Cantonese", () => {
    for (const [text, odd] of [
      ["我覺得係噉樣做", "禁"],
      ["佢真係咁叻", "禁"],
      ["佢同我去", "俄"],
    ] as const)
      expect(shown(text).filter((line) => line.includes(odd))).toEqual([]);
    // Slips people really make stay.
    expect(shown("我覺得係噉", "borrowed")).toContain("我覺得系噉");
  });

  it("rates a typo by where it is in the line: easiest at the start", () => {
    const rated = (text: string) => rate(text, "結", "结");
    const [first, second, middle] = [
      "結他真係好靚",
      "佢結他真係好靚",
      "我哋都知佢結他真係好靚",
    ].map(rated);
    expect(middle! - first!).toBeCloseTo(0.8);
    expect(middle! - second!).toBeCloseTo(0.3);
  });
});

describe("how hard a typo is, with time to look", () => {
  it("is little in the words a beginner knows first", () => {
    expect(rate("佢搵到我枝墨水筆喇", "搵到", "搵至")).toBeLessThan(1.5);
    expect(rate("仲有佢哋吖", "佢", "距")).toBeLessThan(1.5);
    expect(rate("呢隻貓好懶惰㗎", "㗎", "架")).toBeLessThan(1.5);
    expect(rate("你睇下，我條蘿蔔出芽喇", "睇下", "看看")).toBeLessThan(1.5);
    // The same slip in a word fewer readers know is harder.
    expect(rate("成個廚房瀰漫住香味", "瀰", "彌")).toBeGreaterThan(3);
  });

  it("is less the more often the right character comes up", () => {
    // 佢 is in nearly every line, and 巨 is just a part of it.
    expect(rate("我諗住同佢去嗰度食飯", "佢", "巨")).toBeLessThan(2);
    // 長 and 覺 are common, and their Simplified forms look nothing like them.
    expect(rate("我哋條繩好似長咗好多", "長", "长")).toBeLessThan(1.5);
    expect(rate("佢哋今晚都瞓唔到覺啊", "覺", "觉")).toBeLessThan(2);
  });

  it("is most for a word left out, since there is nothing wrong to see", () => {
    expect(rate("我買咗佢嘅舊書返嚟睇", "嘅", "")).toBeGreaterThanOrEqual(3.5);
    expect(rate("我哋買咗三隻杯返嚟", "隻", "")).toBeGreaterThanOrEqual(3.5);
    // Harder than one added, or written as another.
    const added = rate("我可以救佢", "佢", "到佢");
    expect(rate("我買咗佢嘅舊書返嚟睇", "嘅", "")).toBeGreaterThan(added);
  });

  it("is little for one particle as another, which any reader can check in the standard", () => {
    expect(rate("佢搵到我枝墨水筆喇", "喇", "嗱")).toBeLessThan(2.5);
    expect(rate("今日個天好靚啊", "啊", "呀")).toBeLessThan(2.5);
  });

  it("is little for a form nobody uses, and most for one that looks the same", () => {
    expect(rate("我覺得佢哋係噉", "佢", "渠")).toBeLessThan(2.5);
    expect(rate("我哋都要佢話畀你聽", "畀", "俾")).toBeGreaterThan(3.3);
  });
});

describe("Simplified characters", () => {
  it("are planted one at a time, in the forms people write", () => {
    expect(shown("佢會來學校", "simplified")).toEqual(["佢会來學校", "佢會来學校", "佢會來学校"]);
    // 嗰 has a Simplified form that nobody uses, and 啲 has none.
    expect(shown("嗰啲", "simplified")).toEqual([]);
    // 系 for 係 is a slip people make by sound.
    const kinds = candidates(
      { text: "佢係我", start: 0, end: 3 },
      prepareTrack(styled, []),
      createRandom(1),
    ).filter((e) => e.replacement === "系");
    expect(kinds.map((e) => e.kind)).toEqual(["same-sound"]);
  });

  it("count under the standard, which takes only Traditional writing", () => {
    expect(shown("佢會來學校", "simplified", cantoCaptions)).toHaveLength(3);
    expect(shown("佢会来学校", "simplified")).toEqual([]);
  });

  it("are harder the more alike the two forms look, and easier at the start of a line", () => {
    const text = "我哋等佢來講個故事";
    const [subtle, plain, obvious] = [
      rate(text, "來", "来"),
      rate("我哋等佢來幫手做嘢", "幫", "帮"),
      rate(text, "個", "个"),
    ];
    expect(subtle).toBeGreaterThanOrEqual(3);
    expect(subtle - plain).toBeGreaterThan(0.5);
    expect(plain - obvious).toBeGreaterThan(0.5);
    expect(rate("來緊㗎喇，你等等", "來", "来")).toBeLessThan(subtle - 0.5);
  });
});

describe("words left out or added", () => {
  const added = (text: string) => shown(text, "added-word");

  it("are added where people say them", () => {
    expect(added("我可以救佢")).toContain("我可以救到佢");
    expect(added("佢今日冇嚟")).toContain("佢今日都冇嚟");
    // Never as a double, nor as a particle where a clause ends.
    for (const text of ["我哋去學校", "佢係學生", "知道點解"])
      for (const line of added(text)) {
        expect(line.replace("好好", ""), line).not.toMatch(/(.)\1/u);
        expect(line, line).not.toMatch(/[啦㗎𠺢𠸏吖啊呀嘅]$/u);
      }
    // 太過 is a word, but nobody says 過多垃圾 after it.
    expect(added("太多空殼公司，太多垃圾股")).not.toContain("太過多空殼公司，太多垃圾股");
  });

  it("are left out where the line still reads without them", () => {
    expect(shown("媽媽你都要唞下", "dropped-word")).toContain("媽媽都要唞下");
    expect(shown("我買咗佢嘅舊書返嚟睇", "dropped-leaning")).toContain("我買咗佢舊書返嚟睇");
    expect(shown("我哋等佢", "dropped-word")).not.toContain("我哋佢");
  });

  it("are of many kinds, whatever the line", () => {
    const text = "我哋聽日都會同佢哋去嗰度食飯";
    expect(added(text).length).toBeGreaterThan(5);
    expect(shown(text).length).toBeGreaterThan(40);
  });

  it("are easy to spot in a short phrase", () => {
    expect(rate("又跌？", "又", "")).toBeLessThanOrEqual(2);
    expect(rate("我買咗佢嘅舊書返嚟睇", "嘅", "")).toBeGreaterThanOrEqual(3.4);
  });
});

describe("typos in one line", () => {
  // 陽 added to 太, with 太 written as 大, once gave 大陽多行李.
  const text = "太多行李喺度，太多人排隊";
  const cues = Array.from({ length: 40 }, (_, i) => ({ text, start: i * 3, end: i * 3 + 2.5 }));

  it("never share a word, nor sit in words written together", async () => {
    const line = "個市太多世界天線噉嘅垃圾股";
    const own = cues.map((c) => ({ ...c, text: line }));
    const [from, to] = [line.indexOf("垃"), line.length];
    let there = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const planter = await createPlanter([{ id: "t", cues: own }], cantonese, {
        ...{ seed, standard: cantoCaptions },
      });
      for (const { typos } of planter.segments().flatMap((s) => s.lines)) {
        const inside = typos.filter((t) => t.start < to && t.end > from && t.end > t.start);
        expect(inside.length).toBeLessThanOrEqual(1);
        there += inside.length;
      }
    }
    expect(there).toBeGreaterThan(5);
  });

  it("never change the word that an added one goes with", async () => {
    let added = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const planter = await createPlanter([{ id: "t", cues }], cantonese, {
        ...{ seed, standard: cantoCaptions },
      });
      for (const { typos } of planter.segments().flatMap((s) => s.lines))
        for (const typo of typos.filter((t) => t.rule === "added-word")) {
          added++;
          const changed = typos.filter((t) => t.start < typo.start && t.end >= typo.start);
          expect(changed.map((t) => `${t.note}, ${typo.note}`)).toEqual([]);
        }
    }
    expect(added).toBeGreaterThan(5);
  });
});

describe("Proof's fruit", () => {
  /** The fruit of some lines with these typos, said at a brisk pace. */
  const fruit = (lines: [text: string, ...typos: [was: string, now: string][]][]) =>
    levelOf(
      rateSegment(
        styled,
        lines.map(([original, ...typos], i) => ({
          ...{ original, start: i * 1.4, end: (i + 1) * 1.4 },
          typos: typos.map(([was, now]) => {
            const start = chars(original.slice(0, original.indexOf(was))).length;
            const end = start + chars(was).length;
            return { start, end, difficulty: rate(original, was, now) };
          }),
        })),
      ),
    );

  it("is an easy one when every typo is in an everyday word, though other words are rare", () => {
    expect(
      fruit([
        ["隻烏龜冬眠緊啊"],
        ["你睇下，我條蘿蔔出芽喇", ["睇下", "看看"]],
        ["佢搵到我枝墨水筆喇", ["搵到", "搵至"], ["喇", "嗱"]],
      ]),
    ).toBeLessThanOrEqual(2);
    expect(
      fruit([
        ["真係好多毛啊"],
        ["呢隻貓好懶惰㗎", ["㗎", "架"]],
        ["又有啲貪吃"],
        ["仲有佢哋吖", ["佢", "距"]],
        ["好肥㗎，真㗎", ["真㗎", "真噶"]],
      ]),
    ).toBe(1);
  });

  it("is an easy one for a few quick lines with obvious typos", () => {
    expect(
      fruit([
        ["明仔屋企佢搬咗去邊度啊？", ["佢", "巨"]],
        ["佢瞓咗晏覺啊", ["覺", "觉"]],
        ["你睇下，我棵樹仔長高喇", ["長", "长"]],
      ]),
    ).toBeLessThanOrEqual(2);
  });

  it("is hard when the typos are subtle, though the lines are plain", () => {
    expect(
      fruit([
        ["我哋見到佢畫咗個圓形喺度", ["圓", "圖"]],
        ["我哋都見到佢鎖住咗道門", ["鎖", "鎮"]],
      ]),
    ).toBeGreaterThanOrEqual(4);
  });
});

describe("how the rarity of both characters counts", () => {
  /** Why a slip rates as it does, whether or not a rule would make it. */
  const slip = (kind: string, text: string, was: string, now: string) => {
    const start = chars(text.slice(0, text.indexOf(was))).length;
    const change = { kind, start, end: start + chars(was).length, replacement: now };
    return rateChange({ text, start: 0, end: 30 }, change, prepareTrack(styled, []));
  };
  const place = "嗰度有一笪地方可以坐";

  it("makes a slip hard to spot when the new one is as common, or a little commoner", () => {
    // 達 is commoner than 笪, so it looks right. 撻 is rarer, so it does not.
    expect(rate(place, "笪", "達")).toBeGreaterThanOrEqual(3);
    expect(rate(place, "笪", "達") - rate(place, "笪", "撻")).toBeGreaterThan(0.3);
    // So with lookalikes, and the other way round.
    const [rare, common] = [
      slip("lookalike", "隻烏龜瞌咗眼瞓覺", "瞌", "蓋"),
      slip("lookalike", "佢揭開個蓋睇下先", "蓋", "瞌"),
    ];
    expect(rare.difficulty).toBeGreaterThanOrEqual(3.5);
    expect(rare.difficulty - common.difficulty).toBeGreaterThan(0.7);
  });

  it("adds nothing where the new one is far commoner or rarer", () => {
    const why = (text: string, was: string, now: string) =>
      slip("same-sound", text, was, now).difficultyParts.map((part) => part.why);
    expect(why(place, "笪", "達")).toContain("about as common");
    expect(why("我哋都係噉諗", "係", "系")).not.toContain("about as common");
    expect(why("我哋都係噉諗", "係", "系")).toContain("rarer text");
  });

  it("goes by the character where its word is rarer", () => {
    // 瞓咗 is no common word, but everyone knows 瞓, so this is no harder than 係 as 系.
    const [asleep, be] = [rate("佢話佢瞓咗喺度", "瞓", "訓"), rate("佢話佢係好朋友", "係", "系")];
    expect(Math.abs(asleep - be)).toBeLessThan(0.6);
  });
});

describe("one word in another's place", () => {
  it("is plain when it is a particle that ends the line", () => {
    expect(rate("我哋跌咗唔少錢㗎喇喎", "喎", "過")).toBeLessThanOrEqual(1.2);
  });

  it("is harder in a rare word than in an everyday one", () => {
    // 空殼 is seldom said, though 空 is common.
    expect(rate("太多空殼公司，太多垃圾股", "空", "兇")).toBeGreaterThan(2);
    expect(rate("孤寒嘅人冇朋友", "孤", "狐")).toBeLessThan(4);
    // The word makes it hard, not the character.
    const [plain, odd] = [
      rate("我哋今日冇空去食飯", "空", "兇"),
      rate("呢間公司係空殼公司嚟㗎", "空", "兇"),
    ];
    expect(odd).toBeGreaterThan(plain);
  });

  it("is hard in a character known only from one word, unless it stands in that word", () => {
    for (const now of ["立", "拉"])
      expect(rate("我唔識讀呢個垃字點讀", "垃", now)).toBeGreaterThan(
        rate("你將啲垃圾攞去掉啦", "垃", now),
      );
  });
});

describe("near twins", () => {
  it("are hard to tell apart, however common they are", () => {
    // Everyone knows these characters, and still reads past the slip.
    expect(rate("佢覺得自己一個人好慘", "己", "已")).toBeGreaterThanOrEqual(2.75);
    const twins = rate("我哋都好鍾意佢呀", "鍾", "鐘");
    expect(twins).toBeGreaterThanOrEqual(2.3);
    // The same sound in another shape is plain there.
    expect(twins - rate("我哋都係噉樣做事", "事", "是")).toBeGreaterThan(1.2);
  });
});

describe("買 and 賣", () => {
  it("are planted for each other, since they look and sound alike", () => {
    expect(shown("佢琴日買咗好多嘢")).toContain("佢琴日賣咗好多嘢");
    expect(shown("佢琴日賣咗架車")).toContain("佢琴日買咗架車");
    expect(rate("佢琴日賣咗架車", "賣", "買")).toBeGreaterThanOrEqual(3);
  });

  it("rate harder for looking and sounding right at once", () => {
    const [both] = candidates(
      { text: "不如我哋去買啲嘢食先", start: 0, end: 30 },
      prepareTrack(styled, []),
      createRandom(1),
    ).filter((e) => e.replacement === "賣");
    expect(both!.kind).toBe("misheard");
    expect(both!.alsoMadeBy?.map((other) => other.kind)).toEqual(["lookalike"]);
    expect(both!.difficultyParts.at(-1)!.why).toBe("several kinds");
  });
});

describe("大 and 太", () => {
  it("are plain to tell apart, though the line reads well and they sound close", () => {
    expect(rate("佢受咗詛咒啊，右手有大笪疤痕嘅", "大", "太")).toBeLessThan(2.3);
    expect(shown("佢右手有大笪疤痕", "slurred")).not.toContain("佢右手有太笪疤痕");
  });
});

describe("slurred words", () => {
  const slurred = (text: string) => shown(text, "slurred");

  it("pass for another used in the same places that shares a sound", () => {
    expect(slurred("佢嘅朋友喺度")).toContain("佢個朋友喺度");
    expect(slurred("太多垃圾股")).toContain("太過垃圾股");
  });

  it("must sound alike, however alike they are used", () => {
    expect(slurred("我哋唔去")).not.toContain("我哋會去");
    expect(slurred("你畀我睇")).not.toContain("你喺我睇");
  });

  it("leave a 嘅 that ends the line to the particles", () => {
    expect(slurred("佢係我嘅")).not.toContain("佢係我個");
  });
});

describe("隻 and 只", () => {
  it("are fairly easy to tell apart, since they sound nothing alike", () => {
    for (const rating of [
      rate("我哋都見到嗰隻狗好得意", "隻", "只"),
      rate("我哋都話佢只係想玩下", "只", "隻"),
    ]) {
      expect(rating).toBeGreaterThanOrEqual(1.7);
      expect(rating).toBeLessThanOrEqual(2.3);
    }
  });
});

describe("common mix-ups", () => {
  it("are harder than other slips in everyday characters", () => {
    expect(shown("唔好再喺度嘈喇")).toContain("唔好在喺度嘈喇");
    const again = rate("唔好再喺度嘈喇", "再", "在");
    expect(again).toBeGreaterThan(rate("我哋都見到佢識做", "識", "色"));
  });

  it("are harder than a beginner's simpler characters, which are plain without sound", () => {
    const beginner = [
      rate("我哋都話佢係好朋友", "係", "系"),
      rate("我哋都覺得佢嘅書好靚", "嘅", "既"),
      rate("我哋都想食呢啲嘢先", "嘢", "野"),
      rate("我哋都知道佢瞓咗好耐", "瞓", "訓"),
      // The standard has these as forms of the whole word, which are subtle otherwise.
      rate("今日我哋都想去食飯", "哋", "地"),
      rate("聽日去嗰度食飯先", "嗰", "果"),
    ];
    const everyday = [
      rate("我哋都話佢係好朋友", "係", "喺"),
      rate("唔好再喺度嘈喇", "再", "在"),
      rate("我哋都見到佢返咗屋企", "返", "翻"),
    ];
    expect(Math.max(...beginner)).toBeLessThan(2);
    expect(Math.min(...everyday)).toBeGreaterThan(Math.max(...beginner));
  });
});

describe("careless slips", () => {
  const slips = (text: string) =>
    candidates({ text, start: 0, end: 30 }, prepareTrack(styled, []), createRandom(1))
      .filter((e) => e.kind === "careless")
      .map((e) => applyEdit(text, e));

  it("swap small words that are used alike, where they still fit", () => {
    expect(slips("但係我哋都想去")).toContain("不過我哋都想去");
    expect(slips("聽日我哋就會去")).toContain("聽日我哋都會去");
    // Not half of a question, nor part of a longer word.
    for (const line of slips("你會唔會去"))
      expect(line).not.toMatch(/^你[^會]唔會去$|^你會唔[^會]去$/);
    expect(slips("真係好").every((line) => !/^真[^係]/.test(line))).toBe(true);
  });

  it("are easier in a word that is said in full than in one that speech slurs", () => {
    const clear = rate("個市太多世界天線噉嘅垃圾股", "太", "好");
    expect(clear).toBeGreaterThan(2.5);
    // 嘅 is said so fast that nobody misses it.
    expect(rate("我哋都買咗佢嘅舊書", "嘅", "") - clear).toBeGreaterThan(0.2);
  });

  it("are harder where the new word goes better with both neighbors", () => {
    const [well, barely] = [
      rate("我哋聽日會去揾佢食飯", "會", "要"),
      rate("我哋聽日會去揾佢食飯", "會", "想"),
    ];
    expect(well).toBeGreaterThan(barely);
    expect(barely).toBeGreaterThanOrEqual(2.5);
  });

  it("are easier to see in two characters than in one, since the ear catches both", () => {
    expect(rate("我哋先至可以走", "先至", "一定")).toBeLessThan(
      rate("我哋聽日會去揾佢", "會", "要"),
    );
  });

  it("offer a good choice in an ordinary line, and no nonsense", () => {
    const text = "我哋跌咗唔少錢㗎喇喎";
    expect(slips(text)).toContain("佢哋跌咗唔少錢㗎喇喎");
    expect(slips("我哋聽日都會同佢哋去嗰度食飯").length).toBeGreaterThan(8);
    // 五小 sounds like 唔少, but nobody says it.
    expect(shown(text).filter((line) => line.includes("五小"))).toEqual([]);
  });

  it("turn the meaning round", () => {
    expect(slips("我哋都冇錢買")).toContain("我哋都有錢買");
    expect(slips("嗰度有人住")).toContain("嗰度冇人住");
    expect(slips("佢係我朋友")).toContain("佢唔係我朋友");
    expect(slips("我哋揾到佢喇")).toContain("我哋揾唔到佢喇");
    expect(slips("我真係唔知點算")).toContain("我真係知點算");
    expect(slips("我估唔到佢會嚟")).toContain("我估到佢會嚟");
    // Speech swallows 唔, so this needs only words that people say.
    expect(slips("我哋跌咗唔少錢")).toContain("我哋跌咗少錢");
    // These are not the opposite of anything, or are no longer Cantonese.
    for (const [text, odd] of [
      ["唔該晒你", "該晒你"],
      ["你係唔係學生", "你係係學生"],
      ["你有冇錢", "你有有錢"],
      ["有啲人", "冇啲人"],
    ] as const)
      expect(slips(text), text).not.toContain(odd);
  });

  it("get one digit of a number wrong", () => {
    expect(slips("我等咗三十二年")).toEqual(
      expect.arrayContaining(["我等咗三十四年", "我等咗二十二年"]),
    );
    expect(slips("第一次見佢")).toContain("第二次見佢");
    expect(slips("我哋8點30分食飯")).toContain("我哋8點20分食飯");
    expect(slips("我食三文治").join()).not.toContain("文治,我食四");
  });
});

describe("numbers", () => {
  it("are read the way they are written", () => {
    for (const [text, value] of [
      ...([
        ["十", 10],
        ["十二", 12],
        ["二十", 20],
        ["一百零八", 108],
        ["廿三", 23],
      ] as const),
      ...([
        ["二十五萬", 250_000],
        ["五十五萬一千", 551_000],
        ["1945", 1945],
      ] as const),
    ] as const)
      expect(valueOf(text), text).toBe(value);
    for (const odd of ["三四十", "七七八八", "三三兩兩", "萬一", "百", "一零", "三百百"])
      expect(valueOf(odd), odd).toBeNull();
  });

  const made = (number: string, after = "", before = "", counts = false) =>
    digitSlips(number, { before, after, counts }).map(({ at, digit }) =>
      [...number].map((ch, i) => (i === at ? digit : ch)).join(""),
    );

  it("become others that fit their place", () => {
    expect(made("三十二", "個", "", true)).toEqual(
      expect.arrayContaining(["三十四", "二十二", "三十一"]),
    );
    expect(made("十二", "月")).toEqual(["十一"]);
    expect(made("三", "", "星期")).toEqual(["一", "二", "四", "五", "六"]);
    expect(made("23", "號")).not.toContain("53");
    expect(made("1998", "年").every((year) => Number(year) >= 1000 && Number(year) <= 2100)).toBe(
      true,
    );
    // 兩 counts things, and 二 names them.
    expect(made("三", "個", "", true)).toContain("兩");
    expect(made("三", "月")).toContain("二");
    expect(made("三千")).toContain("兩千");
    expect(made("一百")).toContain("二百");
  });

  it("are left alone where they count nothing", () => {
    expect(made("一", "個", "", true)).toEqual([]);
    expect(made("三")).toEqual([]);
    expect(made("3", "D")).toEqual([]);
    expect(made("七七八八")).toEqual([]);
  });
});

describe("misheard words", () => {
  const heard = (text: string) => shown(text, "misheard");

  it("sound close in every syllable, not only on the whole", () => {
    for (const [text, unlike] of [
      ["我哋嘅目標係呢度", "馬票"],
      ["佢哋都係人類嚟㗎", "絕對"],
      ["聽日禮拜三去食飯", "禮拜四"],
      ["祝你一切順利啦", "順路"],
      ["我想食番薯啊", "班主"],
    ] as const)
      expect(
        heard(text).filter((line) => line.includes(unlike)),
        text,
      ).toEqual([]);
    // 攤心 sounds close too, but nobody says it.
    expect(heard("我好擔心佢")).not.toContain("我好攤心佢");
    expect(heard("我一路做嘢")).toContain("我一道做嘢");
  });

  it("add nothing to a slip in a number that sounds unlike", () => {
    const text = "我哋約咗佢禮拜三去食飯";
    const ratings = candidates(
      { text, start: 0, end: 30 },
      prepareTrack(styled, []),
      createRandom(1),
    )
      .filter((e) => e.rule === "swapped-number")
      .map((e) => [e.difficulty, e.alsoMadeBy]);
    expect(ratings).toHaveLength(5);
    for (const rating of ratings) expect(rating).toEqual([ratings[0]![0], undefined]);
  });
});

describe("tones 3 and 6", () => {
  it("sound the same, so a swap is a same-sound slip", () => {
    const kinds = candidates(
      { text: "嗰度有一笪地方可以坐", start: 0, end: 3 },
      prepareTrack(styled, []),
      createRandom(1),
    ).filter((e) => e.replacement === "達");
    expect(kinds.map((e) => e.kind)).toEqual(["same-sound"]);
  });
});

describe("Proof's typos", () => {
  // Plain lines of every length, as in a cartoon.
  const said = [
    "大雄，你返咗嚟嗱？快啲去做功課啦",
    "我今日唔想做功課，我想出去玩先",
    "你再係噉樣，媽咪會好嬲㗎",
    "你有冇啲咩法寶可以幫到我啊？",
    "呢個係可以令時間停低嘅手錶",
    "嘩，真係好犀利喎，借嚟玩下得唔得？",
    "唔好周圍亂咁用，會搞出大件事㗎",
    "我知道喇，你放心啦",
    "佢哋喺公園等緊我哋，快啲行啦",
    "點解個個都企定定唔郁嘅？",
    "因為時間已經停咗，得我哋兩個郁到",
    "噉我咪可以慢慢瞓晏覺囉",
  ];
  const cues = said.map((text, i) => ({ text, start: i * 2.6, end: i * 2.6 + 2.4 }));

  it("are subtler than by the core's own numbers, for about as much of each fruit", async () => {
    const play = async (pack: typeof cantonese) => {
      const typos: number[] = [];
      const ratings: number[] = [];
      for (let seed = 1; seed <= 14; seed++) {
        const planter = await createPlanter([{ id: "t", cues, playWhole: true }], pack, {
          ...{ seed, standard: cantoCaptions },
        });
        for (const { lines, rating } of planter.segments()) {
          ratings.push(rating);
          typos.push(...lines.flatMap((l) => l.typos.map((t) => t.difficulty)));
        }
      }
      const mean = (list: number[]) => list.reduce((sum, x) => sum + x, 0) / list.length;
      return {
        typo: mean(typos),
        plain: typos.filter((d) => d < 1.5).length / typos.length,
        rating: mean(ratings),
      };
    };
    const { segments: _, ...untuned } = cantonese;
    const [now, before] = [await play(cantonese), await play(untuned)];
    expect(now.typo - before.typo).toBeGreaterThan(0.15);
    expect(now.plain).toBeLessThan(before.plain * 0.75);
    expect(Math.abs(now.rating - before.rating)).toBeLessThan(0.25);
    // It plays 28 whole games, which takes a slow computer about as long as the usual limit.
  }, 15_000);
});

describe("people talking at once", () => {
  const typos = [{ start: 2, end: 3, difficulty: 2 }];
  const round = (...texts: string[]) =>
    texts.map((original, i) => ({ original, start: i * 2, end: i * 2 + 2, typos }));

  it("make a segment up to about two fruits harder", () => {
    const alone = rateSegment(
      styled,
      round("我哋聽日去公園玩", "佢話要買啲嘢食先", "噉就早啲起身啦"),
    );
    const some = rateSegment(
      styled,
      round("我哋聽日去公園玩", "-佢話要買嘢\n-我唔去啊", "噉就早啲起身啦"),
    );
    const all = rateSegment(
      styled,
      round(
        "-我哋聽日去公園玩\n-你哋等埋我先走啊",
        "-佢話要買啲嘢食先\n-邊度有嘢食啊而家",
        "-噉就早啲起身啦\n-我實起唔到身㗎喇",
      ),
    );
    expect(some - alone).toBeGreaterThan(0.2);
    expect(all - alone).toBeGreaterThan(1.5);
    expect(all - alone).toBeLessThanOrEqual(2.8);
  });
});

describe("written Chinese", () => {
  it("lists each spoken word once with forms that differ from it", () => {
    const seen = new Set(WRITTEN.map((pair) => pair.join(" ")));
    expect(seen.size).toBe(WRITTEN.length);
    for (const [spoken, written] of WRITTEN) {
      expect(written).toBeTruthy();
      expect(written).not.toBe(spoken);
    }
  });

  it("takes the place of whole words only", () => {
    expect(shown("佢哋關係好好", "written-word")).toEqual(["他們關係好好"]);
    expect(shown("噉，三個鐘之後見")).toEqual(
      expect.arrayContaining(["那，三個鐘之後見", "噉，三小時之後見"]),
    );
    // 噉 is 那 only where it opens a clause, and a clock time is no length of time.
    expect(shown("係噉講").filter((line) => line.includes("那"))).toEqual([]);
    expect(shown("聽日三點鐘", "written-hours")).toEqual([]);
  });

  it("counts whether or not a standard is on, since it is not what was said", () => {
    for (const standard of [null, cantoCaptions])
      expect(shown("我哋一齊去", "written-word", standard)).toContain("我哋一起去");
  });
});

describe("the levels' mix of kinds", () => {
  const cues = Array.from({ length: 80 }, (_, i) => ({
    start: i * 3,
    end: i * 3 + 2.5,
    text: ["你而家係噉樣㗎啦", "佢好鍾意食嘢啊", "我哋一齊去睇戲"][i % 3]!,
  }));
  const kindsAt = async (rating: 1 | 5) => {
    const session = await buildSession([{ id: "t", cues }], cantonese, {
      difficulty: { id: "test", pace: 0, stages: [{ rating, crowd: 1, extra: 0 }] },
      clips: 10,
      typoRate: 1,
      seed: 4,
      standard: cantoCaptions,
    });
    return new Set(session.clips.flatMap((c) => c.lines.map((l) => l.edit?.kind)));
  };

  it("holds every kind the lines allow, at the easiest rating as at the hardest", async () => {
    const all = ["added", "lookalike", "misheard", "same-sound", "standardization", "written"];
    for (const rating of [1, 5] as const) {
      const kinds = await kindsAt(rating);
      for (const kind of all) expect(kinds, `${kind} at ${rating}`).toContain(kind);
    }
  });

  it("gives every kind a share at every level, and none more than a quarter", () => {
    for (const mix of cantonese.levelMix!)
      for (const { id } of cantonese.kinds) {
        expect(mix[id], id).toBeGreaterThan(0);
        expect(mix[id], id).toBeLessThanOrEqual(25);
      }
  });
});

describe("the CantoCaptions standard", () => {
  const view = () => styled.standard;

  it("takes either form of a character that maps one to one, and never plants one", () => {
    const pairs = ["搵揾", "說説", "裡裏", "床牀", "艷豔", "巿市", "溫温"].map((p) => [...p]);
    for (const [a, b] of pairs as [string, string][]) {
      expect(view().rejects(a), a).toBe(false);
      expect(view().same(`我哋${a}`, `我哋${b}`), a).toBe(true);
      for (const [was, now] of [
        [a, b],
        [b, a],
      ])
        expect(shown(`我哋${was}住呢個`, undefined, cantoCaptions)).not.toContain(
          `我哋${now}住呢個`,
        );
    }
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

  it("is what the standardization kind plants", () => {
    expect(shown("我哋而家去", "other-word", cantoCaptions)).toContain("我哋宜家去");
    expect(shown("佢畀我", "other-character", cantoCaptions)).toContain("佢俾我");
    expect(shown("好啦", "other-character", cantoCaptions)).toContain("好喇");
    // With no standard, every form is right.
    expect(shown("我哋而家去", "other-word")).toEqual([]);
  });

  it("counts 咁 for 噉 a mistake only by its style, since readers meet 咁 all the time", () => {
    expect(view().rejects("咁")).toBe(true);
    expect(view().corrects("咁", "噉")).toBe(true);
    // Planted as standardization, never as another kind, and only under the standard.
    const kinds = (text: string, standard: Standard | null) =>
      candidates(
        { text, start: 0, end: 3 },
        prepareTrack(standard ? styled : setup, []),
        createRandom(1),
      )
        .filter((e) => applyEdit(text, e) === text.replace("噉", "咁"))
        .map((e) => e.kind);
    expect(kinds("我覺得係噉樣做", cantoCaptions)).toEqual(["standardization"]);
    expect(kinds("我覺得係噉樣做", null)).toEqual([]);
    expect(shown("係噉樣", "other-character", cantoCaptions)).toContain("係咁樣");
    expect(shown("係噉樣", "borrowed", cantoCaptions)).not.toContain("係咁樣");
    expect(shown("係噉樣", "borrowed")).not.toContain("係咁樣");
    expect(shown("係噉樣", "other-character")).toEqual([]);
    // Where the line has 咁 (so), the style never offers to change it to 噉.
    expect(shown("咁好", "other-character", cantoCaptions)).toEqual([]);
  });

  it("shows 嘅呢, 㗎啫, 㗎唧 and 㗎喎 one way, in the lines and in their typos", () => {
    const cue = (text: string) => ({ text, start: 0, end: 3 });
    const pairs = [
      ["㗎呢", "嘅呢"],
      ["嘅啫", "㗎啫"],
      ["嘅唧", "㗎唧"],
      ["嘅喎", "㗎喎"],
    ] as const;
    for (const [other, ours] of pairs) {
      const [was, now] = [`我係想幫佢${other}！`, `我係想幫佢${ours}！`];
      expect(fitScript(styled, [cue(was)])[0]!.text).toBe(now);
      expect(view().same(was, now)).toBe(true);
      // Nor does a typo write it so, by swapping a character or adding one.
      for (const text of [now, `我係想幫佢${ours[1]}！`, `我係想幫佢${ours[0]}！`]) {
        const typos = shown(text, undefined, cantoCaptions);
        expect(typos.length).toBeGreaterThan(0);
        for (const typo of typos) expect(typo).not.toContain(other);
      }
    }
    // Where no clause ends, they are two words.
    expect(fitScript(styled, [cue("我嘅呢一份感動")])[0]!.text).toBe("我嘅呢一份感動");
  });

  it("rates a slip between forms readers see all the time among the hardest", () => {
    const rating = (text: string, was: string, now: string) =>
      candidates({ text, start: 0, end: 3 }, prepareTrack(styled, []), createRandom(1), {
        rules: cantonese.rules.filter((r) => r.kind === "standardization"),
      }).find((e) => applyEdit(text, e) === text.replace(was, now))!.difficulty;
    // 咁 is everywhere. The middle of a line is where a typo hides best.
    expect(rating("我覺得應該係噉樣做先啱", "噉", "咁")).toBeGreaterThanOrEqual(3.5);
  });
});
