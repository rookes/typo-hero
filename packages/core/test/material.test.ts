// Rating a clip by its subtitles alone.
import { describe, expect, it } from "vitest";
import {
  API_VERSION,
  createLexicon,
  defineGamePack,
  defineLanguage,
  loadPack,
  overlapOf,
  rateMaterial,
  rateReading,
  rateSegment,
  rateTogether,
  SEGMENTS,
  spokenSeconds,
  type Segments,
  type Cue,
} from "../src/index";
import { generic } from "./fixtures/generic";

const common = Array.from({ length: 95 }, (_, i) => `common${"abcdefghij"[i % 10]}${i}`);
const rare = Array.from({ length: 5 }, (_, i) => `rare${i}`);
const lexicon = createLexicon({
  words: [...common, ...rare].map((w) => [w, []] as const),
  // The commoner a word, the higher its count: the rare ones come after 95 others.
  freq: new Map([...common, ...rare].map((w, i) => [w, 1000 - i])),
});

const pack = defineGamePack({
  ...generic,
  language: defineLanguage({
    apiVersion: API_VERSION,
    id: "counted",
    name: "Counted",
    code: "en",
    loadLexicon: () => Promise.resolve(lexicon),
  }),
  reading: { unit: "words", easy: 2, hard: 6 },
});

/** Lines of four words each, on screen for `seconds`, taking words from a list in turn. */
const linesOf = (words: readonly string[], seconds: number, count = 60): Cue[] =>
  Array.from({ length: count }, (_, i) => ({
    start: i * 5,
    end: i * 5 + seconds,
    text: [0, 1, 2, 3].map((k) => words[(i * 4 + k) % words.length]).join(" "),
  }));

const rate = async (cues: Cue[], of = pack) => rateMaterial(await loadPack(of), cues);
const part = (r: Awaited<ReturnType<typeof rate>>, why: string) =>
  r.parts.find((p) => p.why === why)!.amount;

describe("rating a clip", () => {
  it("rises with the reading speed", async () => {
    const slow = await rate(linesOf(common.slice(0, 10), 2));
    const fast = await rate(linesOf(common.slice(0, 10), 1));
    expect(part(slow, "reading load")).toBe(0);
    expect(part(fast, "reading load")).toBeGreaterThan(1);
    expect(fast.rating).toBeGreaterThan(slow.rating);
  });

  it("rises with the variety of its words, whatever its length", async () => {
    const repeats = await rate(linesOf(common.slice(0, 10), 2));
    const varied = await rate(linesOf(common.slice(0, 90), 2));
    expect(part(repeats, "variety")).toBe(0);
    expect(part(varied, "variety")).toBe(1.5);
    const longer = await rate(linesOf(common.slice(0, 90), 2, 400));
    expect(longer.rating).toBe(varied.rating);
    // Too few words to tell: half.
    expect(part(await rate(linesOf(common, 2, 5)), "variety")).toBe(0.8);
  });

  it("rises with rare words, when the language knows how common words are", async () => {
    const plain = await rate(linesOf(common.slice(0, 5), 2));
    const odd = await rate(linesOf(rare, 2));
    expect(part(plain, "rare words")).toBe(0);
    expect(part(odd, "rare words")).toBe(0.8);
    const unknown = await rate(linesOf(rare, 2), generic);
    expect(part(unknown, "rare words")).toBe(0);
  });

  it("stays from 1 to 5, and can be tuned by the pack", async () => {
    expect((await rate([])).rating).toBeGreaterThanOrEqual(1);
    const hardest = await rate(linesOf([...common, ...rare], 0.3));
    expect(hardest.rating).toBeLessThanOrEqual(5);
    const strict = defineGamePack({ ...pack, material: { variety: [0.05, 0.1] } });
    expect(part(await rate(linesOf(common.slice(0, 10), 2), strict), "variety")).toBe(1.5);
    // With a higher bar for what counts as rare, no word here is.
    const lenient = defineGamePack({ ...pack, material: { rareFrom: 1 } });
    expect(part(await rate(linesOf(rare, 2), lenient), "rare words")).toBe(0);
  });
});

