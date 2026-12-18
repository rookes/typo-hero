/**
 * Measures: the built-in spelling and rarity measures, and the lookup that game packs use
 * to reach a language's measures by id or role. See DESIGN.md, Measures.
 */
import type { Segmenter } from "./api/language";
import type { Measure, Measures } from "./api/measure";
import type { Lexicon } from "./lexicon";
import { chars, isLetter } from "./text";

/**
 * Edit distance between two lists of characters, where swapping two neighbours counts as
 * one change (optimal string alignment). Hand-written: see DESIGN.md, Measures.
 */
export function editDistance(a: readonly string[], b: readonly string[]): number {
  const m = a.length;
  const n = b.length;
  if (!m || !n) return m + n;
  // Three rows of the usual table: two rows back (for swaps), the last row and this one.
  let older = new Array<number>(n + 1).fill(0);
  let last = Array.from({ length: n + 1 }, (_, j) => j);
  let row = new Array<number>(n + 1).fill(0);
  for (let i = 1; i <= m; i++) {
    row[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let best = Math.min(last[j]! + 1, row[j - 1]! + 1, last[j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        best = Math.min(best, older[j - 2]! + 1);
      row[j] = best;
    }
    [older, last, row] = [last, row, older];
  }
  return last[n]!;
}

/** The built-in spelling measure: edit distance over characters, as a share of the longer text. */
export const spellingMeasure: Measure<string[]> = {
  id: "edit-distance",
  role: "spelling",
  about: "How many characters must change, as a share of the longer text.",
  encode: (text) => chars(text),
  compare: (a, b) => (a.length || b.length ? editDistance(a, b) / Math.max(a.length, b.length) : 0),
};

/**
 * The built-in rarity measure. A word's rarity runs from 0 (the commonest word) to 1 (not in
 * the dictionary), by its rank among the dictionary's frequencies. A longer text averages
 * its words. Comparing two texts gives the gap in their rarity.
 */
export function rarityMeasure(lexicon: Lexicon, segment: Segmenter): Measure<number> {
  // Every listed count, commonest first, sorted on first use.
  let sorted: number[] | null = null;
  /** The share of listed words that are more common than `count`. */
  const rankOf = (count: number) => {
    sorted ??= [...lexicon.frequencies().values()].sort((x, y) => y - x);
    let lo = 0;
    let hi = sorted.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (sorted[mid]! > count) lo = mid + 1;
      else hi = mid;
    }
    return sorted.length ? lo / sorted.length : 0;
  };
  const wordRarity = (word: string) => {
    const count = lexicon.freq(word) || lexicon.freq(word.toLowerCase());
    return count ? rankOf(count) : 1;
  };
  return {
    id: "rarity",
    role: "rarity",
    about: "How rare a text is, from 0 (the commonest word) to 1 (unknown).",
    encode(text) {
      const words = segment(text).filter((p) => chars(p.text).some((ch) => isLetter(ch)));
      if (!words.length) return null;
      return words.reduce((sum, w) => sum + wordRarity(w.text), 0) / words.length;
    },
    compare: (a, b) => Math.abs(a - b),
  };
}

/** Something that reports a problem without stopping the game, such as console.warn. */
export type Warn = (message: string) => void;

/** The default: the console's warning, when there is one. */
export const consoleWarn: Warn = (message) =>
  (globalThis as { console?: { warn(m: string): void } }).console?.warn(`Typo Hero: ${message}`);

/**
 * The measures for one language: its own first, then the built-in rarity and spelling
 * measures (unless the language replaces them).
 */
export function createMeasures(
  own: readonly Measure[],
  builtIn: readonly Measure[],
  { warn = consoleWarn, language = "this language" }: { warn?: Warn; language?: string } = {},
): Measures {
  const all = [...own, ...builtIn.filter((b) => !own.some((m) => m.role === b.role))];
  const spelling = all.find((m) => m.role === "spelling") ?? spellingMeasure;
  const find = (name: string) =>
    all.find((m) => m.id === name) ?? all.find((m) => m.role === name) ?? null;
  const warned = new Set<string>();
  const forms = new Map<Measure, Map<string, unknown>>();

  const get = (name: string): Measure => {
    const found = find(name);
    if (found) return found;
    if (!warned.has(name)) {
      warned.add(name);
      warn(`${language} has no "${name}" measure, so edit distance is used instead.`);
    }
    return spelling;
  };
  const encodeWith = (measure: Measure, text: string): unknown => {
    let cache = forms.get(measure);
    if (!cache) forms.set(measure, (cache = new Map()));
    if (cache.has(text)) return cache.get(text);
    const form = measure.encode(text);
    if (cache.size > 20000) cache.clear();
    cache.set(text, form);
    return form;
  };

  return {
    get,
    has: (name) => find(name) !== null,
    encode: (name, text) => encodeWith(get(name), text),
    distance(name, a, b) {
      const measure = get(name);
      const x = encodeWith(measure, a);
      const y = encodeWith(measure, b);
      if (x == null || y == null) {
        const s = spelling as Measure<unknown>;
        return s.compare(encodeWith(s, a), encodeWith(s, b));
      }
      return Math.min(1, Math.max(0, (measure as Measure<unknown>).compare(x, y)));
    },
    list: () => all,
  };
}
