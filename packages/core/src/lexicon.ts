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
  /** Other characters whose main reading matches this one's. */
  sameSound(ch: string): string[];
  /**
   * Words that sound like a run of syllables, closest first. `options` lists the possible
   * readings of each syllable, e.g. [["lou6"], ["zou6", "zou2"]].
   */
  soundsLike(
    options: readonly (readonly string[])[],
    search?: { maxDistance?: number; exclude?: string | null },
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
  words: IndexedWord[];
  runs: { first: number; from: number; to: number }[];
}
interface CostRow {
  syllable: string;
  costs: Float64Array;
}

/** Build a lexicon. */
export function createLexicon(options: LexiconOptions = {}): Lexicon {
  const words = new Map<string, string[][]>();
  for (const [term, readings] of options.words ?? [])
    words.set(
      term,
      readings.map((r) => r.split(" ")),
    );
  const charReadings = options.readings ?? {};
  const counts: ReadonlyMap<string, number> =
    options.freq instanceof Map
      ? options.freq
      : new Map(Object.entries((options.freq as Record<string, number> | undefined) ?? {}));

  const groupsByForm = new Map<string, VariantGroup[]>();
  for (const group of options.variants ?? []) {
    for (const form of group.forms) {
      const list = groupsByForm.get(form);
      if (list) list.push(group);
      else groupsByForm.set(form, [group]);
    }
  }

  const tagsByTerm = new Map<string, Set<string>>();
  const termsByTag = new Map<string, Set<string>>();
  function addTag(term: string, tag: string) {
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

  // Built on first use: characters grouped by their main reading, and words by sound group.
  let byMainReading: Map<string, string[]> | null = null;
  let soundGroups: Map<string, SoundGroup> | null = null;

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
        const name = index.key(syl);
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
      groups.set(name, { words: list, runs });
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
      for (let r = 1; r < options.length; r++) c = Math.min(c, cost(options[r]!, id));
      return c;
    };
    const limit = maxDistance * n;
    const found: (SoundMatch & { searched: number; order: number })[] = [];
    const names = index.nearby(query);
    for (let searched = 0; searched < names.length; searched++) {
      const group = soundGroups.get(names[searched]!);
      if (!group) continue;
      for (const run of group.runs) {
        const first = best(0, run.first);
        if (first > limit) continue;
        for (let w = run.from; w < run.to; w++) {
          const word = group.words[w]!;
          if (word.ids.length !== n) continue;
          let total = first;
          for (let k = 1; k < n && total <= limit; k++) total += best(k, word.ids[k]!);
          const distance = total / n;
          if (distance <= maxDistance)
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
    // Closest first; ties keep the order the groups were searched, then dictionary order.
    found.sort((a, b) => a.distance - b.distance || a.searched - b.searched || a.order - b.order);
    return found.map(({ term, syllables, distance }) => ({ term, syllables, distance }));
  }

  return {
    has: (term) => words.has(term),
    words: () => words.entries(),
    tagsOf: (term) => tagsByTerm.get(term) ?? NONE,
    hasTag: (term, tag) => !!tagsByTerm.get(term)?.has(tag),
    withTag: (tag) => termsByTag.get(tag) ?? NONE,
    addTag,
    readingsOf: (ch) => charReadings[ch] ?? [],

    freq(text) {
      const own = counts.get(text);
      if (own !== undefined) return own;
      if (!options.freqFromCharacters) return 0;
      const list = chars(text);
      if (list.length < 2) return 0;
      return Math.min(...list.map((c) => counts.get(c) ?? 0));
    },

    frequencies: () => counts,
    variantsOf: (form) => groupsByForm.get(form) ?? [],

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

    soundsLike(query, { maxDistance = 0.25, exclude = null } = {}) {
      const { soundCost, soundIndex } = options;
      if (!soundCost || !soundIndex || !query.length) return [];
      const key = JSON.stringify(query) + "|" + maxDistance;
      let found = recent.get(key);
      if (!found) {
        found = search(query, maxDistance, soundCost, soundIndex);
        if (recent.size > 5000) recent.delete(recent.keys().next().value!);
        recent.set(key, found);
      }
      return found.filter((w) => w.term !== exclude);
    },
  };
}
