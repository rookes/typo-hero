// Proof: planning its segments, and the rules of play.
import { describe, expect, it } from "vitest";
import {
  canTellApart,
  createGameEvents,
  createPlanter,
  createProof,
  charSpot,
  type Cue,
  type TrackCues,
  cutScene,
  defineGamePack,
  type Edit,
  gapSpot,
  type GameEventMap,
  joinLines,
  levelOf,
  type MarkUnit,
  type PlannedSegment,
  PROOF_SCORE,
  type ProofCare,
  SCENE,
  SEGMENTS,
  type Segments,
} from "../src/index";
import { generic } from "./fixtures/generic";

const edit = (start: number, end: number, replacement: string, difficulty = 3): Edit => ({
  start,
  end,
  replacement,
  kind: "k",
  rule: "r",
  note: "",
  weight: 1,
  features: {},
  difficulty,
  difficultyParts: [],
  factorValues: {},
});

type Text = [text: string, ...typos: Edit[]];

/** Segments of two-second lines, one straight after another; each new scene is later on. */
function plan(...segments: { lines: Text[]; scene?: number; rating?: number }[]): PlannedSegment[] {
  let index = 0;
  return segments.map(({ lines, scene = 0, rating = 3 }, section) => ({
    rating,
    lines: lines.map(([original, ...typos]) => {
      const start = index++ * 2 + scene * 100 + 1;
      return {
        track: "t",
        index,
        start,
        end: start + 2,
        original,
        section,
        scene,
        hot: false,
        pause: Infinity,
        typos,
      };
    }),
  }));
}

