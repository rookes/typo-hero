/**
 * Marking a text: what a player can mark in it, and which marks answer a typo. See DESIGN.md,
 * Proof.
 *
 * A text is made of characters and the places between them, called gaps, and every one of them
 * is a **spot** with a number: character `i` is spot `2i + 1`, and the gap before it is `2i`.
 * Dropped text leaves nothing behind to mark but its gap, so gaps are marked just as characters
 * are. A space is never wrong by itself, so a run of spaces and both its sides are one gap.
 */
import type { Edit } from "./api/game-pack";
import type { Language } from "./api/language";
import type { Range } from "./edits";
import { wordsOf } from "./marks";
import { chars, isLetter, isSpace } from "./text";

/** A place in a text that can be marked: a character, or a gap between two. */
export type Spot = number;

/** The spot of character `i`. */
export const charSpot = (i: number): Spot => 2 * i + 1;
/** The spot of the gap before character `i`, before any joining of spaces (see `spotsOf`). */
export const gapSpot = (i: number): Spot => 2 * i;
export const isGap = (spot: Spot): boolean => spot % 2 === 0;

/** The characters a spot covers; a gap covers none, or the spaces it stands for. */
export type SpotFinder = ReturnType<typeof spotsOf>;

/** The spots of a text. */
export function spotsOf(text: string) {
  const c = chars(text);
  /** Every number a spot may be called by, and the one spot it is. */
  const canonical: Spot[] = Array.from({ length: 2 * c.length + 1 }, (_, spot) => spot);
  for (let i = 0; i < c.length; i++) {
    if (!isSpace(c[i])) continue;
    const first = canonical[gapSpot(i)]!;
    canonical[charSpot(i)] = first;
    canonical[gapSpot(i + 1)] = first;
  }
  const at = (spot: Spot): Spot => canonical[Math.min(canonical.length - 1, Math.max(0, spot))]!;
  return {
    chars: c,
    /** The spot a number stands for: all of a run of spaces is the gap before it. */
    at,
    /** Every spot, in order. */
    all: canonical.filter((spot, i) => spot === i),
    /** The characters of a spot: one, or for a gap, its spaces, and often none. */
    range(spot: Spot): Range {
      if (!isGap(spot)) return { from: (spot - 1) / 2, to: (spot + 1) / 2 };
      const from = spot / 2;
      let to = from;
      while (isSpace(c[to])) to++;
      return { from, to };
    },
  };
}

/** The spots inside some stretches of a text: their characters, and the gaps between those. */
export function spotsInside(finder: SpotFinder, ranges: readonly Range[]): Set<Spot> {
  return new Set(
    ranges.flatMap(({ from, to }) =>
      Array.from({ length: Math.max(0, 2 * (to - from) - 1) }, (_, i) =>
        finder.at(charSpot(from) + i),
      ),
    ),
  );
}

/**
 * Marks as the stretches of text they cover, for drawing: characters side by side are one, over
 * the spaces between them too. A gap is a stretch of its own, and parts those either side.
 */
export function markRuns(finder: SpotFinder, marks: Iterable<Spot>): Range[] {
  const marked = new Set(marks);
  const runs: Range[] = [];
  /** The stretch that the next character may join. */
  let open: Range | null = null;
  for (const spot of finder.all) {
    const range = finder.range(spot);
    if (isGap(spot)) {
      if (!marked.has(spot)) continue;
      runs.push(range);
      open = null;
    } else if (!marked.has(spot)) open = null;
    else if (open) open.to = range.to;
    else runs.push((open = range));
  }
  return runs;
}

/** Marks that answer a typo: all of `need`, and any of `free`, which count neither way. */
export interface Answer {
  /** The characters this answer says to replace; an empty range where text was dropped. */
  at: Range;
  need: readonly Spot[];
  free: readonly Spot[];
}

