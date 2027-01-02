/**
 * The rule kit: small building blocks for writing typo rules, usually imported as `R`.
 * Every helper returns a plain function, so a rule can mix helpers with its own code.
 *
 * Character tests ("specs") describe which characters a helper should accept:
 *
 * - `"abc"` or `["a", "b"]`: any of these characters
 * - `{ tag: "verb" }`: characters the lexicon tags as verbs
 * - `{ in: ctx => "…" }`: a list worked out from the context once
 * - `{ han: true }`: Chinese characters; `{ letter: true }`: letters and digits
 * - `{ not: spec }`: anything the inner spec rejects
 * - `(ch, i, line) => boolean`: your own test
 *
 * Object specs can combine keys; every key must pass. Where there is no character (before
 * the start or after the end of the line), every spec fails.
 */
import type {
  DifficultyAmount,
  DifficultyPart,
  FactorUse,
  LineView,
  RawEdit,
  RuleContext,
  Suggestion,
  Target,
  Token,
} from "./api/game-pack";
import { applyEdit } from "./edits";
import { rarityGap } from "./factors";
import type { Lexicon, SoundMatch } from "./lexicon";
import { chars, isHan, isLetter } from "./text";

export { use } from "./factors";

// ---- Specs ----------------------------------------------------------------------------------

type List = string | readonly string[];

export type CharSpec =
  | null
  | undefined
  | List
  | ((ch: string, i: number, line: LineView) => boolean)
  | {
      in?: List | ((ctx: RuleContext) => List);
      tag?: string;
      han?: boolean;
      letter?: boolean;
      not?: CharSpec;
    };

type CharTest = (line: LineView, i: number) => boolean;

// Lists given as functions of the context are worked out once per lexicon.
const cache = new WeakMap<object, Map<unknown, unknown>>();
/** Work out a list that may depend on the context, once per lexicon. */
export function resolve<T>(list: T | ((ctx: RuleContext) => T), ctx: RuleContext): T {
  if (typeof list !== "function") return list;
  const key: object = ctx.lexicon ?? ctx;
  let store = cache.get(key);
  if (!store) cache.set(key, (store = new Map()));
  if (!store.has(list)) store.set(list, (list as (ctx: RuleContext) => T)(ctx));
  return store.get(list) as T;
}

const asSet = (list: List) => new Set(typeof list === "string" ? chars(list) : list);

/** Turn a spec into a test of the character at position i. */
export function compile(spec: CharSpec, ctx: RuleContext): CharTest {
  const test = compileInner(spec, ctx);
  return (line, i) => i >= 0 && i < line.chars.length && test(line, i);
}

function compileInner(spec: CharSpec, ctx: RuleContext): CharTest {
  if (spec == null) return () => true;
  if (typeof spec === "function") return (line, i) => !!spec(line.chars[i]!, i, line);
  if (typeof spec === "string" || Array.isArray(spec)) {
    const set = asSet(spec as List);
    return (line, i) => set.has(line.chars[i]!);
  }
  const s = spec as Exclude<CharSpec, null | undefined | List | ((...a: never[]) => unknown)>;
  const tests: CharTest[] = [];
  if (s.in != null) {
    const set = asSet(resolve(s.in, ctx));
    tests.push((line, i) => set.has(line.chars[i]!));
  }
  if (s.tag) {
    const tag = s.tag;
    tests.push((line, i) => line.lexicon.hasTag(line.chars[i]!, tag));
  }
  if (s.han) tests.push((line, i) => isHan(line.chars[i]));
  if (s.letter) tests.push((line, i) => isLetter(line.chars[i]));
  if (s.not != null) {
    const inner = compileInner(s.not, ctx);
    tests.push((line, i) => !inner(line, i));
  }
  return (line, i) => tests.every((t) => t(line, i));
}

/** A target covering characters start..end of a line. */
export const target = (line: LineView, start: number, end: number): Target => ({
  start,
  end,
  text: line.chars.slice(start, end).join(""),
  before: line.chars[start - 1],
  after: line.chars[end],
});

// ---- Where: the places a rule applies ------------------------------------------------------

type Where = (line: LineView, ctx: RuleContext) => Target[];

/**
 * Each character that passes `is`. Options: `at` ("clause-end" or "clause-start"), and
 * `after` / `before`, which test the neighboring characters.
 */
export function eachChar(
  options: {
    is?: CharSpec;
    at?: "clause-end" | "clause-start";
    after?: CharSpec;
    before?: CharSpec;
  } = {},
): Where {
  const { is, at, after, before } = options;
  return (line, ctx) => {
    const ok = compile(is, ctx);
    const prev = after == null ? null : compile(after, ctx);
    const next = before == null ? null : compile(before, ctx);
    const out: Target[] = [];
    for (let i = 0; i < line.chars.length; i++) {
      if (!ok(line, i)) continue;
      if (at === "clause-end" && !line.clauseEndsAt(i + 1)) continue;
      if (at === "clause-start" && !line.clauseStartsAt(i)) continue;
      if (prev && !prev(line, i - 1)) continue;
      if (next && !next(line, i + 1)) continue;
      out.push(target(line, i, i + 1));
    }
    return out;
  };
}

