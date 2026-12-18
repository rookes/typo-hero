/**
 * Measures: the built-in spelling and rarity measures, and the lookup that game packs use
 * to reach a language's measures by id or role. See DESIGN.md, Measures.
 */
import type { Segmenter } from "./api/language";
import type { Measure, Measures, SimilarWord } from "./api/measure";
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
    // A word with a capital may be a common word starting a sentence ("Will"), so the
    // commoner of the two spellings counts.
    const count = Math.max(lexicon.freq(word), lexicon.freq(word.toLowerCase()));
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
  {
    warn = consoleWarn,
    language = "this language",
    words = () => [],
  }: {
    warn?: Warn;
    language?: string;
    /** Every dictionary word, for lookups no measure can index. */
    words?: () => Iterable<string>;
  } = {},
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

  const distance = (name: string, a: string, b: string): number => {
    const measure = get(name);
    const x = encodeWith(measure, a);
    const y = encodeWith(measure, b);
    if (x == null || y == null) {
      const s = spelling as Measure<unknown>;
      return s.compare(encodeWith(s, a), encodeWith(s, b));
    }
    return Math.min(1, Math.max(0, (measure as Measure<unknown>).compare(x, y)));
  };

  return {
    get,
    has: (name) => find(name) !== null,
    encode: (name, text) => encodeWith(get(name), text),
    distance,
    similar(text, by, limit = Infinity) {
      const names = Object.keys(by);
      // Candidates from the first measure that can look words up, else every word. A text
      // that measure cannot encode has no words like it there.
      let pool: Iterable<string> | null = null;
      for (const name of names) {
        const measure = get(name) as Measure<unknown>;
        if (!measure.near) continue;
        const form = encodeWith(measure, text);
        if (form == null) return [];
        pool = measure.near(form, by[name]!);
        break;
      }
      if (!pool) {
        const key = `similar:${names.join("+")}`;
        if (!warned.has(key)) {
          warned.add(key);
          warn(`No measure among ${names.join(", ")} can look words up, so every word is checked.`);
        }
        pool = words();
      }
      const out: (SimilarWord & { total: number })[] = [];
      for (const word of new Set(pool)) {
        if (word === text) continue;
        const distances: Record<string, number> = {};
        let total = 0;
        let ok = true;
        for (const name of names) {
          const d = distance(name, text, word);
          if (d > by[name]!) {
            ok = false;
            break;
          }
          distances[name] = d;
          total += d;
        }
        if (ok) out.push({ word, distances, total });
      }
      out.sort((a, b) => a.total - b.total || (a.word < b.word ? -1 : 1));
      return out.slice(0, limit).map(({ word, distances }) => ({ word, distances }));
    },
    list: () => all,
  };
}

// ---- Indexes: fast reverse lookups for measures ---------------------------------------------

/**
 * An index that finds words with exactly the same form, such as homophones under a sound
 * measure. `key` turns a form into text; by default, JSON. Finds nothing beyond distance 0.
 */
export function exactIndex<Form>(
  entries: Iterable<readonly [word: string, form: Form]>,
  key: (form: Form) => string = (form) => JSON.stringify(form),
): (form: Form, maxDistance: number) => Iterable<string> {
  const groups = new Map<string, string[]>();
  for (const [word, form] of entries) {
    const k = key(form);
    const list = groups.get(k);
    if (list) list.push(word);
    else groups.set(k, [word]);
  }
  return (form) => groups.get(key(form)) ?? [];
}

/**
 * An index for forms that are sequences, such as characters or phonemes. It finds every
 * word within one change (one item added, dropped or replaced) of the form. It stores each
 * word under its form and under each form with one item dropped, so a lookup is a handful
 * of map reads. It is built on first use.
 */
