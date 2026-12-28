/**
 * How hard a clip is to read, before any typo is planted: a rating from 1 to 5 worked out
 * from its subtitles, so it works for a player's own files. See DESIGN.md, Difficulty.
 *
 * Three things make a clip harder: faster reading, more variety (a show that repeats its
 * words reads easily) and rarer words. The language supplies the words and how rare each is;
 * the game pack may set what counts as easy and hard (`GamePack.material`).
 */
import type { DifficultyAmount, Edit } from "./api/game-pack";
import type { Range } from "./edits";
import { fitScript } from "./engine";
import type { PackSetup } from "./load";
import { createReader } from "./reading";
import { type Cue, voicesIn } from "./subtitles";
import { chars, clamp, isLetter, lettersIn } from "./text";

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

/** The game pack's `density`, with its defaults. */
export const DENSITY = {
  lettersPerTypo: 100,
  lettersPerExtraTypo: 12,
  fewestLetters: 6,
  fewestToTopUp: 10,
} as const;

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
  const words = cues.flatMap((cue) => wordsIn(cue.text, setup).map((word) => word.text));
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

/** A text's words, without the punctuation around them, in lower case, and where each is. */
function wordsIn(text: string, setup: PackSetup): (Range & { text: string })[] {
  const c = chars(text);
  return setup.words(text).flatMap(({ from, to }) => {
    while (from < to && !isLetter(c[from]!)) from++;
    while (to > from && !isLetter(c[to - 1]!)) to--;
    return to > from ? [{ from, to, text: c.slice(from, to).join("").toLowerCase() }] : [];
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
 * What makes a segment hard, and the most each part adds. Its typos are most of it, since nothing
 * hurries the player. Then comes what is said: how much, how fast, how much of it at once, and in
 * how rare words.
 */
export const SEGMENT = {
  /** What it starts from. It is below 1 since nearly every segment has something hard in it. */
  start: 0.5,
  most: { typos: 3.5, speed: 1.2, overlap: 1, length: 0.5, rarity: 0.5 },
  /** The mean rating of its typos, from easy to hard. */
  typos: [1.3, 3.3],
  /** How much text it holds, as the typos it would bring at the pack's usual `density`. */
  length: [0.8, 2],
  /**
   * How much harder the harder of two typos is when they are side by side, since each hides the
   * other, and the most characters between them.
   */
  beside: 0.5,
  near: 1,
  /** How much the text of a name counts for: it is read past, as nothing in it is ever wrong. */
  names: 0.2,
} as const;
/** Letters read in a second at the easy speed and the hard, for a pack that gives neither. */
const LETTERS_A_SECOND = { easy: 10, hard: 20 };
/**
 * A subtitle with a silence after it stays up a little after its last word, so that it can be
 * read. This is how long, in seconds: the mean over 9,000 lines, by the sound of their voices.
 */
const LINGER = 0.2;
/** Lines this many seconds into each other are said at the same time, and not just cut close. */
const AT_ONCE = 0.1;

/** A line of a segment, with when it is said. */
export interface SaidLine {
  original: string;
  start: number;
  end: number;
  /** Where it has names the player need not check. A name that may hold a typo is not one. */
  names?: readonly Range[];
}

/** What rating a typo in a segment takes: its own rating, and where it is in its line. */
export type PlacedTypo = Pick<Edit, "start" | "end" | "difficulty">;

/**
 * Rate lines played together, from 1 to 5 in tenths, by how subtle their typos are, then by what
 * is said in them (see `rateReading`). Players see it as the segment's fruit.
 */
export function rateSegment(
  setup: PackSetup,
  lines: readonly (SaidLine & { typos: readonly PlacedTypo[] })[],
): number {
  const typos = lines.flatMap((line) => rateTogether(line.typos));
  const total = rateReading(setup, lines) + SEGMENT.most.typos * share(mean(typos), SEGMENT.typos);
  return tenths(clamp(total, 1, 5));
}

/** The ratings of one line's typos, in order. In each group side by side, the hardest gains. */
export function rateTogether(typos: readonly PlacedTypo[]): number[] {
  const sorted = [...typos].sort((a, b) => a.start - b.start);
  const ratings = sorted.map((t) => t.difficulty);
  for (let from = 0, to = 1; to <= sorted.length; to++) {
    if (to < sorted.length && sorted[to]!.start - sorted[to - 1]!.end <= SEGMENT.near) continue;
    if (to - from > 1) {
      const hardest = Math.max(...ratings.slice(from, to));
      ratings[ratings.indexOf(hardest, from)] = Math.min(5, hardest + SEGMENT.beside);
    }
    from = to;
  }
  return ratings;
}

/** The part of a segment's rating that its lines give it, before any typos. */
export function rateReading(setup: PackSetup, lines: readonly SaidLine[]): number {
  const { start, most } = SEGMENT;
  const { easy, hard } = setup.pack.reading ?? LETTERS_A_SECOND;
  const count = toCheck(lines, (text) => countOf(setup, [text]));
  const seconds = spokenSeconds(lines);
  // Plain speech is about halfway up the pack's scale, so only what is faster counts, up to as far
  // past the scale's end. Two people at once get there.
  const half = (hard - easy) / 2;
  const speed = share(seconds > 0 ? count / seconds : 0, [easy + half, hard + half]);
  const perTypo = setup.pack.density?.lettersPerTypo ?? DENSITY.lettersPerTypo;
  const rarity = rarityOf(setup, lines);
  const range = { ...MATERIAL, ...setup.pack.material }.rarity;
  return (
    start +
    most.speed * speed +
    most.overlap * overlapOf(setup, lines) +
    most.length * share(toCheck(lines, lettersIn) / perTypo, SEGMENT.length) +
    // Where nobody knows which words are rare, how fast they come stands in for them.
    most.rarity * (rarity === null ? speed : share(rarity, range))
  );
}

/**
 * The seconds in which anyone speaks. The silences between lines do not count, nor the moment a
 * line stays up after it is said, and lines said at the same time share theirs.
 */
export function spokenSeconds(lines: readonly Pick<SaidLine, "start" | "end">[]): number {
  const stretches: { start: number; end: number }[] = [];
  for (const { start, end } of lines) {
    const last = stretches.at(-1);
    if (last && start < last.end) last.end = Math.max(last.end, end);
    else stretches.push({ start, end });
  }
  return stretches.reduce((sum, { start, end }, i) => {
    const silence = (stretches[i + 1]?.start ?? Infinity) - end;
    const seconds = end - start;
    // However short a line is, half of it is speech.
    return sum + Math.max(seconds - Math.min(LINGER, silence), seconds / 2);
  }, 0);
}

/**
 * The share of what is said that is said while someone else speaks, from 0 to 1. A tool that chooses
 * clips can leave out those that are nearly all talk at once.
 */
export function overlapOf(setup: PackSetup, lines: readonly SaidLine[]): number {
  const shared = lines.filter(({ original, start, end }, i) => {
    const [before, after] = [lines[i - 1], lines[i + 1]];
    return (
      voicesIn(original) > 1 ||
      (before && before.end - start > AT_ONCE) ||
      (after && end - after.start > AT_ONCE)
    );
  });
  const count = (some: readonly SaidLine[]) => toCheck(some, (text) => countOf(setup, [text]));
  return shared.length ? count(shared) / (count(lines) || 1) : 0;
}

/** How much some lines hold by a count of their text, where names count for little. */
const toCheck = (lines: readonly SaidLine[], count: (text: string) => number): number =>
  lines.reduce((sum, { original, names = [] }) => {
    const inNames = names.map(({ from, to }) => count(chars(original).slice(from, to).join("")));
    return sum + count(original) - (1 - SEGMENT.names) * inNames.reduce((a, n) => a + n, 0);
  }, 0);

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
function rarityOf(setup: PackSetup, lines: readonly SaidLine[]): number | null {
  if (!setup.lexicon.frequencies().size) return null;
  const { rareFrom } = { ...MATERIAL, ...setup.pack.material };
  const rarity = (text: string) => {
    const at = setup.measures.encode("rarity", text);
    return typeof at === "number" ? Math.min(1, at / rareFrom) : 0;
  };
  const words = lines.flatMap(({ original, names = [] }) =>
    wordsIn(original, setup).map(({ from, to, text }) => {
      const named = names.some((name) => name.from < to && from < name.to);
      return { text, weight: named ? SEGMENT.names : 1 };
    }),
  );
  const alone =
    setup.language.wordBreaks === "segmenter"
      ? words.flatMap(({ text, weight }) =>
          chars(text).flatMap((ch) => (isLetter(ch) ? [{ text: ch, weight }] : [])),
        )
      : [];
  const typical = (list: typeof words) => {
    const total = list.reduce((sum, { weight }) => sum + weight, 0);
    return total && list.reduce((sum, { text, weight }) => sum + weight * rarity(text), 0) / total;
  };
  return mean([typical(words), ...(alone.length ? [typical(alone)] : [])]);
}
