/**
 * The Cantonese dictionary. Rules use it to ask "is this a word?", "how common is it?",
 * "how is it read?" and "is this another accepted form?". The data (data/lexicon.json,
 * built by scripts/build-data.ts) comes from words.hk and rime-cantonese, with how common
 * each word is counted from the CantoCaptions subtitles. Which words often stand side by side
 * (data/collocations.json) is counted there too. It loads only when a session is first built.
 */
import { chars, createLexicon, type Lexicon, type VariantGroup } from "@typo-hero/core";
import { syllableCost, toneIndex } from "./jyutping";

/** The longest word the dictionary holds and the segmenter looks for, in characters. */
export const LONGEST_WORD = 8;

/** The dictionary file, as scripts/build-data.ts writes it. */
export interface LexiconData {
  /** One word a line: the word, its count in the corpus, then its readings. */
  words: string;
  /** One character a line: the character, its count, "w" if it is a word, then its readings. */
  chars: string;
  /** The words with each tag, one a line. */
  tags: Record<string, string>;
  /** Groups of variant forms, one a line in each. */
  variants: string[];
  /** Groups of characters that are only different ways to write the same thing. */
  characterVariants: string[];
}

/** The words that often stand side by side, as scripts/build-data.ts writes them. */
export interface CollocationData {
  /**
   * One word a line, then each word that often follows it with how strongly, in tenths:
   * "係<tab>因為4 咪5". Commonest first in both.
   */
  pairs: string;
}

/** The pairs in the file, as the lexicon takes them. */
export function* readCollocations({
  pairs,
}: CollocationData): Iterable<readonly [string, string, number]> {
  for (const line of pairs.split("\n")) {
    const [first, list = ""] = line.split("\t") as [string, string?];
    for (const item of list.split(" ")) yield [first, item.slice(0, -1), +item.slice(-1) / 10];
  }
}

/**
 * Build the dictionary from its data. A word given without readings is read with its
 * characters' first readings, which is how the data file leaves out most of them.
 */
export function createCantoneseLexicon(
  data: LexiconData,
  collocations: CollocationData | null = null,
): Lexicon {
  const readings: Record<string, string[]> = {};
  const freq = new Map<string, number>();
  const words: [string, string[]][] = [];
  for (const line of data.chars.split("\n")) {
    const [ch, count, word, ...list] = line.split("\t") as [string, string, string, ...string[]];
    readings[ch] = list;
    if (count) freq.set(ch, Number(count));
    if (word) words.push([ch, list]);
  }
  const main = (term: string) => {
    const syllables = chars(term).map((ch) => readings[ch]?.[0]);
    return syllables.every(Boolean) ? [syllables.join(" ")] : [];
  };
  for (const line of data.words.split("\n")) {
    const [term, count, ...list] = line.split("\t") as [string, string, ...string[]];
    if (count) freq.set(term, Number(count));
    words.push([term, list.length ? list : main(term)]);
  }
  // Variant forms in words.hk share their readings, so they sound the same.
  const variants: VariantGroup[] = data.variants.map((forms) => ({
    forms: forms.split("\n"),
    speech: "same",
  }));
  return createLexicon({
    words,
    readings,
    freq,
    freqFromCharacters: true,
    variants,
    characterVariants: data.characterVariants,
    tags: Object.fromEntries(
      Object.entries(data.tags).map(([tag, list]) => [tag, list.split("\n")]),
    ),
    // Read when a rule first asks, so the first game after loading builds quickly.
    ...(collocations && { collocations: () => readCollocations(collocations) }),
    soundCost: syllableCost,
    soundIndex: toneIndex,
  });
}

export async function loadCantoneseLexicon(): Promise<Lexicon> {
  const [{ default: data }, { default: collocations }] = await Promise.all([
    import("../../data/lexicon.json"),
    import("../../data/collocations.json"),
  ]);
  return createCantoneseLexicon(data as LexiconData, collocations);
}
