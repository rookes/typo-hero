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
   * What people say beside what, counted in real text, so that rules can tell how naturally a line
   * reads (see `Lexicon.collocation`). Given as a function, which is only called when a rule
   * first asks.
   */
  collocations?: () => Collocations;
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
 * How words are used, as counts of real text. The empty string stands for the edge of a phrase: its
 * start as a first word, and its end as a next one. "*" stands for all the words too rare to count
 * on their own, such as names, so that they have a say too.
 */
export interface Collocations {
  /** How often each word is said before another word or an edge, and how often after one. */
  words: Iterable<readonly [word: string, asFirst: number, asNext: number]>;
  /** How often two words are said side by side, commonest first. Rare pairs may be left out. */
  pairs: Iterable<readonly [first: string, next: string, count: number]>;
  /**
   * The words used most like each word, with how alike from 0 to 1. They speak for it in pairs
   * that were seldom or never counted.
   */
  alike?: Iterable<readonly [word: string, other: string, strength: number]>;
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

/** A word used in the same places as another, with how much alike, from 0 to 1. */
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
  /** A dictionary word's own readings, each a syllable a character; none for other texts. */
  wordReadings(term: string): readonly (readonly string[])[];
  /** Every word with its readings. */
  words(): IterableIterator<[string, string[][]]>;
  tagsOf(term: string): ReadonlySet<string>;
  hasTag(term: string, tag: string): boolean;
  /** The words with a tag, each as it was given. */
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
  /**
   * How often a word is said in the text its `collocations` were counted in, or 0. Here and in the
   * answers below, forms that fold together (咁 and 噉) are counted apart, and given as they were
   * written. A form that was not counted goes by the commonest one that was.
   */
  timesSaid(word: string): number;
  /** Every word its `collocations` counted. */
  wordsSaid(): readonly string[];
  /**
   * How naturally one word follows another, from 0 (nobody says it) to 1: 0.5 when they stand side
   * by side as often as chance would have it. The empty string is the edge of a phrase. For a pair
   * seldom counted, the words used most like the two speak for them. A word that was not counted is
   * taken for any rare one. 0 when nothing was counted.
   */
  collocation(first: string, next: string): number;
  /** The words that often come right before or right after a word, commonest first. */
  collocates(word: string, side: "before" | "after"): readonly string[];
  /** The words used in the same places as a word, most alike first, as 有 and 冇 are. */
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
  ids: number[];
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
    terms.add(raw);
  }
  for (const [tag, terms] of Object.entries(options.tags ?? {})) {
    for (const term of typeof terms === "string" ? chars(terms) : terms) addTag(term, tag);
  }

  // Built on first use: characters grouped by their main reading. Words grouped by sound, and how
  // words are used, are built with the dictionary, so the first game after loading builds quickly.
  let byMainReading: Map<string, string[]> | null = null;
  let soundGroups: Map<string, SoundGroup> | null = null;

  const usage = readUsage(options.collocations?.(), fold);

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
        const ids = new Array<number>(syl.length);
        for (let k = 0; k < syl.length; k++) {
          let id = syllableIds.get(syl[k]!);
          if (id === undefined) {
            id = syllableNames.push(syl[k]!) - 1;
            syllableIds.set(syl[k]!, id);
          }
          ids[k] = id;
        }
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
    wordReadings: (term) => words.get(fold(term)) ?? [],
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

    timesSaid: (word) => usage.timesSaid(word),
    collocation: (first, next) => usage.collocation(first, next),
    wordsSaid: () => usage.wordsSaid,
    collocates: (word, side) => usage.collocates(word, side),
    usedLike: (word) => usage.usedLike(word),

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

/**
 * How much the words used alike say about a pair, as if it had been counted this many more times.
 * Chosen on shows left out of the counts: see DESIGN.md, Rules.
 */
const FROM_ALIKE = 3;

/** Any word too rare to be counted on its own (see `Collocations`). */
const RARE = "*";