/**
 * Each gap between characters (and at both ends) where something could be added. Options:
 * `after` (the character before the gap), `before` (the one after it), and `at`: "clause-end",
 * or "word-edge" for gaps that are not inside a word.
 */
export function gaps(
  options: { after?: CharSpec; before?: CharSpec; at?: "clause-end" | "word-edge" } = {},
): Where {
  const { after, before, at } = options;
  return (line, ctx) => {
    const prev = compile(after, ctx);
    const next = compile(before, ctx);
    const out: Target[] = [];
    for (let i = 0; i <= line.chars.length; i++) {
      if (after != null && !prev(line, i - 1)) continue;
      if (before != null && !next(line, i)) continue;
      if (at === "clause-end" && !line.clauseEndsAt(i)) continue;
      if (at === "word-edge" && (line.tokenAt(i)?.start ?? i) < i) continue;
      out.push(target(line, i, i));
    }
    return out;
  };
}

/** Every place a listed text appears, overlaps included. */
export function text(list: readonly string[] | ((ctx: RuleContext) => readonly string[])): Where {
  return (line, ctx) => {
    const out: Target[] = [];
    // Character variants match each other; folding keeps every character's place.
    const folded = line.lexicon.fold(line.text);
    for (const raw of new Set(resolve(list, ctx))) {
      const word = line.lexicon.fold(raw);
      const size = chars(word).length;
      for (let at = folded.indexOf(word); at >= 0; at = folded.indexOf(word, at + 1)) {
        const start = chars(folded.slice(0, at)).length;
        out.push(target(line, start, start + size));
      }
    }
    return out;
  };
}

/** Every run of min..max characters in which each character passes `every`. */
export function spans(options: { min?: number; max?: number; every?: CharSpec } = {}): Where {
  const { min = 1, max = 4, every } = options;
  return (line, ctx) => {
    const ok = compile(every, ctx);
    const out: Target[] = [];
    for (let i = 0; i < line.chars.length; i++) {
      for (let n = 1; n <= max && i + n <= line.chars.length; n++) {
        if (!ok(line, i + n - 1)) break;
        if (n >= min) out.push(target(line, i, i + n));
      }
    }
    return out;
  };
}

/**
 * Each token (word) the parser found. Options:
 * - `tag`: only tokens with this tag
 * - `is`: only these words; with `ignoreCase`, "The" matches "the"
 * - `words`: leave out punctuation
 */
export function tokens(
  options: {
    tag?: string;
    is?: readonly string[] | ((ctx: RuleContext) => readonly string[]);
    ignoreCase?: boolean;
    words?: boolean;
  } = {},
): Where {
  const { tag, is, ignoreCase = false, words = false } = options;
  return (line, ctx) => {
    // Character variants match each other: "it’s" matches "it's".
    const fold = (s: string) => line.lexicon.fold(ignoreCase ? s.toLowerCase() : s);
    const wanted = is == null ? null : new Set(resolve(is, ctx).map(fold));
    return line.tokens
      .filter((t) => !tag || t.tags.has(tag))
      .filter((t) => !words || !t.tags.has("punctuation"))
      .filter((t) => !wanted || wanted.has(fold(t.text)))
      .map((t) => target(line, t.start, t.end));
  };
}

// ---- When: extra conditions ----------------------------------------------------------------

type When = (t: Target, line: LineView, ctx: RuleContext) => boolean;

/**
 * Never split a dictionary word: adding text between two characters that form a word is
 * refused. Meant for languages written without spaces.
 */
export const keepsWords = (): When => (t, line) =>
  !line.lexicon.has((t.before ?? "") + (t.after ?? ""));

/** Only lines with at least n letters and digits. */
export const minSpoken =
  (n: number): When =>
  (_t, line) =>
    line.spoken >= n;

/** Only targets inside a word of at least `minLength` characters. */
export const inWord =
  ({ minLength = 1 }: { minLength?: number } = {}): When =>
  (t, line) => {
    const token = line.tokenAt(t.start);
    return !!token && !token.tags.has("punctuation") && token.end - token.start >= minLength;
  };

/**
 * Only targets that start and end where words do, so 係 is found on its own and not inside
 * 關係. The target may cover several words. Meant for languages written without spaces.
 */
export const wholeWords = (): When => (t, line) =>
  line.tokenAt(t.start)?.start === t.start && line.tokenAt(t.end - 1)?.end === t.end;

