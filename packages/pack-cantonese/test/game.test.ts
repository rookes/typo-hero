// The Cantonese game pack and the CantoCaptions standard.
import {
  applyEdit,
  buildSession,
  createPlanter,
  candidates,
  chars,
  checkRule,
  createRandom,
  findEndings,
  fitScript,
  levelOf,
  loadPack,
  prepareTrack,
  rateChange,
  rateSegment,
  type Standard,
} from "@typo-hero/core";
import { beforeAll, describe, expect, it } from "vitest";
import { PARTICLES } from "../src/game/data";
import { digitSlips, valueOf } from "../src/game/numbers";
import { WRITTEN } from "../src/game/written";
import cantonese, { cantoCaptions, standards } from "../src/index";
import { ANSWERS, CLEAR, type Comparison } from "./comparisons";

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

/** The same, with the typo marked in its line, as 我哋唔[夠→够]時間喇. To the full, not cut off at 1 and 5. */
const sum = (marked: string) => {
  const [, before, was, now, after] = /^(.*)\[(.*)→(.*)\](.*)$/u.exec(marked)!;
  const wanted = `${before}${now}${after}`;
  const cue = { text: `${before}${was}${after}`, start: 0, end: 30 };
  const ctx = prepareTrack(styled, []);
  const made = candidates(cue, ctx, createRandom(1));
  // One that no rule makes any more still says something about ratings.
  const start = chars(before!).length;
  const change = { start, end: start + chars(was!).length, replacement: now!, kind: "misheard" };
  const typo = made.find((e) => applyEdit(cue.text, e) === wanted) ?? rateChange(cue, change, ctx);
  return typo.difficultyParts.reduce((total, part) => total + part.amount, 0);
};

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
    // Nor is its last character said twice after it. What is not beside it is as it was.
    const further = (names: string[]) =>
      all(names).flatMap((e) => (e.start > 3 ? [applyEdit(text, e)] : []));
    expect(all(["大雄"]).map((e) => applyEdit(text, e))).not.toContain("大雄雄你返咗嚟嗱？");
    expect(further(["大雄"])).toEqual(further([]));
    expect(further(["大雄"]).length).toBeGreaterThan(0);
  });

  it("reads a name as one word, so that none of it joins a word beside it", () => {
    const text = "多啦A夢嚟喇";
    const howWell = (names: string[]) => {
      const ctx = prepareTrack(styled, [], names);
      const made = candidates({ text, start: 0, end: 3 }, ctx, createRandom(1));
      return made.find((e) => applyEdit(text, e) === `好${text}`)?.weight ?? 0;
    };
    // 好 goes with 多, and not with a name that starts with it.
    expect(howWell(["多啦A夢"])).toBeLessThan(howWell([]));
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
      "結他真係好靚啊我哋都知",
      "佢結他真係好靚我哋都知",
      "我哋都知佢結他真係好靚",
    ].map(rated);
    expect(first!).toBeLessThan(second!);
    expect(second!).toBeLessThan(middle!);
  });
});

