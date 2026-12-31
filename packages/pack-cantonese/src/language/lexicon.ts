/**
 * The Cantonese dictionary. Rules use it to ask "is this a word?", "how common is it?",
 * "how is it read?" and "is this another accepted form?". The data (data/lexicon.json,
 * built by scripts/build-data.ts) comes from words.hk and rime-cantonese, with how common
 * each word is counted from the CantoCaptions subtitles. Which words are said side by side, and
 * which are used alike (data/collocations.json), is counted there too. It loads only when a session is first built.
 */
import {
  chars,
  type Collocations,
  createLexicon,
  type Lexicon,
  type VariantGroup,
} from "@typo-hero/core";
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

/** How words are used, as scripts/build-data.ts writes it. An empty word is the edge of a phrase. */
export interface CollocationData {
  /** One word a line, with how often it is said before another word, and after one. */
  words: string;
  /** One word a line, then each word that follows it with how often: "係<tab>因為40 咪53". */
  pairs: string;
  /** One word a line, then those used most like it, with how alike in hundredths. */
  alike: string;
  /** The small words, said over and over in nearly every show, commonest first. */
  small: string;
}

/** The tag of the small words that hold speech together, such as 嘅, 就 and 佢哋. */
export const SMALL_WORD = "small-word";

/** The counts in the file, as the lexicon takes them. */
export function readCollocations(data: CollocationData): Collocations {
  function* lists(text: string): Iterable<[string, string, number]> {
    for (const line of text.split("\n")) {
      const [word, list = ""] = line.split("\t") as [string, string?];
      for (const item of list.split(" ")) {
        const digits = /\d+$/.exec(item)!;
        yield [word, item.slice(0, digits.index), Number(digits[0])];
      }
    }
  }
  const words = data.words.split("\n").map((line) => line.split("\t"));
  return {
    words: words.map(([word, first, next]) => [word!, Number(first), Number(next)] as const),
    pairs: lists(data.pairs),
    alike: Array.from(lists(data.alike), ([word, other, n]) => [word, other, n / 100] as const),
  };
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
    tags: {
      ...Object.fromEntries(
        Object.entries(data.tags).map(([tag, list]) => [tag, list.split("\n")]),
      ),
      ...(collocations && { [SMALL_WORD]: collocations.small.split(" ") }),
    },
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