describe("a game of Proof", () => {
  // "go hame now / and sty there": a wrong letter, and a missing one.
  const two = () =>
    plan(
      {
        lines: [
          ["go home now", edit(4, 5, "a")],
          ["and stay there", edit(6, 7, "")],
        ],
      },
      { lines: [["the end", edit(4, 5, "a")]], scene: 1, rating: 4.6 },
    );
  const a = charSpot(4);
  const gap = gapSpot(12 + 6);

  function begin(planned = two()) {
    const events = createGameEvents();
    const seen: { type: keyof GameEventMap; e: unknown }[] = [];
    events.on("*", (type, e) => seen.push({ type, e }));
    return { proof: createProof(planned, { events }), seen };
  }

  it("shows a segment's lines as one text, and plays just them", () => {
    const { proof } = begin();
    const [first, last] = proof.segments;
    expect(first).toMatchObject({ text: "go hame now\nand sty there", level: 3, jump: false });
    expect(first!.lines.map((l) => [l.number, l.from, l.shown])).toEqual([
      [0, 0, "go hame now"],
      [1, 12, "and sty there"],
    ]);
    // A scene has room before its first line and after its last.
    const [opens, closes] = [first!.lines[0]!, first!.lines.at(-1)!];
    expect(first!.play.from).toBeCloseTo(Math.max(0, opens.start - SCENE.lead));
    expect(first!.play.to).toBeCloseTo(closes.end + SCENE.tail);
    expect(last).toMatchObject({ level: 5, jump: true });
    expect(last!.play.from).toBeCloseTo(last!.lines[0]!.start - SCENE.lead);
  });

  it("plays the lines passed over on the way the first time only", () => {
    const [one, other] = plan({ lines: [["go home now"]] }, { lines: [["oh"], ["the end"]] });
    const [oh, end] = other!.lines;
    const { proof } = begin([one!, { ...other!, lines: [end!], passed: [oh!] }]);
    const [first, last] = proof.segments;
    // The first stops short of the line to be passed over, and the next starts there.
    expect(first!.play.to).toBeCloseTo(2.95);
    expect(first!.start).toBe(first!.play.from);
    expect(last).toMatchObject({ text: "the end", passed: [{ original: "oh" }], jump: false });
    expect(last!.start).toBeCloseTo(2.8);
    expect(last!.play.from).toBeCloseTo(4.8);
  });

  it("marks and clears spots, and says so only when something changed", () => {
    const { proof, seen } = begin();
    expect(proof.mark([a, a], true)).toBe(true);
    expect(proof.mark([a], true)).toBe(false);
    // Anywhere in a space is the one gap.
    proof.mark([charSpot(2)], true);
    expect([...proof.marks]).toEqual([a, gapSpot(2)]);
    expect(proof.mark([gapSpot(3)], false)).toBe(true);
    expect(seen.map((s) => s.e)).toEqual([
      { on: true, marks: 1 },
      { on: true, marks: 2 },
      { on: false, marks: 1 },
    ]);
  });

  it("judges the marks once they are locked in, and goes on when asked", () => {
    const { proof, seen } = begin();
    proof.next();
    expect(proof.segment!.number).toBe(0); // not before it is locked in
    proof.mark([a, gap], true);
    const score = proof.lock(1)!;
    expect(score).toMatchObject({ perfect: true, wrong: [], seconds: 1 });
    expect(score.typos.map((t) => [t.original, t.outcome, t.range])).toEqual([
      ["go home now", "caught", { from: 4, to: 5 }],
      ["and stay there", "caught", { from: 18, to: 18 }],
    ]);
    // Events name each line, and count its own characters.
    expect(seen.at(-1)).toEqual({
      type: "answer",
      e: {
        level: 3,
        typos: [
          { line: 0, range: { from: 4, to: 5 }, outcome: "caught" },
          { line: 1, range: { from: 6, to: 6 }, outcome: "caught" },
        ],
        wrong: [],
        perfect: true,
        points: score.points,
      },
    });
    expect(proof.lock(1)).toBeNull();
    expect(proof.mark([a], false)).toBe(false);
    proof.next();
    expect(proof.segment!.number).toBe(1);
    expect(proof.marks.size).toBe(0);
    proof.lock(1);
    expect(proof.next()).toBeNull();
    expect(proof.finish()).toMatchObject({ complete: true, planned: 2, planted: 3, seconds: 6 });
  });

  it("counts only the segments that were answered when it ends early", () => {
    const { proof, seen } = begin();
    proof.lock(1);
    proof.next();
    proof.mark([1], true);
    const result = proof.finish();
    expect(result).toMatchObject({ complete: false, planned: 2, planted: 3, points: 0 });
    expect(result.segments).toHaveLength(1);
    expect(proof.lock(1)).toBeNull();
    proof.finish();
    expect(seen.filter((s) => s.type === "run-end")).toHaveLength(1);
  });

  /** The points for one line of text, marked with no care taken unless it says so. */
  function points(
    text: Text,
    marks: number[],
    unit: MarkUnit = "character",
    { first = false, unaided = false }: Partial<ProofCare> = {},
  ) {
    const proof = createProof(plan({ lines: [text] }), { unit });
    proof.mark(marks, true);
    if (!first) proof.giveUp("first");
    if (!unaided) proof.giveUp("unaided");
    return proof.lock(1000)!.points;
  }
  /** A line of Chinese with its first characters wrong, two apart, and marks on characters. */
  const chinese = (length: number, typos: number): Text => [
    "一二三四五六七八九十百千萬天地人".slice(0, length),
    ...Array.from({ length: typos }, (_, i) => edit(i * 2, i * 2 + 1, "口")),
  ];
  const at = (...list: number[]) => list.map(charSpot);

  it("makes every segment worth 100, shared between its typos", () => {
    // Each miss takes back half of what a typo is worth.
    const five = chinese(16, 5);
    expect(points(five, at(0, 2, 4, 6, 8))).toBe(139);
    expect(points(five, at(0, 2, 4, 6))).toBe(70); // 80, less half of 20
    const three = chinese(16, 3);
    expect(points(three, at(0, 2, 4))).toBe(139);
    expect(points(three, at(0, 2))).toBe(50);
    // Two misses undo a catch.
    expect(points(three, at(0))).toBe(0);
    // In a language counted by words, half a typo is worth half its share.
    const words: Text = [
      "their old hat was on the back of that chair",
      edit(3, 5, "re"),
      edit(10, 13, "hut"),
    ];
    expect(points(words, [charSpot(3), charSpot(11)], "word")).toBe(75);
    expect(points(words, at(0, 1, 2, 3, 4, 10, 11, 12), "word")).toBe(139);
  });

  it("takes a third of a typo's worth for a mistake, and more in a short line", () => {
    const { mistake } = PROOF_SCORE;
    const long = chinese(16, 1);
    expect(points(long, at(0, 9))).toBeCloseTo(100 * (1 - mistake));
    expect(points(long, at(0, 9, 10))).toBeCloseTo(100 * (1 - 2 * mistake));
    expect(points(long, at(0, 9, 10, 11))).toBe(0);
    // Marking all of a line earns nothing, however short it is.
    for (const length of [2, 3, 4, 8, 16])
      for (const place of [0, 1]) {
        const text: Text = [long[0].slice(0, length), edit(place, place + 1, "口")];
        const all = Array.from({ length }, (_, i) => i);
        expect(points(text, at(...all)), `${length} characters`).toBe(0);
      }
    const words: Text = ["their hat", edit(3, 5, "re")];
    expect(points(words, at(0, 1, 2, 3, 4, 6, 7, 8), "word")).toBe(0);
  });

  it("gives the full 100, but no more, when the only stray marks touch a typo", () => {
    expect(points(chinese(16, 1), at(0, 1))).toBe(100);
    const proof = createProof(plan({ lines: [chinese(16, 1)] }), { unit: "character" });
    proof.mark(at(0, 1), true);
    expect(proof.lock(1000)).toMatchObject({ whole: true, perfect: false, mistakes: 0, wrong: [] });
  });

  it("adds a fifth each for hearing it once and for no help, so the most is an even 200", () => {
    const one = chinese(16, 1);
    const both = { first: true, unaided: true };
    expect(points(one, at(0), "character", { first: true })).toBe(167);
    expect(points(one, at(0), "character", { unaided: true })).toBe(167);
    expect(points(one, at(0), "character", both)).toBe(200);
    // Both count whatever the marks are.
    expect(points(one, at(0, 1), "character", { first: true })).toBe(120);
    expect(points(one, at(0, 1), "character", { unaided: true })).toBe(120);
    expect(points(chinese(16, 3), at(0, 2), "character", both)).toBe(72);
  });

  it("keeps which bonuses were given up, for this segment alone", () => {
    const { proof, seen } = begin();
    expect(proof.care).toEqual({ first: true, unaided: true });
    expect(proof.giveUp("unaided")).toBe(true);
    expect(proof.giveUp("unaided")).toBe(false);
    expect(proof.care).toEqual({ first: true, unaided: false });
    expect(seen).toEqual([{ type: "bonus-lost", e: { bonus: "unaided" } }]);
    expect(proof.lock(1)).toMatchObject({ first: true, unaided: false });
    // Once the marks are locked in, everything is free.
    expect(proof.giveUp("first")).toBe(false);
    expect(proof.care).toEqual({ first: true, unaided: false });
    proof.next();
    expect(proof.care).toEqual({ first: true, unaided: true });
    proof.lock(1);
    proof.next();
    expect(proof.giveUp("first")).toBe(false);
  });

  it("takes no notice of the time", () => {
    const [quick, slow] = [1, 1000].map((seconds) => {
      const { proof } = begin();
      proof.mark([a, gap], true);
      return proof.lock(seconds)!;
    });
    expect(quick!.points).toBe(slow!.points);
    expect([quick!.seconds, slow!.seconds]).toEqual([1, 1000]);
  });

  it("remembers every line that was heard, with those passed over", () => {
    const [one] = plan({ lines: [["oh"], ["the end"]] });
    const [oh, end] = one!.lines;
    const { proof } = begin([{ ...one!, lines: [end!], passed: [oh!] }]);
    expect(proof.lock(1)!.heard).toEqual([
      { original: "oh", start: 1, end: 3 },
      { original: "the end", start: 3, end: 5 },
    ]);
  });

  it("rewards leaving a segment with no typos alone", () => {
    const { proof } = begin(plan({ lines: [["all right"]] }));
    expect(proof.lock(1000)).toMatchObject({ perfect: true, points: 200 });
  });
});