/** Every condition must pass. */
export const all =
  (...conditions: When[]): When =>
  (t, line, ctx) =>
    conditions.every((c) => c(t, line, ctx));

// ---- Change: what the rule does to a target ------------------------------------------------

type ChangeFn = (t: Target, line: LineView, ctx: RuleContext) => Suggestion[];

/**
 * True when a word's capital is its own, not just the start of a sentence: the dictionary
 * lists the word with its capitals more often than without ("I", "English", "John"; not
 * "Will", which is commoner as "will").
 */
export function ownCapital(word: string, lexicon: Lexicon): boolean {
  const lower = word.toLowerCase();
  return word !== lower && lexicon.freq(word) > lexicon.freq(lower);
}

/** Give `word` the same capitalization as `model`: all capitals, a capital first letter, or neither. */
export function matchCase(model: string, word: string): string {
  if (model.length > 1 && model === model.toUpperCase() && model !== model.toLowerCase())
    return word.toUpperCase();
  const first = model[0] ?? "";
  if (first && first === first.toUpperCase() && first !== first.toLowerCase())
    return word.charAt(0).toUpperCase() + word.slice(1);
  return word;
}

/** Swap text for its partner in a list of [right, wrong] pairs. */
export function replace(
  pairs:
    | readonly (readonly [string, string])[]
    | ((ctx: RuleContext) => readonly (readonly [string, string])[]),
  note: (from: string, to: string) => string = (from, to) => `${from} written as ${to}`,
): ChangeFn {
  return (t, _line, ctx) =>
    resolve(pairs, ctx)
      .filter(([from, to]) => from === t.text && to !== t.text)
      .map(([from, to]) => ({ replacement: to, note: note(from, to) }));
}

/**
 * Swap text for another member of the same set: swapWithin([["their", "there", "they're"]]).
 * A set given as one string is a set of single characters. With `ignoreCase`, "Their" matches
 * and the replacement keeps its capital.
 */
export function swapWithin(
  sets: readonly List[] | ((ctx: RuleContext) => readonly List[]),
  { ignoreCase = false }: { ignoreCase?: boolean } = {},
): ChangeFn {
  return (t, line, ctx) => {
    const fold = (s: string) => line.lexicon.fold(ignoreCase ? s.toLowerCase() : s);
    const out: Suggestion[] = [];
    const key = fold(t.text);
    for (const set of resolve(sets, ctx)) {
      const members = typeof set === "string" ? chars(set) : set;
      if (!members.some((m) => fold(m) === key)) continue;
      for (const other of members) {
        if (fold(other) === key) continue;
        const replacement = ignoreCase ? matchCase(t.text, other) : other;
        out.push({ replacement, note: `${t.text} written as ${replacement}` });
      }
    }
    return out;
  };
}

/**
 * Write a word the way people really misspell it, by the dictionary's `misspellings`. The more
 * often a misspelling was counted, the likelier it is. `words` looks up that many words in a
 * row, starting with the target, for mistakes such as "незнам" for "не знам".
 */
export const misspelled =
  ({ words = 1 }: { words?: number } = {}): ChangeFn =>
  (t, line) => {
    const { lexicon, tokens } = line;
    const first = tokens.findIndex((token) => token.start === t.start);
    const run = first < 0 ? [] : tokens.slice(first, first + words);
    if (run.length < words) return [];
    const end = run[run.length - 1]!.end;
    const was = line.chars.slice(t.start, end).join("");
    const exact = lexicon.misspellingsOf(was);
    return (exact.length ? exact : lexicon.misspellingsOf(was.toLowerCase())).map(
      ({ text, count }) => {
        const replacement = matchCase(was, text);
        return {
          end,
          replacement,
          note: `${was} written as ${replacement}`,
          weight: Math.min(1, Math.log1p(count) / Math.log1p(COMMON_MISSPELLING)),
        };
      },
    );
  };

/** A misspelling counted this often is as likely as any. */
const COMMON_MISSPELLING = 1000;

/** Add text at a gap. A string gives one option per character; a list gives whole options. */
export function insert(list: List | ((ctx: RuleContext) => List)): ChangeFn {
  return (_t, _line, ctx) => {
    const items = resolve(list, ctx);
    return (typeof items === "string" ? chars(items) : items).map((x) => ({
      replacement: x,
      note: `${x} added`,
    }));
  };
}

/** The word a token holds, or null for none and for punctuation. */
const wordIn = (token: Token | null) =>
  token && !token.tags.has("punctuation") ? token.text : null;

/**
 * Add a word that often stands beside one already there, such as 淨 before 係 (淨係), at a gap
 * between words, by the dictionary's `collocations`. `among` is how many of each neighbor's
 * commonest companions to offer. Wrap it in `readsWell` to keep those that fit on both sides.
 */
