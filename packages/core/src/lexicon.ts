/**
 * A lexicon is a language's dictionary: the words it knows, how each is pronounced, how
 * common each is, tags such as "verb" or "particle", and groups of variant spellings. Rules
 * use it to ask questions like "is this a real word?" or "which words sound like this?".
 *
 * The sound search is hand-written, because no library compares words by pronunciation with
 * costs that a language pack defines. See DESIGN.md, Rules.
 */
import { chars } from "./text";

/** How to build a lexicon. Every field is optional. */
export interface LexiconOptions {
  /** Words and their readings. A reading is syllables joined by spaces: ["their", ["ðɛə"]]. */
  words?: Iterable<readonly [string, readonly string[]]>;
  /** Readings of single characters, most common first. Used by sound rules in languages such as Chinese. */
  readings?: Readonly<Record<string, readonly string[]>>;
  /** How often each word or character is used: a higher number is more common. */
  freq?: Readonly<Record<string, number>> | ReadonlyMap<string, number>;
  /**
   * For a text missing from `freq`, use its rarest character's count instead. Suits languages
   * such as Chinese, where an unlisted word made of common characters is still common.
   */
  freqFromCharacters?: boolean;
  /** Groups of variant spellings, such as color and colour. */
  variants?: Iterable<VariantGroup>;
  /**
   * Characters that are only different ways to write the same thing, each group as one
   * string, such as ["'’"] for straight and curly apostrophes, or ["帶带"]. Lookups treat
   * them as one, and a typo keeps the style the line already uses.
   */
  characterVariants?: readonly string[];
  /**
   * Pairs of words that often stand side by side, commonest first: [first, next, strength],
   * where strength says how much more often than chance they do, from 0 (no more) to 1. Given
   * as a function, which is only called when a rule first asks.
   */
  collocations?: () => Iterable<readonly [first: string, next: string, strength: number]>;
  /**
   * Mistakes people really make, from counts of real text: [right, wrong, count]. The right
   * form may be several words ("не знам" written as "незнам"). Rules plant them with
   * `R.misspelled`. Default: none.
   */
  misspellings?: Iterable<readonly [right: string, wrong: string, count: number]>;
  /** Words with each tag. A string lists single characters; an array lists words. */
  tags?: Readonly<Record<string, string | readonly string[]>>;
  /** How easily two syllables are confused, from 0 (the same) to 1 (nothing alike). */
  soundCost?: (a: string, b: string) => number;
  /** Groups words so sound searches stay fast. Needed with soundCost. */
  soundIndex?: SoundIndex;
}

/**
 * Forms of one word that are all accepted spellings. `speech` says whether they sound the
 * same ("same": color and colour) or are different ways of saying it ("different": learned
 * and learnt). See DESIGN.md, Standards.
 */
export interface VariantGroup {
  forms: readonly string[];
  speech: "same" | "different";
}

/** Groups words by sound, so a search only looks at groups that could be close. */
export interface SoundIndex {
  /** The group a word belongs to, from its syllables. */
  key(syllables: readonly string[]): string;
  /** The groups worth searching for a query, given each syllable's possible readings. */
  nearby(options: readonly (readonly string[])[]): string[];
}

/** A word that sounds like a query, with its average confusion cost per syllable. */
export interface SoundMatch {
  term: string;
  syllables: readonly string[];
  distance: number;
}

/** A word that often stands beside another, with how strongly, from 0 to 1. */
export interface Collocate {
  word: string;
  strength: number;
}

/** A way people really misspell a text, with how often it was counted. */
export interface Misspelling {
  text: string;
  count: number;
}