describe("names in a game of Proof", () => {
  // "oh go / see Mary nw": the name moves along by the typo before it.
  const named = () => {
    const [segment] = plan({
      lines: [["oh go"], ["so see Mary now", edit(0, 3, ""), edit(13, 14, "")]],
    });
    const [first, last] = segment!.lines;
    return [{ ...segment!, lines: [first!, { ...last!, names: [{ from: 7, to: 11 }] }] }];
  };
  const mary = [10, 11, 12, 13].map(charSpot);

  it("are where the shown text has them", () => {
    const { segment } = createProof(named());
    expect(segment!.text).toBe("oh go\nsee Mary nw");
    expect(segment!.lines.map((l) => l.names)).toEqual([[], [{ from: 4, to: 8 }]]);
    expect(mary.every((spot) => segment!.free.has(spot))).toBe(true);
    expect(segment!.free.size).toBe(7);
  });

  it("can be marked, and cost nothing", () => {
    const [plain, marked] = [[], mary].map((extra) => {
      const proof = createProof(named());
      proof.mark([gapSpot(6), gapSpot(16), ...extra], true);
      return { marks: proof.marks.size, score: proof.lock(2)! };
    });
    expect(marked!.marks).toBe(plain!.marks + 4);
    expect(plain!.score).toMatchObject({ perfect: true, mistakes: 0 });
    expect(marked!.score).toEqual(plain!.score);
  });
});