export const collocates =
  ({ among = 20 }: { among?: number } = {}): ChangeFn =>
  (t, line) => {
    const lex = line.lexicon;
    const companions = (token: Token | null, side: "before" | "after") => {
      const word = wordIn(token);
      return word == null ? [] : lex.collocates(word, side).slice(0, among);
    };
    const words = [
      ...companions(line.tokenAt(t.start - 1), "after"),
      ...companions(line.tokenAt(t.start), "before"),
    ];
    return added(words);
  };

const added = (words: Iterable<string>): Suggestion[] =>
  Array.from(new Set(words), (word) => ({ replacement: word, note: `${word} added` }));

/** Write a word as a shorter one it holds, a character less: 真係 as 係, or 唔少 as 少. */
export const shorter =
  (): ChangeFn =>
  (t, { lexicon }) => {
    const c = chars(t.text);
    return c.flatMap((ch, i) => {
      const word = [...c.slice(0, i), ...c.slice(i + 1)].join("");
      if (!lexicon.timesSaid(word)) return [];
      const at = t.start + i;
      return [{ start: at, end: at + 1, replacement: "", note: `${t.text} written as ${word}` }];
    });
  };

/** Write a word as a longer one that holds it, a character more: 我 as 我哋, or 使 as 唔使. */
export const longer =
  ({ minSaid = 1 }: { minSaid?: number } = {}): ChangeFn =>
  (t, { lexicon }, ctx) => {
    const { start, end } = t;
    return (resolve(longerWords, ctx).get(lexicon.fold(t.text)) ?? [])
      .filter(({ word }) => lexicon.timesSaid(word) >= minSaid)
      .map(({ word, at, ch }) => ({
        ...{ start: start + at, end: start + at, replacement: ch },
        note: `${t.text} written as ${word}`,
        keeps: { from: start, to: end },
      }));
  };

/** Each word with the longer ones it is a character short of, and which character goes where. */
function longerWords({ lexicon }: RuleContext) {
  const out = new Map<string, { word: string; at: number; ch: string }[]>();
  for (const word of lexicon.frequencies().keys()) {
    if (!lexicon.timesSaid(word)) continue;
    const c = chars(word);
    if (c.length < 2) continue;
    c.forEach((ch, at) => {
      const short = [...c.slice(0, at), ...c.slice(at + 1)].join("");
      const list = out.get(short);
      if (list) list.push({ word, at, ch });
      else out.set(short, [{ word, at, ch }]);
    });
  }
  return out;
}

/**
 * Swap a word for another used in the same places, such as 冇 for 有 or 不過 for 但係 (see
 * `Lexicon.usedLike`). Wrap it in `readsWell` to keep those that fit the line.
 *
 * - `minAlike`: how alike the two must be used, from 0 to 1, or a function that says so for a pair
 * - `minSaid`: how often the text counted must say both
 * - `not`: words never to offer
 */
export function usedAlike({
  minAlike = 0,
  minSaid = 0,
  not = () => false,
}: {
  minAlike?: number | ((was: string, now: string, lexicon: Lexicon) => number);
  minSaid?: number;
  not?: (word: string, was: string, lexicon: Lexicon) => boolean;
} = {}): ChangeFn {
  return (t, { lexicon }) => {
    if (lexicon.timesSaid(t.text) < minSaid) return [];
    const least = (word: string) =>
      typeof minAlike === "number" ? minAlike : minAlike(t.text, word, lexicon);
    return lexicon
      .usedLike(t.text)
      .filter(({ word, strength }) => strength >= least(word))
      .filter(({ word }) => lexicon.timesSaid(word) >= minSaid && !not(word, t.text, lexicon))
      .map(({ word }) => ({ replacement: word, note: `${t.text} written as ${word}` }));
  };
}

const oddsOf = (chance: number) => chance / Math.max(1e-6, 1 - chance);

/** The word a token holds; "" for the edge of a phrase, at punctuation or where the line ends. */
const wordOrEdge = (token: Token | null) => wordIn(token) ?? "";

/**
 * How naturally a line reads where a change was made, from 0 to 1: the weakest link between the new
 * words there and the ones beside them, by `Lexicon.collocation`. Text left over from a word cut
 * short (唔少 as 少), or grown (揾到 as 揾唔到), counts as the words it makes now, and a new word
 * may join its neighbor (因 before 為 makes 因為). New words that nobody says read as nothing.
 * Where the line had rare words in it to begin with, it is compared with how it read before.
 */
export const reads = (
  { start, end, replacement }: Pick<RawEdit, "start" | "end" | "replacement">,
  line: LineView,
): number => readingAt(start, end, line)(replacement);