describe("rating a segment", () => {
  const line = (original: string, start: number, end: number) => ({ original, start, end });
  const words = (n: number, from = 0) => common.slice(from, from + n).join(" ");
  const read = async (...lines: ReturnType<typeof line>[]) =>
    rateReading(await loadPack(pack), lines);

  it("counts only the time in which someone speaks", () => {
    const seconds = (...times: [number, number][]) =>
      spokenSeconds(times.map(([start, end]) => ({ start, end })));
    // The last line lingers, and so does one with a silence after it, but not one cut short.
    expect(seconds([0, 2])).toBeCloseTo(1.8);
    expect(seconds([0, 2], [10, 12])).toBeCloseTo(3.6);
    expect(seconds([0, 2], [2, 4])).toBeCloseTo(3.8);
    expect(seconds([0, 2], [2.05, 4])).toBeCloseTo(3.7);
    // Lines said at once share their time, and a very short line is not all silence.
    expect(seconds([0, 2], [0, 2])).toBeCloseTo(1.8);
    expect(seconds([0, 4], [1, 2])).toBeCloseTo(3.8);
    expect(seconds([0, 0.2])).toBeCloseTo(0.1);
    expect(seconds()).toBe(0);
  });

  it("is no easier for a silence between its lines", async () => {
    const [a, b] = [words(12), words(12, 12)];
    const near = await read(line(a, 0, 2.2), line(b, 2.4, 4.6));
    expect(await read(line(a, 0, 2.2), line(b, 6, 8.2))).toBeCloseTo(near);
    expect(await read(line(a, 0, 4), line(b, 6, 10))).toBeLessThan(near);
  });

  it("rises with fast speech, but hardly when that is just a few words", async () => {
    // Said twice as fast. The short one can be held in mind, and the long one cannot.
    const gains = async (n: number) => {
      const lines = Array.from({ length: n }, (_, i) => words(8, i * 8));
      const said = (seconds: number) =>
        read(...lines.map((text, i) => line(text, i * seconds, (i + 1) * seconds)));
      return (await said(1)) - (await said(3));
    };
    const [few, many] = [await gains(1), await gains(5)];
    expect(few).toBeLessThan(0.5);
    expect(many).toBeGreaterThan(1);
  });

  it("rises with how much there is to check", async () => {
    const few = await read(line(words(8), 0, 5));
    expect(await read(line(words(12), 0, 8), line(words(12, 12), 8, 16))).toBeGreaterThan(
      few + 0.4,
    );
  });

  it("rises with how much of it is said at once", async () => {
    const [a, b, c] = [words(4), words(4, 4), words(4, 8)];
    const alone = await read(line(a, 0, 2), line(b, 2, 4), line(c, 4, 6));
    const once = await read(line(a, 0, 2), line(`-${b}\n-${c}`, 2, 4));
    const always = await read(line(`-${a}\n-${b}`, 0, 2), line(`-${b}\n-${c}`, 2, 4));
    expect(once).toBeGreaterThan(alone + 0.4);
    expect(always).toBeGreaterThan(once + 0.2);
    // Whether that is one subtitle or two that overlap, but not two that only touch.
    expect(await read(line(a, 0, 4), line(b, 1, 4))).toBeGreaterThan(alone + 0.7);
    expect(await read(line(a, 0, 2.05), line(b, 2, 4), line(c, 4, 6))).toBeCloseTo(alone, 1);
  });

  it("tells how much of it is said at once", async () => {
    const setup = await loadPack(pack);
    const [a, b] = [line(words(4), 0, 2), line(`-${words(2)}\n-${words(2, 2)}`, 2, 4)];
    expect(overlapOf(setup, [a])).toBe(0);
    expect(overlapOf(setup, [a, b])).toBeCloseTo(0.5);
    expect(overlapOf(setup, [b])).toBe(1);
    expect(overlapOf(setup, [])).toBe(0);
  });

  it("rises with how hard the speech is to make out", async () => {
    const setup = await loadPack(pack);
    const lines = [line(words(12), 0, 4)];
    const clear = rateReading(setup, lines);
    expect(rateReading(setup, lines, 0)).toBe(clear);
    expect(rateReading(setup, lines, 0.5)).toBeCloseTo(clear + SEGMENTS.mostHearing / 2);
    expect(rateReading(setup, lines, 1)).toBeCloseTo(clear + SEGMENTS.mostHearing);
    expect(rateReading(setup, lines, 9)).toBe(rateReading(setup, lines, 1));
    // The same typos make a harder segment there.
    const typos = [{ start: 0, end: 1, difficulty: 2 }];
    const rated = (hardToHear: number) => rateSegment(setup, [{ ...lines[0]!, typos }], hardToHear);
    expect(rated(1)).toBeGreaterThan(rated(0) + 0.5);
  });

  it("counts names for little, as nothing in them is checked", async () => {
    const setup = await loadPack(pack);
    const ends = words(12).length;
    const [text, name] = [words(12), `${rare.join(" ")} ${words(5, 12)}`];
    const whole = { ...line(`${text} ${name}`, 0, 4.2) };
    const names = [{ from: ends + 1, to: whole.original.length }];
    const [plain, named, checked] = [
      rateReading(setup, [line(text, 0, 4.2)]),
      rateReading(setup, [{ ...whole, names }]),
      rateReading(setup, [whole]),
    ];
    // A name adds something, but far less than as much other text would.
    expect(named).toBeGreaterThan(plain);
    expect(named - plain).toBeLessThan((checked - plain) / 3);
    expect(rateReading(setup, [{ ...whole, names: [] }])).toBe(checked);
    // People calling names at once are not hard to follow either.
    const calls = line("-Anna\n-Bella", 4.2, 6);
    const both = [
      { from: 1, to: 5 },
      { from: 7, to: 12 },
    ];
    expect(overlapOf(setup, [whole, { ...calls, names: both }])).toBeLessThan(
      overlapOf(setup, [whole, calls]) / 2,
    );
    // Lines of only names count, and nothing divides by zero.
    expect(overlapOf(setup, [{ ...calls, names: both }])).toBe(1);
  });

  it("counts the harder of two typos side by side for more", async () => {
    const setup = await loadPack(pack);
    const rateWith = (...typos: [start: number, end: number, difficulty: number][]) =>
      rateSegment(setup, [
        {
          ...line(words(6), 0, 4),
          typos: typos.map(([start, end, difficulty]) => ({ start, end, difficulty })),
        },
      ]);
    const apart = rateWith([0, 1, 2], [9, 10, 3]);
    expect(rateWith([0, 1, 2], [2, 3, 3])).toBeGreaterThan(apart);
    expect(rateWith([2, 3, 3], [0, 1, 2])).toBe(rateWith([0, 1, 2], [2, 3, 3]));
    expect(rateWith([0, 1, 2], [3, 4, 3])).toBe(apart);
    // Only one of a group gains, however many there are.
    const three = rateWith([0, 1, 3], [1, 2, 3], [2, 3, 3]);
    expect(three).toBeGreaterThan(rateWith([0, 1, 3], [9, 10, 3], [15, 16, 3]));
    expect(three).toBeLessThan(rateWith([0, 1, 3], [1, 2, 3]));
  });

  it("is tuned by the pack's `segments`", async () => {
    // Fast, all at once, with a name, and with typos side by side: every part counts.
    const lines = [0, 1].map((i) => ({
      ...line(`-${words(6, i)}\n-${rare.join(" ")}`, i * 2, i * 2 + 2),
      names: [{ from: 1, to: 1 + words(2, i).length }],
      typos: [
        { start: 9, end: 10, difficulty: 2 },
        { start: 11, end: 12, difficulty: 2 },
      ],
    }));
    const rateWith = async (segments: Segments) => {
      const setup = await loadPack(defineGamePack({ ...pack, segments }));
      return rateReading(setup, lines) + rateTogether(setup, lines[0]!.typos).at(0)!;
    };
    const usual = await rateWith({});
    expect(await rateWith(SEGMENTS)).toBe(usual);
    const none: Segments[] = [
      { start: 0 },
      { mostBeside: 0 },
      { besideNear: 0 },
      { mostSpeed: 0 },
      { mostOverlap: 0 },
      { mostLength: 0 },
      { mostRarity: 0 },
      { length: [50, 60] },
    ];
    for (const segments of none)
      expect(await rateWith(segments), JSON.stringify(segments)).toBeLessThan(usual);
    // Speed is past its hard end here, so what names count for shows in the length.
    const long = { length: [0, 9] as const };
    expect(await rateWith({ ...long, nameShare: 1 })).toBeGreaterThan(await rateWith(long));
  });
});