export function oneEditIndex(
  entries: () => Iterable<readonly [word: string, form: readonly string[]]>,
): (form: readonly string[], maxDistance: number) => Iterable<string> {
  let groups: Map<string, string[]> | null = null;
  const SEP = "\u0001";
  const DROPPED = "\u0002"; // marks a key with one item dropped
  const join = (form: readonly string[]) => form.join(SEP);
  const dropOne = (form: readonly string[]) =>
    form.map((_, i) => join([...form.slice(0, i), ...form.slice(i + 1)]));
  return (form) => {
    if (!groups) {
      groups = new Map();
      const add = (k: string, word: string) => {
        const list = groups!.get(k);
        if (list) list.push(word);
        else groups!.set(k, [word]);
      };
      for (const [word, f] of entries()) {
        add(join(f), word);
        for (const k of dropOne(f)) add(k + DROPPED, word);
      }
    }
    const lookups = [
      join(form), // the same form
      join(form) + DROPPED, // one item added
      ...dropOne(form).map((k) => k + DROPPED), // one item replaced
      ...dropOne(form), // one item dropped
    ];
    const found = new Set<string>();
    for (const k of lookups) for (const w of groups.get(k) ?? []) found.add(w);
    return found;
  };
}

/**
 * Whether the forms in a group sound the same, by a sound measure: "same" when every form
 * matches the first exactly, "different" when all can be encoded but some do not, and null
 * when the measure cannot encode them all. Language builds use this to class variant groups.
 */
export function speechOf(forms: readonly string[], sound: Measure): "same" | "different" | null {
  const encoded = forms.map((f) => sound.encode(f));
  if (encoded.some((e) => e == null)) return null;
  return encoded.every((e) => sound.compare(encoded[0], e) === 0) ? "same" : "different";
}

/**
 * The part where two spellings differ, with what they share at either end removed:
 * "colour" and "color" give "u|". The pair is sorted, so the order of the words does not
 * matter.
 */
function spellingDifference(a: string, b: string): string {
  const x = chars(a.toLowerCase());
  const y = chars(b.toLowerCase());
  let head = 0;
  while (head < x.length && head < y.length && x[head] === y[head]) head++;
  let tail = 0;
  while (
    tail < x.length - head &&
    tail < y.length - head &&
    x[x.length - 1 - tail] === y[y.length - 1 - tail]
  )
    tail++;
  const parts = [x.slice(head, x.length - tail).join(""), y.slice(head, y.length - tail).join("")];
  return parts.sort().join("|");
}

/**
 * Class groups of variant spellings as sounding the same or different, by a sound measure.
 * Where the measure cannot encode every form, the difference between the spellings is
 * looked up among the pairs it could class. A difference that sounds the same at least
 * `minSeen` times, and in at least `minShare` of the pairs it appears in (such as "u|" in
 * colour and color), is taken as silent. The share allows for slips in the sound data.
 * Anything else stays unknown (null), for the caller to decide.
 */
export function classifySpeech(
  groups: readonly (readonly string[])[],
  sound: Measure,
  { minSeen = 3, minShare = 0.8 }: { minSeen?: number; minShare?: number } = {},
): ("same" | "different" | null)[] {
  const known = groups.map((g) => speechOf(g, sound));
  // Learn from every pair the measure knows, even in groups it cannot class whole.
  const seen = new Map<string, { same: number; different: number }>();
  for (const group of groups) {
    const first = sound.encode(group[0]!);
    if (first == null) continue;
    for (const other of group.slice(1)) {
      const form = sound.encode(other);
      if (form == null) continue;
      const diff = spellingDifference(group[0]!, other);
      const count = seen.get(diff) ?? { same: 0, different: 0 };
      count[sound.compare(first, form) === 0 ? "same" : "different"]++;
      seen.set(diff, count);
    }
  }
  const silent = (diff: string) => {
    const count = seen.get(diff);
    return (
      !!count && count.same >= minSeen && count.same >= minShare * (count.same + count.different)
    );
  };
  return groups.map(
    (group, i) =>
      known[i] ??
      (group.slice(1).every((other) => silent(spellingDifference(group[0]!, other)))
        ? "same"
        : null),
  );
}