describe("how hard a typo is, with time to look", () => {
  const holds = ([harder, easier]: Comparison) => sum(harder) > sum(easier);

  it("follows every clear judgement", () => {
    expect(CLEAR.filter((pair) => !holds(pair))).toEqual([]);
  });

  it("follows at least three in four of the other answers", () => {
    // When more hold, raise this. Never lower it to let a change through.
    expect(ANSWERS.filter(holds).length / ANSWERS.length).toBeGreaterThanOrEqual(0.75);
  });

  it("is less in the words a beginner knows first than where two characters look alike", () => {
    const plain = [
      "佢[搵到→搵至]我枝墨水筆喇",
      "仲有[佢→距]哋吖",
      "你[睇下→看看]，我條蘿蔔出芽喇",
    ].map(sum);
    const subtle = [
      "我哋見到佢畫咗個[圓→圖]形喺度",
      "我哋都見到佢[鎖→鎮]住咗道門",
      "我哋都見到隻[鳥→烏]飛咗去",
    ].map(sum);
    expect(Math.max(...plain)).toBeLessThan(Math.min(...subtle));
  });

  it("is more in a longer line, which takes longer to read", () => {
    expect(sum("我哋琴日同佢哋去食飯嗰陣都見到佢[識→色]做嘢")).toBeGreaterThan(
      sum("我哋都見到佢[識→色]做嘢"),
    );
  });

  it("is less for two characters than for one, put in or left out", () => {
    expect(sum("所以[→如果]我而家要帶你過去見佢")).toBeLessThan(sum("我可以救[→到]佢"));
    expect(sum("既然你噉樣講嘅，就畀你[睇下→]啦")).toBeLessThan(sum("我買咗佢[嘅→]舊書返嚟睇"));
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
    expect(subtle).toBeGreaterThan(plain);
    expect(plain).toBeGreaterThan(obvious);
    expect(rate("來緊㗎喇，你等等", "來", "来")).toBeLessThan(subtle);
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

  it("are likelier the more often people say them there", () => {
    const weights = (text: string) => {
      const ctx = prepareTrack(styled, []);
      const made = candidates({ text, start: 0, end: 3 }, ctx, createRandom(1));
      const chosen = made.filter((e) => e.rule === "added-word");
      return new Map(chosen.map((e) => [applyEdit(text, e), e.weight]));
    };
    const [common, rare] = ["我鍾意咗佢", "又鍾意咗佢"].map((now) => weights("鍾意咗佢").get(now));
    expect(common).toBeGreaterThan(rare ?? 0);
  });

  it("are never a number, nor 話", () => {
    for (const text of ["多謝你返嚟", "大雄都嚟咗", "我鍾意呢個"])
      for (const now of added(text)) expect(now).not.toMatch(/[三四五話]/u);
  });

  it("never part a verb from its ending, nor follow a noun with one", () => {
    for (const now of ["你聽走住啊", "你聽睇住啊"]) expect(added("你聽住啊")).not.toContain(now);
    for (const now of added("出年萬聖節我都要去"))
      expect(now).not.toMatch(/節[咗晒緊過住到返埋得]/u);
    expect(added("佢追到嚟喇")).toContain("佢追到咗嚟喇");
    // The same for every affix, alone or after 唔, and for a noun that starts with a verb (食物).
    for (const [start, end] of [
      ["我食", "到嘢喇"],
      ["我食", "唔到嘢喇"],
      ["你睇", "下佢哋"],
      ["佢跌", "親隻腳"],
      ["你做", "完未"],
      ["件衫細", "啲喇"],
      ["阿", "爸返嚟喇"],
    ] as const)
      for (const now of added(start + end))
        if (now.startsWith(start) && now.endsWith(end))
          // Two affixes may follow each other, as in 食返到.
          expect(now.slice(start.length, -end.length)).toMatch(
            /^[唔得]?[咗晒緊過住到返埋得下親起完極]$/u,
          );
    for (const now of added("啲食物我哋都要"))
      expect(now).not.toMatch(/物[唔得]?[咗晒緊過住到返埋得下親起完極]/u);
  });

  it("are never a particle, nor spelled as one", () => {
    const { particles } = styled.standard;
    // 下 and 罷 are everyday words as well, and so is 呢 before a noun.
    const all = particles!.particles.map((p) => p.text).filter((p) => !"下罷".includes(p));
    for (const particle of all) expect(PARTICLES, particle).toContain(particle);
    const elsewhere = ["嘅", "呢"];
    for (const text of ["呢啲嘢始終講緣份", "係為佢做", "佢話想去旅行", "我哋聽日都會去嗰度食飯"])
      for (const now of shown(text, undefined, cantoCaptions))
        for (const ch of all)
          if (!elsewhere.includes(ch) && !text.includes(ch)) expect(now, now).not.toContain(ch);
  });

  it("are spelled as people write them, though the dictionary takes 咁 and 噉 for one word", () => {
    const lines = ["你做多嘢", "佢有多錢", "點解你好", "呢啲嘢貴"].flatMap(added);
    expect(lines.some((now) => now.includes("咁"))).toBe(true);
    for (const now of lines) expect(now).not.toMatch(/噉[多好貴]/u);
    // Not even where the line has the other form already.
    const beside = shown("我睇佢書𠸏", "added-word", cantoCaptions);
    expect(beside).toContain("我睇佢嘅書𠸏");
    expect(beside).not.toContain("我睇佢𠸏書𠸏");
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
    // Whole games again, which a busy computer builds slowly.
  }, 15_000);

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

  it("is easier with plain typos than with subtle ones, in the same lines", () => {
    const lines = ["我哋見到佢畫咗個圓形喺度", "我哋都見到佢鎖住咗道門"] as const;
    const plain = fruit(lines.map((line) => [line, ["佢", "距"]]));
    const subtle = fruit([
      [lines[0], ["圓", "圖"]],
      [lines[1], ["鎖", "鎮"]],
    ]);
    expect(plain).toBeLessThan(subtle);
  });
});

describe("how the rarity of a character counts", () => {
  it("is harder in a rare word than in an everyday one", () => {
    // 空殼 is seldom said, though 空 is common. The word makes it hard, not the character.
    expect(sum("呢間公司係[空→兇]殼公司嚟㗎")).toBeGreaterThan(sum("我哋今日冇[空→兇]去食飯"));
  });

  it("goes by the character where its word is rarer", () => {
    // 瞓咗 is no common word, but everyone knows 瞓.
    expect(sum("佢話佢[瞓→訓]咗喺度")).toBeLessThan(sum("嗰度有一[笪→達]地方可以坐"));
  });

  it("is hard in a character known only from one word, unless it stands in that word", () => {
    for (const now of ["立", "拉"])
      expect(sum(`我唔識讀呢個[垃→${now}]字點讀`)).toBeGreaterThan(
        sum(`你將啲[垃→${now}]圾攞去掉啦`),
      );
  });
});

describe("買 and 賣", () => {
  it("are planted for each other, since they look and sound alike", () => {
    expect(shown("佢琴日買咗好多嘢")).toContain("佢琴日賣咗好多嘢");
    expect(shown("佢琴日賣咗架車")).toContain("佢琴日買咗架車");
  });

  it("are one typo, though rules of two kinds make it", () => {
    const made = candidates(
      { text: "不如我哋去買啲嘢食先", start: 0, end: 30 },
      prepareTrack(styled, []),
      createRandom(1),
    ).filter((e) => e.replacement === "賣");
    expect(made.map((e) => e.kind)).toEqual(["misheard"]);
  });
});

describe("lookalikes", () => {
  it("are planted where people mix them up, whichever is the commoner", () => {
    expect(shown("佢哋兩個差唔多高")).toContain("佢哋兩個着唔多高");
    expect(shown("佢仲未瞓着")).toContain("佢仲未瞓差");
    // It is harder to see that a less common character has become a common one.
    expect(sum("佢仲未瞓[着→看]")).toBeLessThan(sum("我哋要咁樣[看→着]待佢"));
  });

  it("that look only somewhat alike are easier to see than true ones", () => {
    expect(sum("我想[買→貝]嘢")).toBeLessThan(sum("我想[買→賣]嘢"));
    expect(sum("我想[買→置]嘢")).toBeLessThan(sum("我想[買→貴]嘢"));
    expect(sum("我[直→自]頭話")).toBeLessThan(sum("我[直→真]頭話"));
  });

  it("that look only somewhat alike are only in the two easiest fruits", async () => {
    const texts = ["如果佢唔嚟呢", "佢住喺呢度好耐", "你話畀我知啦", "講嚟講去都係噉"];
    const cues = Array.from({ length: 60 }, (_, i) => ({
      start: i * 3,
      end: i * 3 + 2.5,
      text: texts[i % texts.length]!,
    }));
    const fruits: number[] = [];
    for (let seed = 1; seed <= 8; seed++) {
      const planter = await createPlanter([{ id: "t", cues }], cantonese, {
        seed,
        standard: cantoCaptions,
      });
      for (const { lines, rating } of planter.segments())
        for (const { rule } of lines.flatMap((l) => l.typos))
          if (rule === "plain-lookalike") fruits.push(levelOf(rating));
    }
    expect(fruits.length).toBeGreaterThan(0);
    expect(Math.max(...fruits)).toBeLessThanOrEqual(2);
  });
});

describe("strange typos", () => {
  /** The hardest fruit that may hold a typo: 5 for any. */
  const upTo = (was: string, now: string) => {
    const cue = { text: was, start: 0, end: 3 };
    const edit = candidates(cue, prepareTrack(styled, []), createRandom(1)).find(
      (e) => applyEdit(was, e) === now,
    );
    return edit && (edit.upToLevel ?? 5);
  };

  it("of two characters at once are only for the two easiest fruits", () => {
    expect(upTo("佢係學生", "如果佢係學生")).toBe(2);
    expect(upTo("我真係知道你去邊", "我知道你去邊")).toBe(2);
    expect(upTo("但係我哋去", "不過我哋去")).toBe(2);
    expect(upTo("佢係學生", "佢就係學生")).toBe(5);
    expect(upTo("我都想去", "我想去")).toBe(5);
    expect(upTo("你會去", "你要去")).toBe(5);
  });

  it("never write a word as a particle that sounds or looks like it", () => {
    for (const [was, now] of [
      ["邊有可能", "邊有嗬能"],
      ["多謝大家", "多謝大𠺢"],
      ["你太過份喇", "你太喎份喇"],
      ["幫我攞住佢", "幫我囖住佢"],
      ["呢個價錢好平", "呢個㗎錢好平"],
    ] as const)
      for (const standard of [null, cantoCaptions])
        expect(shown(was, undefined, standard)).not.toContain(now);
    // 𠹻 is a word (一𠹻味), however much it looks like 𠻹.
    expect(shown("佢喺度斟水", undefined, cantoCaptions)).toContain("佢喺度𠹻水");
  });

  it("are never in a cry, which people write as they like", () => {
    const changed = (text: string, cry: string) =>
      ["same-sound", "misheard", "misheard-syllable", "slurred", "lookalike", "plain-lookalike"]
        .flatMap((rule) => shown(text, rule, cantoCaptions))
        .filter((now) => !now.startsWith(cry));
    expect(changed("嘿你好", "嘿")).toEqual([]);
    expect(changed("哎吔，好痛", "哎吔")).toEqual([]);
    // 頂 is a cry too, but not here.
    expect(changed("頂唔順喇", "頂")).not.toEqual([]);
  });

  it("never use a character that nobody writes", () => {
    for (const rule of ["misheard", "misheard-syllable"])
      for (const text of ["呢度有老虎", "你好肥胖"])
        for (const now of shown(text, rule, cantoCaptions)) expect(now).not.toMatch(/[虍畚]/u);
  });
});

describe("大 and 太", () => {
  it("are no slip of the ear, though they sound close", () => {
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

describe("common mix-ups", () => {
  it("are offered", () => {
    expect(shown("唔好再喺度嘈喇")).toContain("唔好在喺度嘈喇");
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

  it("are harder where the new word goes better with both neighbors", () => {
    expect(sum("我哋聽日[會→要]去揾佢食飯")).toBeGreaterThan(sum("我哋聽日[會→想]去揾佢食飯"));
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
    expect(heard("佢教訓咗我一餐")).toContain("佢夠瞓咗我一餐");
  });

  it("go by how a word is said, not by other readings of its characters", () => {
    // 期 is gei1 in old texts, and 假 is gaa2 when it means fake. Nobody says 假期 so.
    expect(heard("我放咗假期先")).not.toContain("我放咗搞基先");
    expect(heard("跟住佢就走咗")).not.toContain("金字佢就走咗");
  });

  it("may be one small step away, or further where something else confuses the two", () => {
    const now = (text: string) => shown(text);
    // zek3 and sek6 differ twice, and the two are neither used alike nor look alike.
    expect(now("呢隻狗好得意")).not.toContain("呢石狗好得意");
    // caan1 and saan1 differ once. So do siu1 and siu2, if only in the tone.
    expect(now("佢教訓咗我一餐")).toContain("佢教訓咗我一山");
    expect(now("期待咗好耐嘅炭燒松茸時間喇")).toContain("期待咗好耐嘅炭少松茸時間喇");
    // 就 and 又 differ as much, but are used in the same places.
    expect(now("佢根本就冇錢")).toContain("佢根本又冇錢");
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
    expect(view().corrects("宜家", "而家")).toBe(true);
    expect(view().rejects("我地")).toBe(true);
  });

  it("leaves forms that people choose freely between alone, in any word", () => {
    for (const [was, now] of [
      ["我交畀你", "我交俾你"],
      ["佢畀面我", "佢俾面我"],
      ["我撳鐘喇", "我㩒鐘喇"],
      ["四圍瀰漫住煙", "四圍彌漫住煙"],
      ["盡情玩啦", "儘情玩啦"],
      // Ones that the dictionary writes both ways.
      ["搬張櫈嚟", "搬張凳嚟"],
      ["成份報告", "成分報告"],
      ["佢有計劃", "佢有計畫"],
      ["佢係唯一", "佢係惟一"],
    ] as const) {
      expect(view().same(was, now), was).toBe(true);
      expect(shown(was, undefined, cantoCaptions), was).not.toContain(now);
      expect(shown(now, undefined, cantoCaptions), now).not.toContain(was);
    }
    expect(view().rejects("俾")).toBe(false);
  });

  it("still takes what it chooses between for mistakes, whatever the dictionary accepts", () => {
    for (const [was, now] of [
      ["唔止佢", "唔只佢"],
      ["佢仲有錢", "佢重有錢"],
      ["佢係噉講", "佢係咁講"],
      ["仲有剩返", "仲有剩番"],
      ["早唞喇", "早抖喇"],
    ] as const)
      expect(view().same(was, now), was).toBe(false);
  });

  it("leaves every particle that ends a clause as it is", () => {
    const chart = view().particles!;
    const endings = (text: string) => findEndings(text, chart).map((ending) => ending.text);
    for (const text of [
      "好啦，我哋走喇",
      "你都知㗎啦",
      "乜嘢啊？係咪真㗎？",
      "噉就得㗎嘞，唔使驚喎",
      "係我嘅",
      "佢話想去𠻹啊",
      "香港有地震㗎咩吓？",
    ]) {
      const lines = shown(text, undefined, cantoCaptions);
      expect(lines.length, text).toBeGreaterThan(0);
      for (const line of lines) expect(endings(line), line).toEqual(endings(text));
    }
    // Nor one that is a cry by itself.
    for (const line of shown("啊！唔好意思", undefined, cantoCaptions))
      expect(line).toContain("啊！");
    // Nor is one swapped for another inside a line, but the 啦 of 啦啦聲 is part of a word.
    for (const text of ["嚟啦嚟啦，一齊唱啦", "呢啲係佢嘅嘢"])
      for (const line of shown(text, undefined, cantoCaptions))
        expect(line).not.toMatch(/喇|嗱|𠸏/u);
    for (const line of shown("你真係喇你知唔知", undefined, cantoCaptions))
      expect(line).toContain("喇");
    expect(shown("佢啦啦聲走咗", undefined, cantoCaptions)).toContain("佢喇啦聲走咗");
    // 嘅 inside a phrase is a word like any other.
    expect(shown("我買咗佢嘅書", undefined, cantoCaptions)).toContain("我買咗佢書");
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
    expect(shown("係噉樣", "other-character", cantoCaptions)).toContain("係咁樣");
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
});