/** The same, for any new text at one place, so that trying many is quick. */
function readingAt(start: number, end: number, line: LineView): (replacement: string) => number {
  const { lexicon, chars: c } = line;
  const inside = (i: number) => {
    const token = line.tokenAt(i);
    return token && token.start < i ? token : null;
  };
  const from = inside(start)?.start ?? start;
  const to = inside(end)?.end ?? end;
  const [head, tail] = [c.slice(from, start).join(""), c.slice(end, to).join("")];
  const [left, right] = [line.tokenAt(from - 1), line.tokenAt(to)];
  const [before, after] = [wordOrEdge(left), wordOrEdge(right)];
  const further = {
    before: before && wordOrEdge(line.tokenAt(left!.start - 1)),
    after: after && wordOrEdge(line.tokenAt(right!.end)),
  };
  const said = (word: string) => lexicon.timesSaid(word) > 0;
  /** The weakest link in a run of words. */
  const weakest = (...words: string[]) => {
    let least = 1;
    for (let i = 1; i < words.length; i++)
      least = Math.min(least, lexicon.collocation(words[i - 1]!, words[i]!));
    return least;
  };
  const was = c.slice(from, to).join("");
  const words = (...run: string[]) => run.filter((word, i) => word || !i || i === run.length - 1);
  /** As the line reads now, or as well as it did before: just as well is 0.5, as chance is. */
  const compared = (now: number, before: number) =>
    Math.max(now, oddsOf(now) / Math.max(1e-6, oddsOf(now) + oddsOf(before)));
  const asBefore = weakest(...words(before, was, after));
  return (replacement) => {
    const now = head + replacement + tail;
    if (!now) return compared(weakest(before, after), asBefore);
    if (!isLetter(now)) return 0;
    // A new word that makes a longer one with its neighbor is read as that one (唔 before 知 as 唔知).
    const joined: number[] = [];
    if (before && said(before + now))
      joined.push(
        compared(
          weakest(further.before, before + now, after),
          weakest(...words(further.before, before, was, after)),
        ),
      );
    if (after && said(now + after))
      joined.push(
        compared(
          weakest(before, now + after, further.after),
          weakest(...words(before, was, after, further.after)),
        ),
      );
    if (joined.length) return Math.max(...joined);
    if (said(now)) return compared(weakest(before, now, after), asBefore);
    let best = 0;
    const parts = chars(now);
    for (let i = 1; i < parts.length; i++) {
      const [first, next] = [parts.slice(0, i).join(""), parts.slice(i).join("")];
      if (said(first) && said(next)) best = Math.max(best, weakest(before, first, next, after));
    }
    return best && compared(best, asBefore);
  };
}

/**
 * Keep only the changes after which the line still reads naturally (see `reads`), at least `min`
 * from 0 to 1, where 0.5 is no better than chance. Each says how well in its `reads` feature,
 * which `factors.readsNaturally` rates, and is likelier the better it reads. The words on both
 * sides are kept from other typos, since the change relies on them (see `Suggestion.keeps`).
 * `limit` keeps the ones that read best. Set `likely` to false for slips of the ear, which people
 * make whether or not the line still reads well: the reading then only rates them.
 */
export const readsWell =
  (
    change: ChangeFn,
    {
      min,
      limit = Infinity,
      likely = true,
    }: { min: number | ((t: Target) => number); limit?: number; likely?: boolean },
  ): ChangeFn =>
  (t, line, ctx) => {
    const out: Suggestion[] = [];
    const places = new Map<number, ReturnType<typeof readingAt>>();
    for (const s of change(t, line, ctx)) {
      const [start, end] = [s.start ?? t.start, s.end ?? t.end];
      const place = start * (line.chars.length + 1) + end;
      if (!places.has(place)) places.set(place, readingAt(start, end, line));
      const well = places.get(place)!(s.replacement);
      if (well < (typeof min === "number" ? min : min(t))) continue;
      out.push({
        ...s,
        weight: (s.weight ?? 1) * (likely ? well : 1),
        features: { ...s.features, reads: Math.round(well * 1000) / 1000 },
        keeps: {
          from: line.tokenAt(start - 1)?.start ?? start,
          to: line.tokenAt(end)?.end ?? end,
        },
      });
    }
    if (out.length <= limit) return out;
    return out.sort((a, b) => b.features!.reads! - a.features!.reads!).slice(0, limit);
  };

/**
 * Make a word put in at a gap likelier the more often people say it there, by how common it is and how
 * strongly it is tied to the word on each side. `readsWell` alone asks only whether it would be out of
 * place, so a rare word that fits is as likely there as a common one. `limit` keeps the likeliest.
 */
