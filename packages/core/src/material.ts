/**
 * How hard a clip is to read, before any typo is planted: a rating from 1 to 5 worked out
 * from its subtitles, so it works for a player's own files. See DESIGN.md, Difficulty.
 *
 * Three things make a clip harder: faster reading, more variety (a show that repeats its
 * words reads easily) and rarer words. The language supplies the words and how rare each is;
 * the game pack may set what counts as easy and hard (`GamePack.material`).
 */
import type { DifficultyAmount } from "./api/game-pack";
import { fitScript } from "./engine";
import type { PackSetup } from "./load";
import { createReader } from "./reading";
import type { Cue } from "./subtitles";
import { chars, clamp, isLetter } from "./text";

/** What counts as easy and hard, unless the pack says otherwise. */
export const MATERIAL = {
  variety: [0.6, 0.76],
  rareWords: [0.05, 0.3],
  rareFrom: 0.1,
  rarity: [0, 0.35],
} as const;

/** The most each part adds. The reading load adds up to the pack's own `reading.most`. */
const MOST_VARIETY = 1.5;
const MOST_RARE = 0.75;
/** Variety is the share of different words in this many in a row. */
const WINDOW = 100;

/** A clip's rating, and the parts that add up to it. */
export interface MaterialRating {
  /** From 1 (gentle) to 5 (intense), in tenths. */
  rating: number;
  parts: DifficultyAmount[];
}

/** How much of a clip's reading level each typo's rating gains, unless the pack says otherwise. */
export const LEVEL_SHARE = 0.5;

/**
 * What a clip's words add to the rating of every typo in it: a share of what they add to the
 * clip's own rating.
 */
export function readingLevel(setup: PackSetup, lines: readonly Cue[]): number {
  const words = rateMaterial(setup, lines).parts.filter(
    (part) => part.why === "variety" || part.why === "rare words",
  );
  const share = setup.pack.reading?.levelShare ?? LEVEL_SHARE;
  return tenths(share * words.reduce((sum, part) => sum + part.amount, 0));
}

/** Rate a clip's lines as they are written. */
export function rateMaterial(setup: PackSetup, lines: readonly Cue[]): MaterialRating {
  const cues = fitScript(setup, lines);
  const reader = createReader(setup.pack.reading, setup.words);
  const words = cues.flatMap((cue) => wordsIn(cue.text, setup));
  const ranges = { ...MATERIAL, ...setup.pack.material };

  const load = mean(cues.map((_, k) => reader.loadAt(cues, k)));
  const variety = varietyOf(words);
  // Without word frequencies, every word would seem rare, so none counts.
  const isRare = (word: string) => {
    const rarity = setup.measures.encode("rarity", word);
    return typeof rarity === "number" && rarity >= ranges.rareFrom;
  };
  const known = setup.lexicon.frequencies().size > 0;
  const rareWords = known ? mean(words.map((word) => (isRare(word) ? 1 : 0))) : 0;

  const parts: DifficultyAmount[] = [
    { why: "base", amount: 1 },
    { why: "reading load", amount: tenths(load) },
    {
      why: "variety",
      // Too few words to tell: neither easy nor hard.
      amount: tenths(MOST_VARIETY * (variety === null ? 0.5 : share(variety, ranges.variety))),
    },
    { why: "rare words", amount: tenths(MOST_RARE * share(rareWords, ranges.rareWords)) },
  ];
  const total = parts.reduce((sum, part) => sum + part.amount, 0);
  return { rating: tenths(clamp(total, 1, 5)), parts };
}

const tenths = (x: number) => Math.round(x * 10) / 10;
const mean = (list: readonly number[]) =>
  list.length ? list.reduce((sum, x) => sum + x, 0) / list.length : 0;

/** Where a value sits in a range, from 0 at its easy end to 1 at its hard end. */
const share = (x: number, [easy, hard]: readonly [number, number]) =>
  clamp((x - easy) / (hard - easy), 0, 1);

/** A text's words, without the punctuation around them, in lower case. */
function wordsIn(text: string, setup: PackSetup): string[] {
  const c = chars(text);
  return setup.words(text).flatMap(({ from, to }) => {
    while (from < to && !isLetter(c[from]!)) from++;
    while (to > from && !isLetter(c[to - 1]!)) to--;
    return to > from ? [c.slice(from, to).join("").toLowerCase()] : [];
  });
}

/**
 * The share of different words among every `WINDOW` in a row, averaged over the text. A
 * moving window makes texts of any length comparable; null when there are too few words.
 */