/** A typo in a text that holds several, and every way to mark it. */
export interface MarkedTypo {
  edit: Edit;
  /** Where it is in the shown text: its new characters, or an empty range for dropped text. */
  range: Range;
  /** Whether the text it changed was one word with what stands before it, and after it. */
  joined: { before: boolean; after: boolean };
  /** Marking any one of these is right. The first is where the typo was planted. */
  answers: readonly Answer[];
}

/**
 * A text with all of its typos, and every right way to mark each.
 *
 * Often one line has several smallest explanations: in "the the", either copy may be the extra
 * one, and "baloon" lacks an l on either side of the l it has. An added or dropped text can
 * slide along for as long as the characters it passes match it, and each place is an answer. Text
 * replaced by text that shares characters with it can also be put right around those: 早上 for 朝早
 * is two wrong characters, or a 朝 missing before 早 and a 上 too many after it.
 */
export function markTypos(
  original: string,
  edits: readonly Edit[],
): { text: string; typos: MarkedTypo[] } {
  const was = chars(original);
  const shown: string[] = [];
  /** Which characters shown are the original's own. */
  const own: boolean[] = [];
  const placed: { edit: Edit; at: number; added: string[]; removed: string[] }[] = [];
  let from = 0;
  const keep = (to: number) => {
    for (; from < to; from++) {
      shown.push(was[from]!);
      own.push(true);
    }
  };
  for (const edit of [...edits].sort((a, b) => a.start - b.start)) {
    keep(edit.start);
    const added = chars(edit.replacement);
    placed.push({ edit, at: shown.length, added, removed: was.slice(edit.start, edit.end) });
    for (const ch of added) {
      shown.push(ch);
      own.push(false);
    }
    from = edit.end;
  }
  keep(was.length);
  const spots = spotsOf(shown.join(""));

  /** How far a changed text can slide left (-1) or right (1) past characters that match it. */
  const slides = (block: readonly string[], left: number, right: number) => {
    const steps = [0];
    const size = block.length;
    for (let n = 1; own[left - n] && shown[left - n] === block[mod(-n, size)]; n++) steps.push(-n);
    for (let n = 1; own[right + n - 1] && shown[right + n - 1] === block[mod(n - 1, size)]; n++)
      steps.push(n);
    return steps;
  };

  const answersTo = ({ at, added, removed }: (typeof placed)[number]): Answer[] => {
    const end = at + added.length;
    const solid = (list: readonly string[]) => list.some((ch) => !isSpace(ch));
    const isBlank = (i: number) => isSpace(shown[i]);
    if (!solid(added)) {
      // Something is missing, or only the spacing is wrong: the gap itself is the answer.
      const steps = added.length || !removed.length ? [0] : slides(removed, at, at);
      return steps.map((n) => ({
        at: { from: at + n, to: end + n },
        need: [spots.at(gapSpot(at + n))],
        free: [],
      }));
    }
    const whole = solidText(shown.slice(at, end));
    // Only another copy of the added text counts, not a piece of each ("the the").
    const steps = (removed.length ? [0] : slides(added, at, end)).filter(
      (n) => solidText(shown.slice(at + n, end + n)) === whole,
    );
    const replaced = steps.map((n) => {
      const need: Spot[] = [];
      const free: Spot[] = [];
      for (let i = at + n; i < end + n; i++) {
        // A character that is the same before and after is not wrong, though nor is marking it.
        const same = removed.length === added.length && shown[i] === removed[i - at];
        (isBlank(i) || same ? free : need).push(spots.at(charSpot(i)));
      }
      // Text replaced by text of another length may leave something missing beside it.
      if (removed.length && removed.length !== added.length)
        for (let i = at; i <= end; i++) free.push(spots.at(gapSpot(i)));
      return { at: { from: at + n, to: end + n }, need, free };
    });
    // One that takes more marks explains no better, and is not what anyone would mean.
    const most = replaced[0]!.need.length;
    return [
      ...replaced,
      ...aroundKept(at, added, removed).filter(({ need }) => need.length <= most),
    ];
  };

  /** The answers that leave the characters a replacement shares with what it replaced alone. */
  const aroundKept = (at: number, added: readonly string[], removed: readonly string[]): Answer[] =>
    longestShared(removed, added).map((kept) => {
      const need: Spot[] = [];
      const free: Spot[] = [];
      let [was, now] = [0, 0];
      for (const [i, j] of [...kept, [removed.length, added.length] as const]) {
        const extra = added.slice(now, j);
        const missing = solidText(removed.slice(was, i));
        extra.forEach((ch, k) =>
          (isSpace(ch) ? free : need).push(spots.at(charSpot(at + now + k))),
        );
        // Text of another length may leave something missing beside it, as above.
        if (!solidText(extra)) {
          if (missing) need.push(spots.at(gapSpot(at + now)));
        } else if (extra.length !== i - was)
          for (let k = now; k <= j; k++) free.push(spots.at(gapSpot(at + k)));
        [was, now] = [i + 1, j + 1];
      }
      need.sort((a, b) => a - b);
      return { at: { from: at, to: at + added.length }, need, free };
    });

  const oneWord = (i: number) =>
    i > 0 && i < was.length && !isSpace(was[i - 1]) && !isSpace(was[i]);
  const typos = placed.map((p) => ({
    edit: p.edit,
    joined: { before: oneWord(p.edit.start), after: oneWord(p.edit.end) },
    range: { from: p.at, to: p.at + p.added.length },
    answers: distinct(answersTo(p)),
  }));
  return { text: shown.join(""), typos };
}