export const asOftenAsSaid =
  (change: ChangeFn, { limit = Infinity }: { limit?: number } = {}): ChangeFn =>
  (t, line, ctx) => {
    const { lexicon } = line;
    const [before, after] = [
      wordOrEdge(line.tokenAt(t.start - 1)),
      wordOrEdge(line.tokenAt(t.end)),
    ];
    const out = change(t, line, ctx).map((s) => {
      const tie = Math.min(
        lexicon.collocation(before, s.replacement),
        lexicon.collocation(s.replacement, after),
      );
      const said = oddsOf(tie) * lexicon.timesSaid(s.replacement);
      return { ...s, weight: (s.weight ?? 1) * Math.sqrt(said / OFTEN) };
    });
    return out.length <= limit ? out : out.sort((a, b) => b.weight - a.weight).slice(0, limit);
  };
/** A word said about this often, and no more here than anywhere, keeps the weight it had. */
const OFTEN = 5000;

/**
 * Write the target as another of the language's scripts writes it, such as 来 for 來. The
 * scripts say which characters have a form there (see `Script.forms`).
 */
export const otherScript = (): ChangeFn => (t, _line, ctx) =>
  ctx.scripts.flatMap((script) => {
    const form = script.forms?.get(t.text);
    return form && form !== t.text
      ? [{ replacement: form, note: `${t.text} written as ${form}`, asWritten: true }]
      : [];
  });

/** Remove the target. */
export const drop = (): ChangeFn => (t) => [{ replacement: "", note: `${t.text} dropped` }];

/** Type the target twice. */
export const double = (): ChangeFn => (t) => [
  {
    replacement: t.text + t.text,
    note: `${t.text} doubled`,
    keeps: { from: t.start, to: t.end },
  },
];

/** Swap a character with the next one, when that is a different letter. */
export const transpose = (): ChangeFn => (t) =>
  isLetter(t.after) && t.after !== t.text
    ? [{ end: t.end + 1, replacement: t.after! + t.text, note: "neighbors swapped" }]
    : [];

/** Remove a whole word with one of the spaces beside it, so no double space is left. */
export const dropWord = (): ChangeFn => (t, line) => {
  if (line.chars[t.end] === " ")
    return [{ end: t.end + 1, replacement: "", note: `${t.text} dropped` }];
  if (line.chars[t.start - 1] === " ")
    return [{ start: t.start - 1, replacement: "", note: `${t.text} dropped` }];
  return [];
};

/** Type a whole word twice, with a space between: "the the". */
export const doubleWord = (): ChangeFn => (t) => [
  {
    start: t.end,
    end: t.end,
    replacement: " " + t.text,
    note: `${t.text} typed twice`,
    keeps: { from: t.start, to: t.end },
  },
];

/** A character with the same main sound, among the commonest ones. */
export function sameSound({
  minFreq = 20,
  top = 4,
  sameWithin = 0,
}: { minFreq?: number; top?: number; sameWithin?: number } = {}): ChangeFn {
  return (t, line) => {
    const lex = line.lexicon;
    const main = lex.readingsOf(t.text)[0];
    const near = (ch: string) => chars(ch).length === 1 && lex.readingsOf(ch)[0] !== main;
    const close =
      main && sameWithin
        ? lex
            .soundsLike([[main]], { maxDistance: sameWithin, exclude: t.text })
            .filter((w) => near(w.term) && lex.readingsOf(w.term)[0] === w.syllables[0])
            .map((w) => w.term)
        : [];
    return [...new Set([...lex.sameSound(t.text), ...close])]
      .filter((o) => lex.freq(o) >= minFreq)
      .sort((a, b) => lex.freq(b) - lex.freq(a))
      .slice(0, top)
      .map((o) => {
        const own = lex.readingsOf(o)[0];
        return { replacement: o, note: `same sound (${main}${own === main ? "" : `, ${own}`})` };
      });
  };
}

/** How a character is read in the longer dictionary word it is part of, or nothing. */
function syllablesInWord(line: LineView, at: number): string[] {
  const token = line.tokenAt(at);
  if (!token || token.end - token.start < 2) return [];
  const word = line.chars.slice(token.start, token.end).join("");
  const found = line.lexicon.wordReadings(word).map((reading) => reading[at - token.start]);
  return [...new Set(found)].filter((syllable) => syllable !== undefined);
}

/**
 * A dictionary word that sounds close to the target's syllables: at most `maxDistance` away on
 * average, which may depend on the number of syllables ({ 1: 0.2, 2: 0.25 }), and `maxSyllable`
 * for each. Single syllables that sound the same, or are at
 * most `sameWithin` apart, are left to spelling rules. Commoner words are likelier.
 *
 * Words sound as they are said: one in the line goes by its own readings in the dictionary, since
 * a character may have others that it never has there, and a character offered goes by its main one.
 */