/** Answers questions about how words are used, from counts. */
function readUsage(counted: Collocations | undefined, fold: (text: string) => string) {
  // Words go by number here, as a game asks about tens of thousands of pairs.
  const names: string[] = [];
  const ids = new Map<string, number>();
  const first: number[] = [];
  const next: number[] = [];
  const idOf = (word: string): number => {
    const known = ids.get(word);
    if (known !== undefined) return known;
    ids.set(word, names.length);
    first.push(0);
    next.push(0);
    return names.push(word) - 1;
  };
  let total = 0;
  for (const [word, asFirst, asNext] of counted?.words ?? []) {
    const id = idOf(word);
    first[id]! += asFirst;
    next[id]! += asNext;
    total += asFirst;
  }
  const countedWords = names.length;
  const alike: { id: number; strength: number }[][] = [];
  for (const [word, other, strength] of counted?.alike ?? []) {
    const [own, id] = [idOf(word), idOf(other)];
    const list = (alike[own] ??= []);
    if (id !== own) list.push({ id, strength });
  }
  for (const list of alike) list?.sort((a, b) => b.strength - a.strength);
  const pairs = Array.from(counted?.pairs ?? [], ([a, b, n]) => [idOf(a), idOf(b), n] as const);
  const size = names.length;
  const seen = new Map<number, number>();
  const after: number[][] = [];
  const before: number[][] = [];
  for (const [a, b, n] of pairs) {
    seen.set(a * size + b, n);
    (after[a] ??= []).push(b);
    (before[b] ??= []).push(a);
  }

  /** What the words used like each one count for by chance, on each side: found once for a word. */
  const besideAlike = (counts: number[]) =>
    names.map((_, id) =>
      (alike[id] ?? []).reduce((sum, other) => sum + other.strength * counts[other.id]!, 0),
    );
  const [firstAlike, nextAlike] = [besideAlike(first), besideAlike(next)];
  const rare = ids.get(RARE) ?? -1;

  function measure(a: number, b: number): number {
    if (a < 0 || b < 0 || !first[a] || !next[b]) return 0;
    let count = 0.5;
    for (const { id, strength } of alike[a] ?? [])
      count += strength * (seen.get(id * size + b) ?? 0);
    for (const { id, strength } of alike[b] ?? [])
      count += strength * (seen.get(a * size + id) ?? 0);
    // How often they would stand side by side by chance: the words used alike, then these two.
    const chance = 0.5 + (firstAlike[a]! * next[b] + first[a] * nextAlike[b]!) / total;
    const byChance = (first[a] * next[b]) / total;
    // How many times more often than chance, the words used alike counting for a few times more.
    const often =
      ((seen.get(a * size + b) ?? 0) + (FROM_ALIKE * count) / chance) / (byChance + FROM_ALIKE);
    return often / (1 + often);
  }

  // The commonest form counted of those that fold together, for the forms that were not.
  const commonest = new Map<string, number>();
  for (let id = 0; id < countedWords; id++) {
    const key = fold(names[id]!);
    const other = commonest.get(key);
    if (other === undefined || next[id]! > next[other]!) commonest.set(key, id);
  }
  const idFor = (word: string): number | undefined => {
    const id = ids.get(word);
    return id !== undefined && id < countedWords ? id : commonest.get(fold(word));
  };
  // Kept by the words as they are asked for: these are asked for so often that folding takes longer.
  const asked = new Map<string, number>();
  const countedId = (word: string): number => {
    let id = asked.get(word);
    if (id === undefined) {
      id = idFor(word) ?? rare;
      asked.set(word, id);
    }
    return id;
  };
  const measured = new Map<number, number>();
  const collocation = (one: string, other: string) => {
    const [a, b] = [countedId(one), countedId(other)];
    const pair = a * size + b;
    let value = measured.get(pair);
    if (value === undefined) measured.set(pair, (value = measure(a, b)));
    return value;
  };
  const timesSaid = (word: string) => {
    const id = idFor(word);
    return id === undefined ? 0 : next[id]!;
  };
  const similar = alike.map((list) =>
    list.map(({ id, strength }): Collocate => ({ word: names[id]!, strength })),
  );
  const named = (list: number[] | undefined) =>
    (list ?? []).map((id) => names[id]!).filter((word) => word !== "" && word !== RARE);
  const lists = { before: new Map<string, string[]>(), after: new Map<string, string[]>() };
  return {
    timesSaid,
    wordsSaid: names.slice(0, countedWords).filter((word) => word !== "" && word !== RARE),
    collocation,
    usedLike: (word: string): readonly Collocate[] => similar[idFor(word) ?? -1] ?? [],
    collocates(word: string, on: "before" | "after"): readonly string[] {
      let list = lists[on].get(word);
      if (!list) {
        list = named((on === "after" ? after : before)[idFor(word) ?? -1]);
        lists[on].set(word, list);
      }
      return list;
    },
  };
}
