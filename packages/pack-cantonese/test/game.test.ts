// The Cantonese game pack and the CantoCaptions standard.
import {
  applyEdit,
  buildSession,
  candidates,
  checkRule,
  createRandom,
  levelOf,
  loadPack,
  prepareTrack,
  rateSegment,
  type Standard,
} from "@typo-hero/core";
import { beforeAll, describe, expect, it } from "vitest";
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

  it("writes a name another way only where it can be heard", () => {
    const text = "大雄你返咗嚟嗱？";
    const all = (names: string[]) =>
      candidates({ text, start: 0, end: 3 }, prepareTrack(styled, [], names), createRandom(1));
    const inName = (names: string[]) => all(names).filter((e) => e.start < 2 && e.end > 0);
    const far = (e: { start: number; end: number; replacement: string }) =>
      styled.measures.distance("sound", [...text].slice(e.start, e.end).join(""), e.replacement);
    expect(inName([]).some((e) => e.kind === "same-sound")).toBe(true);
    // What is left can be heard, such as 大同, and the rest of the line is as it was.
    const left = inName(["大雄"]);
    expect(left.map((e) => e.replacement)).toContain("同");
    for (const e of left) expect(far(e), e.note).toBeGreaterThan(0.25);
    const outside = (names: string[]) => all(names).filter((e) => e.start >= 2);
    expect(outside(["大雄"])).toEqual(outside([]));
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
    expect(shown("我嘅書", "dropped-word")).toContain("我書");
  });

  it("never writes an everyday character as one that is rare in Cantonese", () => {
    for (const [text, odd] of [
      ["我覺得係噉樣做", "禁"],
      ["佢真係咁叻", "禁"],
      ["佢同我去", "俄"],
    ] as const)
      expect(shown(text).filter((line) => line.includes(odd))).toEqual([]);
    // Slips people really make stay.
    expect(shown("我覺得係噉", "mixup")).toContain("我覺得系噉");
  });

  it("rates a typo by where it is in the line: easiest at the start", () => {
    const rated = (text: string) => rate(text, "説", "說");
    const [first, second, middle] = ["説佢好靚", "佢説好靚嘅", "我哋都知佢説嘅嘢"].map(rated);
    expect(middle! - first!).toBeCloseTo(1);
    expect(middle! - second!).toBeCloseTo(0.3);
  });
});

describe("how hard a typo is, with time to look", () => {
  it("is little in the words a beginner knows first", () => {
    expect(rate("佢搵到我枝墨水筆喇", "到我", "到哦")).toBeLessThan(1.5);
    expect(rate("仲有佢哋吖", "佢", "距")).toBeLessThan(1.5);
    expect(rate("呢隻貓好懶惰㗎", "㗎", "架")).toBeLessThan(1.5);
    expect(rate("你睇下，我條蘿蔔出芽喇", "睇下", "看看")).toBeLessThan(1.5);
    // The same slip in a word fewer readers know is harder.
    expect(rate("成個廚房瀰漫住香味", "瀰", "彌")).toBeGreaterThan(3);
  });

  it("is most for a word left out, since there is nothing wrong to see", () => {
    expect(rate("我買咗佢嘅舊書返嚟睇", "嘅", "")).toBeGreaterThanOrEqual(3.5);
    expect(rate("我哋買咗三隻杯返嚟", "隻", "")).toBeGreaterThanOrEqual(3.5);
    // Harder than one added, or written as another.
    const added = rate("我哋聽日一齊去學校", "去學校", "去咗學校");
    expect(rate("我買咗佢嘅舊書返嚟睇", "嘅", "")).toBeGreaterThan(added);
  });

  it("is little for one particle as another, which any reader can check in the standard", () => {
    expect(rate("佢搵到我枝墨水筆喇", "喇", "嗱")).toBeLessThan(2.5);
    expect(rate("今日個天好靚啊", "啊", "呀")).toBeLessThan(2.5);
  });

  it("is little for a form nobody uses, and most for one that looks the same", () => {
    expect(rate("我覺得佢哋係噉", "佢", "渠")).toBeLessThan(2.5);
    expect(rate("我哋都知佢説嘅嘢", "説", "說")).toBeGreaterThan(3.5);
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
          typos: typos.map(([was, now]) => ({ difficulty: rate(original, was, now) })),
        })),
      ),
    );

  it("is an easy one when every typo is in an everyday word, though other words are rare", () => {
    expect(
      fruit([
        ["隻烏龜冬眠緊啊"],
        ["你睇下，我條蘿蔔出芽喇", ["睇下", "看看"]],
        ["佢搵到我枝墨水筆喇", ["到我", "到哦"], ["喇", "嗱"]],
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

  it("is hard when the typos are subtle, though the lines are plain", () => {
    expect(
      fruit([
        ["我哋都知佢説嘅嘢", ["説", "說"]],
        ["我覺得應該係噉樣做先啱", ["噉", "咁"]],
      ]),
    ).toBeGreaterThanOrEqual(4);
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

  it("prefers the Hong Kong forms of characters, inside any word", () => {
    expect(view().rejects("小說")).toBe(true);
    expect(view().rejects("小説")).toBe(false);
    expect(view().same("佢講小說", "佢講小説")).toBe(false);
    expect(setup.standard.same("佢講小說", "佢講小説")).toBe(true);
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
    expect(shown("佢講小説", "other-character", cantoCaptions)).toContain("佢講小說");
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
    expect(shown("係噉樣", "mixup", cantoCaptions)).not.toContain("係咁樣");
    expect(shown("係噉樣", "mixup")).not.toContain("係咁樣");
    expect(shown("係噉樣", "other-character")).toEqual([]);
    // Where the line has 咁 (so), the style never offers to change it to 噉.
    expect(shown("咁好", "other-character", cantoCaptions)).toEqual([]);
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