export function soundAlike(
  options: {
    maxDistance?: number | Record<number, number>;
    maxSyllable?: number;
    perSpan?: number;
    readings?: number;
    sameWithin?: number;
  } = {},
): ChangeFn {
  const { maxDistance = 0.25, maxSyllable, perSpan = 6, readings = 2, sameWithin = 0 } = options;
  return (t, line) => {
    const lex = line.lexicon;
    const span = chars(t.text);
    const choices = span.map((ch, i) => {
      const own = syllablesInWord(line, t.start + i);
      return own.length ? own : lex.readingsOf(ch).slice(0, readings);
    });
    if (choices.some((o) => !o.length)) return [];
    const n = span.length;
    const limit = typeof maxDistance === "number" ? maxDistance : maxDistance[n];
    if (limit == null) return [];
    const commonness = (text: string) =>
      Math.min(...chars(text).map((c) => Math.log1p(lex.freq(c)) / Math.log1p(500)), 1);
    const matches = lex.soundsLike(choices, {
      ...{ maxDistance: limit, exclude: t.text },
      ...(maxSyllable != null && { maxSyllable }),
    });
    // A character left to `sameSound` is left out by its rarer readings too.
    const same = new Set(
      matches
        .filter((w) => w.distance <= sameWithin && lex.readingsOf(w.term)[0] === w.syllables[0])
        .map((w) => w.term),
    );
    const isMain = (w: SoundMatch) =>
      (lex.readingsOf(w.term)[0] ?? w.syllables[0]) === w.syllables[0];
    const found = matches
      .filter((w) => !(n === 1 && (w.distance <= sameWithin || same.has(w.term) || !isMain(w))))
      .map((w) => ({ ...w, common: commonness(w.term) }))
      .sort((a, b) => a.distance - b.distance || b.common - a.common);
    const seen = new Set<string>();
    const out: Suggestion[] = [];
    for (const w of found) {
      if (seen.has(w.term) || seen.size >= perSpan) continue;
      seen.add(w.term);
      out.push({
        replacement: w.term,
        note: `${t.text} (${choices.map((o) => o[0]).join(" ")}) heard as ${w.term} (${w.syllables.join(" ")})`,
        features: { distance: Math.round(w.distance * 1000) / 1000, syllables: n },
        weight: 0.3 + w.common,
      });
    }
    return out;
  };
}

/**
 * Swap a word for dictionary words like it under the measures in `by`, each within its own
 * distance: `similarWords({ by: { sound: 0 } })` gives words that sound the same (there →
 * their). Options:
 * - `maxRarity`: offer only words at least this common, from 0 (the commonest) to 1
 * - `limit`: offer at most this many, closest first
 *
 * Words that differ only in capitals or character variants are left out, and so are words
 * with a capital (mostly names) unless the original has one. The replacement takes the
 * original's capital when it starts a sentence ("There" gives "Their"), but not a capital the
 * word always has ("I'll" gives "aisle").
 */
export function similarWords({
  by,
  maxRarity = 1,
  limit = 6,
}: {
  by: Readonly<Record<string, number>>;
  maxRarity?: number;
  limit?: number;
}): ChangeFn {
  return (t, line, ctx) => {
    const key = (s: string) => line.lexicon.fold(s.toLowerCase());
    const own = key(t.text);
    const capital = t.text !== t.text.toLowerCase();
    // A capital that starts a sentence is passed on. One the word always has is not: a
    // capital inside a sentence (I, a name), or one the dictionary gives the word (I'll).
    const lex = line.lexicon;
    const always =
      capital &&
      (!line.sentenceStartsAt(t.start) || (lex.has(t.text) && !lex.has(t.text.toLowerCase())));
    const out: Suggestion[] = [];
    for (const { word } of ctx.measures.similar(t.text, by)) {
      if (out.length >= limit) break;
      if (key(word) === own || (!capital && word !== word.toLowerCase())) continue;
      if ((ctx.measures.encode("rarity", word) as number) > maxRarity) continue;
      if (out.some((s) => key(s.replacement) === key(word))) continue;
      const replacement = always ? word : matchCase(t.text, word);
      out.push({ replacement, note: `${t.text} written as ${replacement}` });
    }
    return out;
  };
}

/**
 * Keep only the changes someone would really make: people, and input methods, hardly ever
 * write everyday text as something far rarer. `maxGap` is how much rarer the new text may be
 * than the commonest word it replaces, on the rarity measure, from 0 to 1.
 */
export const believable =
  (change: ChangeFn, { maxGap }: { maxGap: number }): ChangeFn =>
  (t, line, ctx) =>
    change(t, line, ctx).filter((s) => (rarityGap(t, s.replacement, line, ctx) ?? 0) <= maxGap);