describe("planning segments", () => {
  const words = "many quiet lines about nothing much were spoken slowly there".split(" ");
  const cues: Cue[] = Array.from({ length: 60 }, (_, i) => ({
    start: i * 3,
    end: i * 3 + 2.5,
    text: Array.from({ length: 6 }, (_, k) => words[(i * 3 + k) % words.length]).join(" "),
  }));
  const planned = async (seed: number, lines = cues) =>
    (await createPlanter([{ id: "t", cues: lines }], generic, { seed })).segments();

  it("plants the same segments for the same seed", async () => {
    expect(await planned(3)).toEqual(await planned(3));
    expect(await planned(4)).not.toEqual(await planned(3));
  });

  it("gives nearly every segment several lines and typos, that can each be marked", async () => {
    let beside = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const segments = await planned(seed);
      expect(segments.length).toBeGreaterThanOrEqual(4);
      expect(segments.length).toBeLessThanOrEqual(10);
      for (const { lines, rating } of segments) {
        const typos = lines.flatMap((l) => l.typos);
        expect(lines.length).toBeGreaterThan(1);
        expect(typos.length).toBeGreaterThan(1);
        expect(rating).toBeGreaterThanOrEqual(1);
        expect(rating).toBeLessThanOrEqual(5);
        expect(canTellApart(...joinLines(lines))).toBe(true);
        for (const { typos } of lines)
          for (const [i, typo] of typos.entries()) {
            const before = typos[i - 1];
            if (before) expect(typo.start).toBeGreaterThanOrEqual(before.end);
            if (before && typo.start - before.end <= 2) beside++;
          }
      }
    }
    expect(beside).toBeGreaterThan(5);
  });

  it("keeps a rule's typos to the fruits it names, however the segment comes out", async () => {
    // Swaps and doubles rate the same, so only the field tells them apart. The rest are hard.
    const rules = generic.rules.map((rule) => {
      if (rule.id === "swap") return { ...rule, upToLevel: 2 as const };
      return rule.id === "double" ? rule : { ...rule, difficulty: 5 };
    });
    const pack = defineGamePack({ ...generic, rules });
    const fruits = { swap: new Set<number>(), double: new Set<number>() };
    for (let seed = 1; seed <= 30; seed++) {
      const planter = await createPlanter([{ id: "t", cues }], pack, { seed });
      for (const { lines, rating } of planter.segments()) {
        const typos = lines.flatMap((l) => l.typos);
        expect(typos.length).toBeGreaterThan(1);
        for (const { rule } of typos)
          if (rule === "swap" || rule === "double") fruits[rule].add(levelOf(rating));
      }
    }
    expect(Math.max(...fruits.swap)).toBe(2);
    expect(Math.max(...fruits.double)).toBeGreaterThan(2);
  });

  it("fills them as the pack's `segments` say", async () => {
    const withSegments = async (segments: Segments) => {
      const pack = defineGamePack({ ...generic, segments });
      return (await createPlanter([{ id: "t", cues }], pack, { seed: 3 })).segments();
    };
    const typosIn = (all: PlannedSegment[]) =>
      all.flatMap((s) => s.lines.map((l) => l.typos.length));
    const sum = (list: number[]) => list.reduce((total, n) => total + n, 0);
    // Writing the defaults out changes nothing.
    expect(await withSegments(SEGMENTS)).toEqual(await planned(3));
    expect(Math.max(...typosIn(await withSegments({ mostInLine: 1 })))).toBe(1);
    expect(sum(typosIn(await withSegments({ crowd: [6, 6] })))).toBeGreaterThan(
      sum(typosIn(await withSegments({ crowd: [1, 1] }))),
    );
    const flat = await withSegments({
      start: 4,
      mostTypos: 0.1,
      mostSpeed: 0,
      mostOverlap: 0,
      mostLength: 0,
      mostRarity: 0,
    });
    for (const { rating } of flat) expect(rating).toBeCloseTo(4, 0);
  });

  it.each([
    [{ sizes: [] }, /"segments.sizes" must be a list/],
    [{ ratings: [5, 1] }, /"segments.ratings" must be two numbers, easy first/],
    [{ typos: [2, 2] }, /"segments.typos" must end above/],
    [{ length: [2, 2] }, /"segments.length" must end above/],
    [{ nameShare: 2 }, /"segments.nameShare" must be a share/],
    [{ relief: 2 }, /"segments.relief" must be a share/],
    [{ relief: 1 }, /"segments.relief" must be below 1/],
    [{ beside: -1 }, /"segments.beside" must be a number/],
    [{ aim: 0 }, /"segments.aim" must be a number above 0/],
  ] as [Segments, RegExp][])("rejects segments that cannot work: %j", (segments, problem) => {
    expect(() => defineGamePack({ ...generic, segments })).toThrow(problem);
  });

  it("plays every line of a track cut to size, in as many scenes as it has", async () => {
    // Three scenes of 14, 9 and 21 lines: neither the lengths nor the total a game would choose.
    const own = cues.slice(0, 44);
    const scenes = [0, 14, 23].map((i) => ({ start: own[i]!.start }));
    const game = async (seed: number, more: object, others: TrackCues[] = []) => {
      const track = { id: "t", cues: own, scenes, ...more };
      const planter = await createPlanter([track, ...others], generic, { seed });
      return planter
        .segments({ scenes: [24, 16] })
        .flatMap(({ passed = [], lines }) => [...passed, ...lines]);
    };
    for (const seed of [1, 2, 3]) {
      const all = await game(seed, { playWhole: true });
      expect(all.map((l) => l.index)).toEqual(own.map((_, i) => i));
      expect(all.map((l) => l.scene)).toEqual(own.map((_, i) => (i < 14 ? 0 : i < 23 ? 1 : 2)));
      expect((await game(seed, {})).length).toBeLessThan(own.length);
    }
    // With other tracks to choose from, it is one of them.
    const other = { id: "u", cues };
    expect((await game(1, { playWhole: true }, [other])).length).toBeLessThan(own.length);
  });

  it("asks less of the player where the speech is hard to hear", async () => {
    const total = { segments: 0, letters: 0, typos: 0, typoRating: 0, rating: 0 };
    const over = async (hardToHear?: number) => {
      const sum = { ...total };
      for (let seed = 1; seed <= 8; seed++) {
        const track = { id: "t", cues, ...(hardToHear !== undefined && { hardToHear }) };
        for (const { lines, rating } of (
          await createPlanter([track], generic, { seed })
        ).segments()) {
          const typos = lines.flatMap((l) => l.typos);
          sum.segments++;
          sum.letters += lines.reduce((n, l) => n + l.original.length, 0);
          sum.typos += typos.length;
          sum.typoRating += typos.reduce((n, t) => n + t.difficulty, 0);
          sum.rating += rating;
        }
      }
      return {
        letters: sum.letters / sum.segments,
        typos: sum.typos / sum.segments,
        perLetter: sum.typos / sum.letters,
        typoRating: sum.typoRating / sum.typos,
        rating: sum.rating / sum.segments,
      };
    };
    const [clear, hard] = [await over(0), await over(1)];
    expect(await over()).toEqual(clear);
    expect(hard.letters).toBeLessThan(clear.letters);
    expect(hard.typos).toBeLessThan(clear.typos);
    expect(hard.perLetter).toBeLessThan(clear.perLetter);
    expect(hard.typoRating).toBeLessThanOrEqual(clear.typoRating);
    // So its fruit stays about what it would be, but for being harder to hear.
    expect(hard.rating - clear.rating).toBeLessThan(SEGMENTS.mostHearing);
  });

  it("says where each line's names are, and plants nothing in them", async () => {
    const names = ["lines", "spoken"];
    const planter = await createPlanter([{ id: "t", cues, names }], generic, { seed: 5 });
    const lines = planter.segments().flatMap((s) => s.lines);
    expect(lines.some((l) => l.names)).toBe(true);
    for (const { original, names: at = [], typos } of lines) {
      const found = at.map(({ from, to }) => original.slice(from, to));
      expect(found).toEqual(original.split(" ").filter((word) => names.includes(word)));
      for (const { from, to } of at)
        for (const t of typos) expect(t.end <= from || t.start >= to).toBe(true);
    }
  });

  it("never plants two typos in one word, or in words written together", async () => {
    // Lines of one word each could hold several typos, but take one.
    const long = "incomprehensibilities counterrevolutionaries";
    const lines = cues.map((c) => ({ ...c, text: long }));
    const crowded = defineGamePack({ ...generic, segments: { crowd: [9, 9], beside: 1 } });
    let most = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const planter = await createPlanter([{ id: "t", cues: lines }], crowded, { seed });
      for (const { typos } of planter.segments().flatMap((s) => s.lines)) {
        const space = long.indexOf(" ");
        const first = typos.filter((t) => t.end <= space).length;
        expect(first).toBeLessThanOrEqual(1);
        expect(typos.filter((t) => t.start > space).length).toBeLessThanOrEqual(1);
        most = Math.max(most, typos.length);
      }
    }
    expect(most).toBe(2);
  });

  it("aims higher in lines that are hard to read, however easy the segment should be", async () => {
    // Every line is said twice as fast as anyone reads, and holds a good deal.
    const fast = cues.map((c, i) => ({ start: i, end: i + 0.9, text: `${c.text} ${c.text}` }));
    const mean = async (lowest: number) => {
      const pack = defineGamePack({ ...generic, segments: { lowest, ratings: [1, 1] } });
      let [sum, count] = [0, 0];
      for (let seed = 1; seed <= 8; seed++) {
        const planter = await createPlanter([{ id: "t", cues: fast }], pack, { seed });
        for (const typo of planter.segments().flatMap((s) => s.lines.flatMap((l) => l.typos))) {
          sum += typo.difficulty;
          count++;
        }
      }
      return sum / count;
    };
    expect(await mean(2)).toBeGreaterThan(await mean(0));
  });

  it("spreads a game from easy segments to hard ones", async () => {
    // Lines from a couple of short words to a long sentence.
    const rare = "extraordinary bewildering circumstances notwithstanding melancholy".split(" ");
    const mixed = cues.map((c, i) => {
      const from = Math.floor(i / 5) % 3 ? words : rare;
      const size = 3 + ((i * 7) % 6);
      return {
        ...c,
        text: Array.from({ length: size }, (_, k) => from[(i + k) % from.length]).join(" "),
      };
    });
    for (let seed = 1; seed <= 6; seed++) {
      const segments = await planned(seed, mixed);
      // This pack has no typo past the second fruit, which holds the hardest here to the third.
      const ratings = segments.map((s) => s.rating);
      expect(Math.min(...ratings)).toBeLessThan(2);
      expect(Math.max(...ratings)).toBeGreaterThan(2.5);
      expect(Math.max(...segments.map((s) => s.lines.length))).toBeLessThanOrEqual(5);
    }
  });

  it("plays on through the story, and never splits a segment between scenes", async () => {
    // Every twelfth line follows a long silence.
    const apart = cues.map((c, i) => {
      const later = Math.floor(i / 12) * 60;
      return { ...c, start: c.start + later, end: c.end + later };
    });
    for (let seed = 1; seed <= 12; seed++) {
      const segments = await planned(seed, apart);
      const at = segments.flatMap((s) => s.lines.map((l) => l.index));
      expect(at).toEqual([...at].sort((a, b) => a - b));
      for (const { lines } of segments) {
        expect(new Set(lines.map((l) => l.scene)).size).toBe(1);
        for (const [i, line] of lines.entries())
          if (i) expect(line.start - lines[i - 1]!.end).toBeLessThan(5);
      }
      expect(segments.at(-1)!.lines[0]!.scene).toBeGreaterThan(0);
    }
  });

  it("makes do with a story that is too short, or has nothing in it", async () => {
    const few = await planned(1, cues.slice(0, 4));
    expect(few.flatMap((s) => s.lines)).toHaveLength(4);
    expect(await planned(1, [])).toEqual([]);
  });

  it("passes over a short line by itself, and keeps one that is close to others", async () => {
    // A single short line in each scene, first far from the lines around it and then close.
    const withShort = (away: number) =>
      cues.map((c, i) => {
        const past = Math.floor((i + 5) / 10) * 2 * away + (i % 10 === 5 ? -away : 0);
        const start = i * 2.5 + past;
        return { start, end: start + 2.5, text: i % 10 === 5 ? "Oh, right." : c.text };
      });
    let passed = 0;
    for (let seed = 1; seed <= 10; seed++) {
      for (const segment of await planned(seed, withShort(3))) {
        for (const line of segment.passed!) {
          expect(line.typos).toEqual([]);
          // A longer one only where a scene starts or ends beside it, so it is by itself too.
          if (line.original !== "Oh, right.") expect([4, 6]).toContain(line.index % 10);
          expect(line.start).toBeLessThan(segment.lines[0]!.start);
          passed++;
        }
      }
      for (const segment of await planned(seed, withShort(0))) expect(segment.passed).toEqual([]);
    }
    expect(passed).toBeGreaterThan(5);
  });
});

