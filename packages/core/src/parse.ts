/**
 * Reading a subtitle line before rules look at it. A line is split into tokens (words,
 * punctuation and other runs), each tagged from the pack's lexicon, and wrapped in a line
 * view with helpers that rules share. Also builds the corpus: statistics about the subtitles.
 */
import type { Corpus, LineView, Token } from "./api/game-pack";
import type { Language, Segmenter } from "./api/language";
import type { Range } from "./edits";
import type { Lexicon } from "./lexicon";
import type { Cue } from "./subtitles";
import { chars, isHan, isLetter, isSpace } from "./text";

type Piece = Pick<Token, "text" | "start" | "end">;
type Split = (text: string) => readonly Piece[];

/** By default, punctuation, symbols and line breaks end a clause; spaces do not. */
export const CLAUSE_BREAKS = /[\p{P}\p{S}\n]/u;
/** By default, these end a sentence: . ! ? …, line breaks, and full-width 。！？. */
export const SENTENCE_BREAKS = /[.!?…\n。！？]/u;
/** By default, apostrophes and hyphens between two letters join them into one word. */
export const JOINERS = /['’\-‐]/u;

/** Word segmenters are slow to create, so one is kept for each language. */
const segmenters = new Map<string, Intl.Segmenter>();

/**
 * The default way to split a line into words: the built-in word segmenter (Intl.Segmenter),
 * which knows many languages. Spaces are left out.
 */
export function segmentWords(text: string, language?: string): Piece[] {
  const out: Piece[] = [];
  let at = 0;
  let segmenter = segmenters.get(language ?? "");
  if (!segmenter)
    segmenters.set(
      language ?? "",
      (segmenter = new Intl.Segmenter(language, { granularity: "word" })),
    );
  for (const part of segmenter.segment(text)) {
    const size = chars(part.segment).length;
    if (!isSpace(part.segment)) out.push({ text: part.segment, start: at, end: at + size });
    at += size;
  }
  return out;
}

/** A simple splitter: runs of letters are tokens, and every other character stands alone. */
export function runs(c: readonly string[]): Piece[] {
  const out: Piece[] = [];
  for (let i = 0; i < c.length;) {
    if (isSpace(c[i])) {
      i++;
      continue;
    }
    let j = i + 1;
    if (isLetter(c[i]) && !isHan(c[i])) while (j < c.length && isLetter(c[j]) && !isHan(c[j])) j++;
    out.push({ text: c.slice(i, j).join(""), start: i, end: j });
    i = j;
  }
  return out;
}

/**
 * Dictionary longest-match, for languages written without spaces: at each Chinese
 * character, take the longest dictionary word that starts there (up to `longest`
 * characters). Other text is split into simple runs.
 */
export function longestMatch(lexicon: Lexicon, longest = 4): Segmenter {
  return (text) => {
    const c = chars(text);
    const out: Piece[] = [];
    for (let i = 0; i < c.length;) {
      if (!isHan(c[i])) {
        let j = i;
        while (j < c.length && !isHan(c[j])) j++;
        for (const t of runs(c.slice(i, j))) out.push({ ...t, start: t.start + i, end: t.end + i });
        i = j;
        continue;
      }
      let n = Math.min(longest, c.length - i);
      while (n > 1 && !lexicon.has(c.slice(i, i + n).join(""))) n--;
      out.push({ text: c.slice(i, i + n).join(""), start: i, end: i + n });
      i += n;
    }
    return out;
  };
}

/** The longest stretch of Chinese characters, or of anything else, from each place in turn. */
function* stretches(c: readonly string[]): Generator<{ from: number; to: number; han: boolean }> {
  for (let from = 0, to = 0; from < c.length; from = to) {
    const han = isHan(c[from]);
    while (to < c.length && isHan(c[to]) === han) to++;
    yield { from, to, han };
  }
}

/**
 * The likeliest words of a text in a language written without spaces: of all the ways to split
 * it into words of a dictionary, the one whose words are the most common together. It is slower
 * than `longestMatch`, and seldom cuts a word in two: 你好好醜 is 你 and 好好醜, not 你好 and 好醜.
 * `count` says how often each word is used, and `longest` is the most characters in one.
 */
export function likeliestWords(
  { has, count }: { has(word: string): boolean; count(word: string): number },
  longest = 4,
): Segmenter {
  /**
   * Added to each count, so words nobody counted can still be found. A longer word gets more:
   * it is seldom there by chance.
   */
  const ADDED = { one: 3, more: 100 };
  return (text) => {
    const c = chars(text);
    const out: Piece[] = [];
    for (const { from, to, han } of stretches(c)) {
      if (!han) {
        for (const t of runs(c.slice(from, to)))
          out.push({ ...t, start: t.start + from, end: t.end + from });
        continue;
      }
      /** The best way to reach each place: its score, and where its last word starts. */
      const best = [{ score: 0, start: from }];
      for (let end = from + 1; end <= to; end++) {
        let top = { score: -Infinity, start: end - 1 };
        for (let start = Math.max(from, end - longest); start < end; start++) {
          const word = c.slice(start, end).join("");
          const alone = end - start === 1;
          if (!alone && !has(word)) continue;
          const score =
            best[start - from]!.score +
            Math.log((count(word) + (alone ? ADDED.one : ADDED.more)) / COUNTED);
          if (score > top.score) top = { score, start };
        }
        best.push(top);
      }
      const words: Piece[] = [];
      for (let end = to; end > from; end = words.at(-1)!.start) {
        const { start } = best[end - from]!;
        words.push({ text: c.slice(start, end).join(""), start, end });
      }
      out.push(...words.reverse());
    }
    return out;
  };
}
/** About as many words as any count is out of, so that each more word a split has makes it less likely. */
const COUNTED = 1e7;

/** Split a text into words where some stretches, in order, are each one word already. */
function splitAround(text: string, whole: readonly Range[], split: Split): readonly Piece[] {
  if (!whole.length) return split(text);
  const c = chars(text);
  const between = (from: number, to: number) =>
    split(c.slice(from, to).join("")).map((p) => ({
      ...p,
      start: p.start + from,
      end: p.end + from,
    }));
  const out: Piece[] = [];
  let at = 0;
  for (const { from, to } of whole) {
    out.push(...between(at, from), { text: c.slice(from, to).join(""), start: from, end: to });
    at = to;
  }
  out.push(...between(at, c.length));
  return out;
}

/**
 * Wrap a line for the rules: its characters, tagged tokens and shared helpers. `whole` are the
 * stretches that are one word each, whatever the dictionary makes of them, such as names.
 */
export function readLine(
  cue: Cue,
  language: Pick<Language, "segment" | "code" | "clauseBreaks" | "sentenceBreaks" | "joiners">,
  lexicon: Lexicon,
  whole: readonly Range[] = [],
): LineView {
  const text = cue.text;
  const c = chars(text);
  const own = language.segment;
  const split: Split = own ? (t) => own(t, lexicon) : (t) => segmentWords(t, language.code);
  const tokens: Token[] = splitAround(text, whole, split).map((t) => ({
    text: t.text,
    start: t.start,
    end: t.end,
    tags: new Set(lexicon.tagsOf(t.text)),
  }));
  const tokenAt: (Token | null)[] = new Array(c.length).fill(null);
  for (const t of tokens) for (let i = t.start; i < t.end; i++) tokenAt[i] = t;

  // A character breaks a clause if it matches the language's pattern, unless it joins two
  // letters, as the apostrophe in "it's" or the hyphen in "well-known" do.
  const breaks = language.clauseBreaks ?? CLAUSE_BREAKS;
  const joiners = language.joiners ?? JOINERS;
  const isBreak = (i: number) =>
    breaks.test(c[i]!) && !(joiners.test(c[i]!) && isLetter(c[i - 1]) && isLetter(c[i + 1]));
  const isGap = (i: number) => c[i] !== "\n" && isSpace(c[i]) && !breaks.test(c[i]!);
  const clauseEndsAt = (i: number) => {
    while (i < c.length && isGap(i)) i++;
    return i >= c.length || isBreak(i);
  };
  const clauseStartsAt = (i: number) => {
    while (i > 0 && isGap(i - 1)) i--;
    return i <= 0 || isBreak(i - 1);
  };
  const sentenceBreaks = language.sentenceBreaks ?? SENTENCE_BREAKS;
  const sentenceStartsAt = (i: number) => {
    while (i > 0 && !isLetter(c[i - 1]) && !sentenceBreaks.test(c[i - 1]!)) i--;
    return i <= 0 || sentenceBreaks.test(c[i - 1]!);
  };
  for (const t of tokens) {
    if (!isLetter(c[t.start])) t.tags.add("punctuation");
    if (clauseStartsAt(t.start)) t.tags.add("clause-start");
    if (clauseEndsAt(t.end)) t.tags.add("clause-end");
  }
  return {
    cue,
    text,
    chars: c,
    tokens,
    lexicon,
    tokenAt: (i) => tokenAt[i] ?? null,
    clauseEndsAt,
    clauseStartsAt,
    sentenceStartsAt,
    spoken: c.filter((ch) => isLetter(ch)).length,
  };
}

/**
 * Statistics about a set of subtitles. Words are split with `segment` (default: the built-in
 * word segmenter) and counted only when a word's rank is first asked for.
 */
export function buildCorpus(
  cues: readonly Pick<Cue, "text">[],
  segment: (text: string) => readonly Piece[] = (text) => segmentWords(text),
): Corpus {
  const charCount = new Map<string, number>();
  for (const cue of cues) {
    for (const ch of chars(cue.text))
      if (isLetter(ch)) charCount.set(ch, (charCount.get(ch) ?? 0) + 1);
  }
  let ranks: Map<string, number> | null = null;
  const rankWords = () => {
    const count = new Map<string, number>();
    for (const cue of cues) {
      for (const piece of segment(cue.text)) {
        if (!chars(piece.text).some((ch) => isLetter(ch))) continue;
        const word = piece.text.toLowerCase();
        count.set(word, (count.get(word) ?? 0) + 1);
      }
    }
    const order = [...count.entries()].sort((a, b) => b[1] - a[1]);
    return new Map(order.map(([word], i) => [word, i + 1]));
  };
  return {
    letters: [...charCount.keys()],
    charCount,
    wordRank: (word) => (ranks ??= rankWords()).get(word.toLowerCase()) ?? null,
  };
}