/** A random letter from the subtitles being played, so a swap stays in the same script. */
export function randomFromCorpus({ tries = 5 }: { tries?: number } = {}): ChangeFn {
  return (t, _line, ctx) => {
    const pool = ctx.corpus.letters;
    if (pool.length < 2) return [];
    let other = t.text;
    for (let k = 0; k < tries && other === t.text; k++)
      other = pool[Math.floor(ctx.rng() * pool.length)]!;
    return other === t.text ? [] : [{ replacement: other, note: "random character" }];
  };
}

// ---- Difficulty: parts that add up to a rating from 1 (obvious) to 5 (subtle) --------------

type Part = Exclude<DifficultyPart, number | FactorUse>;

/** Give a difficulty part a reason, shown when a rating is explained. */
export const part = (
  why: string,
  fn: (edit: RawEdit, line: LineView, ctx: RuleContext) => number | DifficultyAmount | null,
): Part => Object.assign(fn, { why });

/** A starting point. */
export const base = (n: number): Part => part("base", () => n);

/** An amount worked out from one of the edit's features, such as its sound distance. */
export const byFeature = (name: string, fn: (value: number, edit: RawEdit) => number): Part =>
  part(name, (edit) => {
    const value = edit.features[name];
    return value == null ? null : fn(value, edit);
  });

/** The stretch of the original line an edit's word covers, or null if it touches no word. */
function wordSpan(edit: RawEdit, line: LineView): { from: number; to: number } | null {
  const token = line.tokenAt(edit.start) ?? line.tokenAt(edit.start - 1);
  if (!token || token.tags.has("punctuation")) return null;
  return { from: Math.min(token.start, edit.start), to: Math.max(token.end, edit.end) };
}

/** The word containing an edit, as it was before the edit, or null if it touches no word. */
export function originalWord(edit: RawEdit, line: LineView): string | null {
  const span = wordSpan(edit, line);
  return span && line.chars.slice(span.from, span.to).join("");
}

/** The word containing an edit, as shown after the edit, or null if it touches no word. */
export function shownWord(edit: RawEdit, line: LineView): string | null {
  const span = wordSpan(edit, line);
  if (!span) return null;
  const piece = line.chars.slice(span.from, span.to).join("");
  return applyEdit(piece, {
    start: edit.start - span.from,
    end: edit.end - span.from,
    replacement: edit.replacement,
  });
}

/**
 * An amount worked out from how far the edited word moved under a measure, from 0 (the
 * same) to 1 (nothing alike). Name the measure by id or role, such as "sound" or "rarity".
 * Without such a measure, edit distance stands in (see DESIGN.md, Measures).
 */
export const byMeasure = (
  name: string,
  fn: (distance: number, edit: RawEdit) => number | null,
  why = `${name} distance`,
): Part =>
  part(why, (edit, line, ctx) => {
    const was = originalWord(edit, line);
    const now = shownWord(edit, line);
    if (was == null || now == null) return null;
    return fn(ctx.measures.distance(name, was, now), edit);
  });

/**
 * A typo that still leaves a real word is harder to notice (`yes`); one that leaves no word
 * is easier (`no`). Capitals are ignored when looking the word up.
 */
export const ifShownIsWord =
  (yes: number, no = 0): Part =>
  (edit, line) => {
    const word = shownWord(edit, line);
    if (word == null || /\s/.test(word)) return null;
    const known = line.lexicon.has(word) || line.lexicon.has(word.toLowerCase());
    return known ? { why: "still a real word", amount: yes } : { why: "not a word", amount: no };
  };

/**
 * A rare replacement stands out: `amount` when the new text's rarity (from 0, the commonest,
 * to 1, unknown) is at least `from`.
 */
export const ifRare =
  (amount: number, from = 0.9): Part =>
  (edit, _line, ctx) => {
    if (!edit.replacement) return null;
    const rarity = ctx.measures.encode("rarity", edit.replacement);
    return typeof rarity === "number" && rarity >= from
      ? { why: "rare replacement", amount }
      : null;
  };

/**
 * Lines that flash by faster than usual for their track are harder: up to `most` extra
 * difficulty, for a line read at 1.5 times the track's usual speed or faster.
 */
export const fastLine = (most = 1): Part =>
  part("fast line", (_edit, line, ctx) => {
    const letters = line.chars.filter((ch) => isLetter(ch)).length;
    const speed = letters / Math.max(0.5, line.cue.end - line.cue.start);
    const amount = Math.min(1, Math.max(0, (speed / ctx.medianSpeed - 1) / 0.5)) * most;
    return Math.round(amount * 100) / 100;
  });

/** Bigger changes are easier to see: `amount` for each character beyond the first. */
export const perExtraChar = (amount: number): Part =>
  part(
    "bigger change",
    (edit) =>
      amount * Math.max(0, Math.max(chars(edit.replacement).length, edit.end - edit.start) - 1),
  );