export interface Lexicon {
  /** True when the dictionary knows this word. */
  has(term: string): boolean;
  /** Every word with its readings. */
  words(): IterableIterator<[string, string[][]]>;
  tagsOf(term: string): ReadonlySet<string>;
  hasTag(term: string, tag: string): boolean;
  withTag(tag: string): ReadonlySet<string>;
  addTag(term: string, tag: string): void;
  /** A character's readings, most common first. */
  readingsOf(ch: string): readonly string[];
  /**
   * How common a text is: its count in `freq`, or 0 when unknown. With `freqFromCharacters`,
   * an unlisted text gets its rarest character's count.
   */
  freq(text: string): number;
  /** Every listed word or character with its count. */
  frequencies(): ReadonlyMap<string, number>;
  /** The variant groups a form belongs to; none for most words. */
  variantsOf(form: string): readonly VariantGroup[];
  /** A text with each character variant written as the first of its group, for comparing. */
  fold(text: string): string;
  /** The group of character variants a character belongs to, or "" when none. */
  characterVariantsOf(ch: string): string;
  /** Other characters whose main reading matches this one's. */
  sameSound(ch: string): string[];
  /** How strongly two words go together, in this order: from 0, not at all, to 1. */
  collocation(first: string, next: string): number;
  /** The words that often come right before or right after a word, commonest first. */
  collocates(word: string, side: "before" | "after"): readonly Collocate[];
  /**
   * The words used in the same places as a word, most alike first, with how alike from 0 to 1:
   * they go with the same words before them and after them, as 有 and 冇 do.
   */
  usedLike(word: string): readonly Collocate[];
  /** The ways people really misspell a text, commonest first; none for most. */
  misspellingsOf(text: string): readonly Misspelling[];
  /**
   * Words that sound like a run of syllables, closest first. `options` lists the possible
   * readings of each syllable, e.g. [["lou6"], ["zou6", "zou2"]]. `maxDistance` is for all of
   * them on average, and `maxSyllable` for each, so one that sounds unlike is not made up for.
   */
  soundsLike(
    options: readonly (readonly string[])[],
    search?: { maxDistance?: number; maxSyllable?: number; exclude?: string | null },
  ): SoundMatch[];
}

const NONE: ReadonlySet<string> = new Set();

interface IndexedWord {
  term: string;
  syllables: string[];
  ids: Int32Array;
  order: number;
}
interface SoundGroup {
  /** All of one length. */
  words: IndexedWord[];
  /** Every word's syllables, one word after another, which is much quicker to read through. */
  ids: Int32Array;
  runs: { first: number; from: number; to: number }[];
}
interface CostRow {
  syllable: string;
  costs: Float64Array;
}