describe("cutting a scene into segments", () => {
  /** Lines of one second, each some seconds after the one before. */
  const scene = (...lines: [size: number, silence: number][]) => {
    let at = 0;
    return lines.map(([size, silence]) => {
      const start = at + silence;
      at = start + 1;
      return { start, end: at, size };
    });
  };
  const cut = (...lines: [number, number][]) =>
    cutScene(scene(...lines)).map((c) => [c.from, c.to]);

  it("keeps lines that are close together in one, and breaks at a silence", () => {
    expect(cut([0.3, 0], [0.3, 0], [0.3, 0], [0.3, 3], [0.3, 0], [0.3, 0])).toEqual([
      [0, 2],
      [3, 5],
    ]);
  });

  it("goes by how much there is to read, not by how many lines", () => {
    expect(cut([0.5, 0], [0.5, 0], [0.5, 0], [0.5, 0])).toEqual([
      [0, 1],
      [2, 3],
    ]);
    expect(cut([0.2, 0], [0.2, 0], [0.2, 0], [0.2, 0], [0.2, 0])).toEqual([[0, 4]]);
  });

  it("gives each segment the size asked of it, in turn", () => {
    const lines = scene(...Array.from({ length: 8 }, (): [number, number] => [0.25, 0]));
    const sizes = cutScene(lines, [0.5, 1.25]).map((c) => c.to - c.from + 1);
    expect(sizes.reduce((a, b) => a + b, 0)).toBe(8);
    expect(sizes[0]).toBeLessThan(sizes[1]!);
    expect(Math.max(...sizes)).toBeLessThanOrEqual(5);
  });

  it("passes over a short line only when it is by itself", () => {
    const three: [number, number][] = [
      [0.3, 0],
      [0.3, 0],
      [0.3, 0],
    ];
    const later: [number, number][] = [[0.3, 3], ...three.slice(1)];
    expect(cut(...three, [0.05, 3], ...later)).toEqual([
      [0, 2],
      [4, 6],
    ]);
    expect(cut(...three, [0.05, 0], ...later)).toEqual([
      [0, 3],
      [4, 6],
    ]);
  });

  it("always finds one, unless there is nothing", () => {
    expect(cut([0.02, 0])).toEqual([[0, 0]]);
    expect(cut()).toEqual([]);
  });
});