function varietyOf(words: readonly string[]): number | null {
  if (words.length < WINDOW) return null;
  const seen = new Map<string, number>();
  let sum = 0;
  words.forEach((word, i) => {
    seen.set(word, (seen.get(word) ?? 0) + 1);
    const gone = words[i - WINDOW];
    if (gone !== undefined) {
      const left = seen.get(gone)! - 1;
      if (left) seen.set(gone, left);
      else seen.delete(gone);
    }
    if (i >= WINDOW - 1) sum += seen.size / WINDOW;
  });
  return sum / (words.length - WINDOW + 1);
}

/**
 * What makes a segment hard, each as [easy, hard], and the most each part adds. Its typos are
 * most of it, since nothing hurries the player: fast speech and rare words add only a little. How
 * long it is does not count: an easy segment can have as many lines as a hard one.
 */
const SEGMENT = {
  /** The mean rating of its typos. */
  typos: [1.3, 3.3],
  /** What it starts from. It is below 1 since nearly every segment has something hard in it. */
  start: 0.7,
  most: { density: 0.5, rarity: 0.5, typos: 3.5 },
} as const;
/** Letters read in a second at the easy speed and the hard, for a pack that gives neither. */
const LETTERS_A_SECOND = { easy: 10, hard: 20 };

/** A line of a segment, with when it is said. */
export interface SaidLine {
  original: string;
  start: number;
  end: number;
}

/**
 * Rate lines played together, from 1 to 5 in tenths, by how subtle their typos are, and a little by
 * how fast they are said and how rare their words are. Players see it as the segment's fruit.
 */
export function rateSegment(
  setup: PackSetup,
  lines: readonly (SaidLine & { typos: readonly { difficulty: number }[] })[],
): number {
  const typos = lines.flatMap((line) => line.typos.map((t) => t.difficulty));
  const total = rateReading(setup, lines) + SEGMENT.most.typos * share(mean(typos), SEGMENT.typos);
  return tenths(clamp(total, 1, 5));
}

/** The part of a segment's rating that its lines give it, before any typos. */
export function rateReading(setup: PackSetup, lines: readonly SaidLine[]): number {
  const { start, most } = SEGMENT;
  const { easy, hard } = setup.pack.reading ?? LETTERS_A_SECOND;
  const density = share(densityOf(setup, lines), [easy, hard]);
  const rarity = rarityOf(
    setup,
    lines.map((line) => line.original),
  );
  const range = { ...MATERIAL, ...setup.pack.material }.rarity;
  // Where nobody knows which words are rare, how fast they come stands in for them.
  const words = rarity === null ? density : share(rarity, range);
  return start + most.density * density + most.rarity * words;
}

/** How much is said in a second, from the first line's start to the last one's end. */
function densityOf(setup: PackSetup, lines: readonly SaidLine[]): number {
  const seconds = (lines.at(-1)?.end ?? 0) - (lines[0]?.start ?? 0);
  const count = countOf(
    setup,
    lines.map((line) => line.original),
  );
  return seconds > 0 ? count / seconds : 0;
}

/** The mean rating its typos need, for lines with this much from their reading to reach `rating`. */
export function typosToReach(rating: number, reading: number): number {
  const [easy, hard] = SEGMENT.typos;
  return easy + clamp((rating - reading) / SEGMENT.most.typos, 0, 1) * (hard - easy);
}

/** The seconds it takes to read some lines at the pack's easy speed. */
export const easySeconds = (setup: PackSetup, texts: readonly string[]): number =>
  countOf(setup, texts) / (setup.pack.reading?.easy ?? LETTERS_A_SECOND.easy);

/** What a reader takes in from some lines, in the pack's units (see `Reading.unit`). */
const countOf = (setup: PackSetup, texts: readonly string[]): number =>
  createReader(setup.pack.reading, setup.words).count(texts.join("\n"));

/**
 * How rare the words of some lines are, from 0 to 1, where 1 is a word that counts as rare. In
 * a language written without spaces each character counts too, since a common word may be
 * written with rare ones. Null without word frequencies, since then nothing is known.
 */
function rarityOf(setup: PackSetup, texts: readonly string[]): number | null {
  if (!setup.lexicon.frequencies().size) return null;
  const { rareFrom } = { ...MATERIAL, ...setup.pack.material };
  const words = texts.flatMap((text) => wordsIn(text, setup));
  const alone =
    setup.language.wordBreaks === "segmenter"
      ? words.flatMap((word) => chars(word).filter((ch) => isLetter(ch)))
      : [];
  const rarity = (text: string) => {
    const at = setup.measures.encode("rarity", text);
    return typeof at === "number" ? Math.min(1, at / rareFrom) : 0;
  };
  return mean([mean(words.map(rarity)), ...(alone.length ? [mean(alone.map(rarity))] : [])]);
}