/** Build a lexicon. */
export function createLexicon(options: LexiconOptions = {}): Lexicon {
  // Character variants: every key is stored, and every lookup made, in folded form.
  const groupOfChar = new Map<string, string>();
  for (const group of options.characterVariants ?? [])
    for (const ch of chars(group)) groupOfChar.set(ch, group);
  // Only characters that are not the first of their group change, so most texts are
  // returned as they are after one quick test.
  const others = [...groupOfChar].filter(([ch, group]) => chars(group)[0] !== ch);
  const firstOf = new Map(others.map(([ch, group]) => [ch, chars(group)[0]!]));
  const anyOther = new RegExp(
    `[${others.map(([ch]) => ch.replace(/[\\\]^-]/g, "\\$&")).join("")}]`,
    "u",
  );
  const fold = others.length
    ? (text: string) =>
        anyOther.test(text)
          ? chars(text)
              .map((ch) => firstOf.get(ch) ?? ch)
              .join("")
          : text
    : (text: string) => text;

  const words = new Map<string, string[][]>();
  for (const [term, readings] of options.words ?? [])
    words.set(
      fold(term),
      readings.map((r) => r.split(" ")),
    );
  const charReadings = options.readings ?? {};
  const given: Iterable<[string, number]> =
    options.freq instanceof Map
      ? options.freq
      : Object.entries((options.freq as Record<string, number> | undefined) ?? {});
  // Forms that fold together (啦 and 喇) are one word, so their counts add up.
  const folded = new Map<string, number>();
  if (groupOfChar.size || !(options.freq instanceof Map))
    for (const [term, n] of given) folded.set(fold(term), (folded.get(fold(term)) ?? 0) + n);
  const counts: ReadonlyMap<string, number> =
    groupOfChar.size || !(options.freq instanceof Map) ? folded : options.freq;

  const groupsByForm = new Map<string, VariantGroup[]>();
  for (const raw of options.variants ?? []) {
    const group = { ...raw, forms: raw.forms.map(fold) };
    for (const form of group.forms) {
      const list = groupsByForm.get(form);
      if (list) list.push(group);
      else groupsByForm.set(form, [group]);
    }
  }

  const misspellings = new Map<string, Misspelling[]>();
  for (const [right, wrong, count] of options.misspellings ?? []) {
    const list = misspellings.get(fold(right));
    if (list) list.push({ text: wrong, count });
    else misspellings.set(fold(right), [{ text: wrong, count }]);
  }
  for (const list of misspellings.values()) list.sort((a, b) => b.count - a.count);

  const tagsByTerm = new Map<string, Set<string>>();
  const termsByTag = new Map<string, Set<string>>();
  function addTag(raw: string, tag: string) {
    const term = fold(raw);
    let tags = tagsByTerm.get(term);
    if (!tags) tagsByTerm.set(term, (tags = new Set()));
    tags.add(tag);
    let terms = termsByTag.get(tag);
    if (!terms) termsByTag.set(tag, (terms = new Set()));
    terms.add(term);
  }
  for (const [tag, terms] of Object.entries(options.tags ?? {})) {
    for (const term of typeof terms === "string" ? chars(terms) : terms) addTag(term, tag);
  }

  // Built on first use: characters grouped by their main reading. Words grouped by sound are
  // built with the dictionary (below), so the first game after loading builds quickly.
  let byMainReading: Map<string, string[]> | null = null;
  let soundGroups: Map<string, SoundGroup> | null = null;

  // Built on first use too: each word's neighbors, by the side they stand on.
  type Neighbors = Map<string, Map<string, number>>;
  let neighbors: { before: Neighbors; after: Neighbors } | null = null;
  const lists = new Map<string, readonly Collocate[]>();
  function pairs() {
    if (neighbors) return neighbors;
    neighbors = { before: new Map(), after: new Map() };
    const add = (side: Neighbors, word: string, other: string, strength: number) => {
      const own = side.get(word);
      if (!own) side.set(word, new Map([[other, strength]]));
      // Pairs that fold together are one pair, as strong as the stronger.
      else own.set(other, Math.max(strength, own.get(other) ?? 0));
    };
    for (const [first, next, strength] of options.collocations?.() ?? []) {
      add(neighbors.after, fold(first), fold(next), strength);
      add(neighbors.before, fold(next), fold(first), strength);
    }
    return neighbors;
  }

  const alike = new Map<string, readonly Collocate[]>();
  const sizes = new Map<ReadonlyMap<string, number>, number>();
  /** The length of a word's list of strengths, as a vector. */
  const sizeOf = (list: ReadonlyMap<string, number>) => {
    let size = sizes.get(list);
    if (size === undefined) {
      size = 0;
      for (const s of list.values()) size += s * s;
      sizes.set(list, (size = Math.sqrt(size)));
    }
    return size;
  };
  /** Words that share neighbors with this one on both sides, by how much of them they share. */
  function usedLike(word: string): readonly Collocate[] {
    const { before, after } = pairs();
    const [ownBefore, ownAfter] = [before.get(word), after.get(word)];
    if (!ownBefore || !ownAfter) return [];
    // How much each other word shares on one side: the cosine of the two lists of strengths.
    const shared = new Map<string, number>();
    for (const [neighbor, strength] of ownBefore)
      for (const [other, theirs] of after.get(neighbor)!)
        shared.set(other, (shared.get(other) ?? 0) + strength * theirs);
    shared.delete(word);
    const out: Collocate[] = [];
    for (const [other, sum] of shared) {
      const theirs = after.get(other);
      if (!theirs) continue;
      let onAfter = 0;
      const [few, many] = theirs.size < ownAfter.size ? [theirs, ownAfter] : [ownAfter, theirs];
      for (const [neighbor, strength] of few) onAfter += strength * (many.get(neighbor) ?? 0);
      if (!onAfter) continue;
      const onBefore = sum / (sizeOf(ownBefore) * sizeOf(before.get(other)!));
      const strength = Math.sqrt((onBefore * onAfter) / (sizeOf(ownAfter) * sizeOf(theirs)));
      out.push({ word: other, strength });
    }
    return out.sort((a, b) => b.strength - a.strength);
  }

  // Sound search. Every syllable gets a number, and each word keeps its syllables as numbers.
  // Each query syllable keeps a row of its confusion costs against other syllables, filled in
  // as needed, so comparing a word is a few lookups. Recent searches are remembered. This
  // made searches about ten times faster in the prototype, fast enough for phones.
  const recent = new Map<string, SoundMatch[]>();
  const syllableIds = new Map<string, number>();
  const syllableNames: string[] = [];
  const costRows = new Map<string, CostRow>();

  function indexSounds(index: SoundIndex): Map<string, SoundGroup> {
    const building = new Map<string, IndexedWord[]>();
    for (const [term, list] of words) {
      for (const syl of list) {
        const ids = Int32Array.from(syl, (s) => {
          let id = syllableIds.get(s);
          if (id === undefined) {
            id = syllableNames.length;
            syllableIds.set(s, id);
            syllableNames.push(s);
          }
          return id;
        });
        const name = `${syl.length} ${index.key(syl)}`;
        let group = building.get(name);
        if (!group) building.set(name, (group = []));
        group.push({ term, syllables: syl, ids, order: group.length });
      }
    }
    // Within each group, words that start with the same syllable sit together, so a search
    // can skip all of them at once when that first syllable is too far off.
    const groups = new Map<string, SoundGroup>();
    for (const [name, list] of building) {
      list.sort((a, b) => a.ids[0]! - b.ids[0]! || a.order - b.order);
      const runs: SoundGroup["runs"] = [];
      for (let i = 0; i < list.length; i++) {
        const first = list[i]!.ids[0]!;
        if (!i || first !== list[i - 1]!.ids[0]) runs.push({ first, from: i, to: i + 1 });
        else runs[runs.length - 1]!.to = i + 1;
      }
      const length = list[0]!.ids.length;
      const ids = new Int32Array(list.length * length);
      list.forEach((word, i) => ids.set(word.ids, i * length));
      groups.set(name, { words: list, ids, runs });
    }
    return groups;
  }

  function costRow(syllable: string): CostRow {
    let row = costRows.get(syllable);
    if (!row || row.costs.length < syllableNames.length) {
      row = { syllable, costs: new Float64Array(syllableNames.length).fill(-1) };
      costRows.set(syllable, row);
    }
    return row;
  }

  function search(
    query: readonly (readonly string[])[],
    maxDistance: number,
    maxSyllable: number,
    soundCost: (a: string, b: string) => number,
    index: SoundIndex,
  ): SoundMatch[] {
    soundGroups ??= indexSounds(index);
    const n = query.length;
    const rows = query.map((opts) => opts.map(costRow));
    const cost = (row: CostRow, id: number) => {
      let c = row.costs[id]!;
      if (c < 0) c = row.costs[id] = soundCost(row.syllable, syllableNames[id]!);
      return c;
    };
    // For each position, the cheapest of that syllable's possible readings counts.
    const best = (k: number, id: number) => {
      const options = rows[k]!;
      let c = cost(options[0]!, id);
      for (let r = 1; r < options.length; r++) {
        const other = cost(options[r]!, id);
        if (other < c) c = other;
      }
      return c;
    };
    const limit = maxDistance * n;
    const found: (SoundMatch & { searched: number; order: number })[] = [];
    const names = index.nearby(query);
    for (let searched = 0; searched < names.length; searched++) {
      const group = soundGroups.get(`${n} ${names[searched]!}`);
      if (!group) continue;
      for (const run of group.runs) {
        const first = best(0, run.first);
        if (first > limit || first > maxSyllable) continue;
        for (let w = run.from; w < run.to; w++) {
          let total = first;
          for (let k = 1; k < n && total <= limit; k++) {
            const next = best(k, group.ids[w * n + k]!);
            total += next > maxSyllable ? Infinity : next;
          }
          const distance = total / n;
          if (distance <= maxDistance) {
            const word = group.words[w]!;
            found.push({
              term: word.term,
              syllables: word.syllables,
              distance,
              searched,
              order: word.order,
            });
          }
        }
      }
    }
    // Closest first; ties keep the order the groups were searched, then dictionary order.
    found.sort((a, b) => a.distance - b.distance || a.searched - b.searched || a.order - b.order);
    return found.map(({ term, syllables, distance }) => ({ term, syllables, distance }));
  }

  if (options.soundCost && options.soundIndex) soundGroups = indexSounds(options.soundIndex);

  return {
    has: (term) => words.has(fold(term)),
    words: () => words.entries(),
    tagsOf: (term) => tagsByTerm.get(fold(term)) ?? NONE,
    hasTag: (term, tag) => !!tagsByTerm.get(fold(term))?.has(tag),
    withTag: (tag) => termsByTag.get(tag) ?? NONE,
    addTag,
    readingsOf: (ch) => charReadings[ch] ?? [],

    fold,
    characterVariantsOf: (ch) => groupOfChar.get(ch) ?? "",

    freq(raw) {
      const text = fold(raw);
      const own = counts.get(text);
      if (own !== undefined) return own;
      if (!options.freqFromCharacters) return 0;
      const list = chars(text);
      if (list.length < 2) return 0;
      return Math.min(...list.map((c) => counts.get(c) ?? 0));
    },

    frequencies: () => counts,
    variantsOf: (form) => groupsByForm.get(fold(form)) ?? [],

    sameSound(ch) {
      if (!byMainReading) {
        byMainReading = new Map();
        for (const [c, list] of Object.entries(charReadings)) {
          const main = list[0];
          if (!main) continue;
          const same = byMainReading.get(main);
          if (same) same.push(c);
          else byMainReading.set(main, [c]);
        }
      }
      const main = charReadings[ch]?.[0];
      return main ? (byMainReading.get(main) ?? []).filter((o) => o !== ch) : [];
    },

    collocation: (first, next) => pairs().after.get(fold(first))?.get(fold(next)) ?? 0,

    collocates(raw, side) {
      const word = fold(raw);
      const key = `${side} ${word}`;
      let list = lists.get(key);
      if (!list) {
        const found = pairs()[side].get(word) ?? [];
        list = Array.from(found, ([other, strength]) => ({ word: other, strength }));
        lists.set(key, list);
      }
      return list;
    },

    usedLike(raw) {
      const word = fold(raw);
      let list = alike.get(word);
      if (!list) alike.set(word, (list = usedLike(word)));
      return list;
    },

    misspellingsOf: (text) => misspellings.get(fold(text)) ?? [],

    soundsLike(query, { maxDistance = 0.25, maxSyllable = 1, exclude = null } = {}) {
      const { soundCost, soundIndex } = options;
      if (!soundCost || !soundIndex || !query.length) return [];
      const key = `${JSON.stringify(query)}|${maxDistance}|${maxSyllable}`;
      let found = recent.get(key);
      if (!found) {
        found = search(query, maxDistance, maxSyllable, soundCost, soundIndex);
        if (recent.size > 5000) recent.delete(recent.keys().next().value!);
        recent.set(key, found);
      }
      return found.filter((w) => w.term !== exclude);
    },
  };
}
