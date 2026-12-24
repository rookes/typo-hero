// Rating a clip by its subtitles alone.
import { describe, expect, it } from "vitest";
import {
  API_VERSION,
  createLexicon,
  defineGamePack,
  defineLanguage,
  loadPack,
  rateMaterial,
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