/** A text without its spaces. */
const solidText = (list: readonly string[]) => list.filter((ch) => !isSpace(ch)).join("");

const mod = (n: number, size: number) => ((n % size) + size) % size;

/** The most ways to share characters that are looked at: a player tells no more apart. */
const MOST_SHARED = 8;

/**
 * Every way for two texts to share as many characters as they can, in order: the places of each
 * in the one and the other. None when they share nothing but spaces.
 */
function longestShared(a: readonly string[], b: readonly string[]): [number, number][][] {
  const same = (i: number, j: number) => a[i] === b[j] && !isSpace(a[i]);
  /** The most shared from these two places on. */
  const most = Array.from({ length: a.length + 1 }, () => Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      most[i]![j] = Math.max(
        most[i + 1]![j]!,
        most[i]![j + 1]!,
        same(i, j) ? most[i + 1]![j + 1]! + 1 : 0,
      );
  const found: [number, number][][] = [];
  const walk = (i: number, j: number, kept: [number, number][]) => {
    const left = most[i]![j]!;
    if (!left) return void found.push(kept);
    for (let x = i; x < a.length; x++)
      for (let y = j; y < b.length; y++)
        if (found.length < MOST_SHARED && same(x, y) && most[x + 1]![y + 1] === left - 1)
          walk(x + 1, y + 1, [...kept, [x, y]]);
  };
  if (most[0]![0]) walk(0, 0, []);
  return found;
}

/** Answers that need the same marks are one. */
function distinct(answers: readonly Answer[]): Answer[] {
  const seen = new Set<string>();
  return answers.filter(({ need }) => {
    const key = need.join();
    return !seen.has(key) && !!seen.add(key);
  });
}

/**
 * Whether each of these typos can be marked by itself: no mark answers two of them, and dropped
 * text has a character on each side that belongs to no typo, since "something is missing here"
 * says nothing when what is beside it is wrong too. Other typos may be side by side.
 */
export function canTellApart(original: string, edits: readonly Edit[]): boolean {
  const { text, typos } = markTypos(original, edits);
  const spots = spotsOf(text);
  const owner = new Map<Spot, number>();
  for (const [k, { answers }] of typos.entries())
    for (const { need } of answers)
      for (const spot of need) {
        if ((owner.get(spot) ?? k) !== k) return false;
        owner.set(spot, k);
      }
  return [...owner].every(([spot, k]) => {
    // A gap that goes with wrong characters is told by those.
    if (!isGap(spot) || typos[k]!.answers[0]!.need.some((s) => !isGap(s))) return true;
    const { from, to } = spots.range(spot);
    return [from - 1, to].every((i) => (owner.get(charSpot(i)) ?? k) === k);
  });
}

/**
 * Lines played together, as one text with one list of edits. The line break is a space like any
 * other, so a word missing at the end of a line is the same gap as one missing at the start of
 * the next, which is all that a player can tell.
 */
export function joinLines(
  lines: readonly { original: string; typos: readonly Edit[] }[],
): [original: string, edits: Edit[]] {
  let from = 0;
  const edits = lines.flatMap(({ original, typos }) => {
    const shifted = typos.map((e) => ({ ...e, start: e.start + from, end: e.end + from }));
    from += chars(original).length + 1;
    return shifted;
  });
  return [lines.map((l) => l.original).join("\n"), edits];
}

/**
 * What marks are counted in: whole words where a language is written with spaces between them,
 * so a word is as good an answer as its wrong letters, or else single characters.
 */
export type MarkUnit = "word" | "character";
export const markUnitOf = (language: Pick<Language, "wordBreaks">): MarkUnit =>
  language.wordBreaks === "segmenter" ? "character" : "word";

/** How one typo was answered. */
export interface TypoGrade {
  /** Marked whole; marked in part; or not at all. */
  outcome: "caught" | "found" | "missed";
  /** Where to show it: the answer the player came closest to. */
  spots: readonly Spot[];
  /** The characters that answer replaces (see `Answer.at`). */
  at: Range;
  /** The marks that go with it: those that answer it, and any others in its word. */
  marked: Spot[];
}

/** How a text was marked. Counts are in the language's own unit (see `MarkUnit`). */
export interface MarkGrade {
  /** One for each typo, in order. */
  typos: TypoGrade[];
  /** The marks that were mistakes, in order. */
  wrong: Spot[];
  /** Marks that touch a typo, and are forgiven because every stray mark does. */
  near: Spot[];
  /** How many typos (or wrong characters) there are, and how those went. */
  total: number;
  caught: number;
  found: number;
  missed: number;
  /** How many mistakes the wrong marks are, and how many there could be. */
  mistakes: number;
  clean: number;
  /** Every typo marked whole, and no mark astray. */
  perfect: boolean;
}

const touch = (a: Range, b: Range) => a.from <= b.to && b.from <= a.to;
const holds = (word: Range, i: number) => word.from <= i && i < word.to;

/**
 * Judge the marks a player made (spots, as `spotsOf` gives them) against a text's typos. Marks on
 * the `free` spots, such as those in names, count for nothing.
 */
export function gradeMarks(
  { chars: text, range }: SpotFinder,
  typos: readonly MarkedTypo[],
  marks: ReadonlySet<Spot>,
  unit: MarkUnit,
  free: ReadonlySet<Spot> = new Set(),
): MarkGrade {
  const words = unit === "word" ? wordsOf(text.join("")) : [];
  const spotsIn = ({ from, to }: Range) =>
    Array.from({ length: to - from }, (_, i) => charSpot(from + i));

  // First the answers themselves.
  const used = new Set<Spot>();
  const answered = typos.map((typo) => {
    const hits = ({ need }: Answer) => need.filter((spot) => marks.has(spot)).length;
    const share = (a: Answer) => hits(a) / Math.max(1, a.need.length);
    const best = typo.answers.reduce((a, b) => (share(b) > share(a) ? b : a));
    const own = hits(best) ? [...best.need, ...best.free].filter((spot) => marks.has(spot)) : [];
    for (const spot of own) used.add(spot);
    return { typo, best, own, right: hits(best), homes: homesOf(typo, best) };
  });

  /** The words a typo is in: those with its letters, or that lost a letter or were split. */
  function homesOf({ range: at, joined }: MarkedTypo, { need }: Answer): Range[] {
    const wrong = need.filter((spot) => !isGap(spot));
    if (wrong.length)
      return words.filter((word) => wrong.some((spot) => holds(word, range(spot).from)));
    return words.filter(
      (word) =>
        (word.from < at.from && at.to < word.to) ||
        (joined.before && word.to === at.from) ||
        (joined.after && word.from === range(need[0]!).to),
    );
  }

  // Then the other marks. One in a typo's own word goes with that typo.
  const stray = [...marks]
    .filter((spot) => !used.has(spot) && !free.has(spot))
    .sort((a, b) => a - b);
  const within = (word: Range, spot: Spot) => {
    const { from, to } = range(spot);
    return isGap(spot) ? word.from < from && to < word.to : holds(word, from);
  };
  const claimed = new Set<Spot>();
  const grades = answered.map(({ best, own, right, homes }): TypoGrade => {
    const beside = stray.filter((spot) => homes.some((word) => within(word, spot)));
    const whole =
      right === best.need.length ||
      (homes.length > 0 && homes.flatMap(spotsIn).every((spot) => marks.has(spot)));
    const marked = [...own, ...beside.filter((spot) => !claimed.has(spot))];
    for (const spot of beside) claimed.add(spot);
    return {
      outcome: whole ? "caught" : right || beside.length ? "found" : "missed",
      spots: best.need,
      at: best.at,
      marked: marked.sort((a, b) => a - b),
    };
  });

  // What is left is astray, counted by the word or the character it is on.
  const astray = stray.filter((spot) => !claimed.has(spot));
  const unitAt = (spot: Spot): Range => words.find((word) => within(word, spot)) ?? range(spot);
  const mistakes = new Map(
    astray.map(unitAt).map((at) => [`${at.from}-${at.to}`, at] as [string, Range]),
  );
  const canBeWrong = ({ from, to }: Range) =>
    text.slice(from, to).some((ch, i) => isLetter(ch) && !free.has(charSpot(from + i)));
  const homes = answered.flatMap((a) => a.homes);
  const answers = new Set(answered.flatMap(({ best }) => [...best.need, ...best.free]));
  const clean = (
    unit === "word"
      ? words.filter((word) => !homes.includes(word))
      : text
          .map((_, i) => ({ from: i, to: i + 1 }))
          .filter(({ from }) => !answers.has(charSpot(from)))
  ).filter(canBeWrong);

  // Marks that touch a typo are near enough, unless everything was marked.
  const places = answered.flatMap(({ typo, homes }) => [
    ...homes,
    ...typo.answers.map(({ need }) => ({
      from: range(need[0]!).from,
      to: range(need.at(-1)!).to,
    })),
  ]);
  const everything = clean.every((at) => mistakes.has(`${at.from}-${at.to}`));
  const near =
    !everything && [...mistakes.values()].every((at) => places.some((place) => touch(at, place)));

  // By words a typo counts once; by characters, as often as it has wrong ones.
  const count = (outcome: TypoGrade["outcome"]) =>
    grades.filter((g) => g.outcome === outcome).length;
  const total =
    unit === "word" ? typos.length : answered.reduce((sum, a) => sum + a.best.need.length, 0);
  const right = unit === "word" ? count("caught") : answered.reduce((sum, a) => sum + a.right, 0);
  const found = unit === "word" ? count("found") : 0;
  return {
    typos: grades,
    wrong: near ? [] : astray,
    near: near ? astray : [],
    total,
    caught: right,
    found,
    missed: total - right - found,
    mistakes: near ? 0 : mistakes.size,
    clean: clean.length,
    perfect: !astray.length && grades.every((g) => g.outcome === "caught"),
  };
}
