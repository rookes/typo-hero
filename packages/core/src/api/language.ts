/**
 * The language interface: the first layer of a language pack. It holds the facts of a
 * language that typo rules build on: its dictionary, how to split a line into words, and
 * ways to measure how alike two words are. See docs/write-a-language-pack.md.
 */
import type { Lexicon } from "../lexicon";
import type { Measure } from "./measure";

/** A piece of text found by a segmenter, with its position in code points. */
export interface Piece {
  text: string;
  start: number;
  end: number;
}

/** Splits text into pieces. Positions count code points; spaces may be left out. */
export type Segmenter = (text: string) => Piece[];

/** A language. Create one with `defineLanguage`. */
export interface Language {
  apiVersion: 1;
  /** A short id, such as "english". Standards name the language by this id. */
  id: string;
  /** The name shown to players, such as "English". */
  name: string;
  /** The language as a BCP 47 code, such as "en" or "yue". */
  code: string;
  /** How to split a line into words. Default: the built-in word segmenter for the code. */
  segment?: Segmenter;
  /**
   * Characters that end a clause. Default: punctuation, symbols and line breaks. Chinese
   * subtitles often use spaces as commas, so a Chinese language would add \s.
   */
  clauseBreaks?: RegExp;
  /**
   * Characters that end a sentence. Default: . ! ? … and line breaks, and the full-width
   * 。！？ used in Chinese and Japanese.
   */
  sentenceBreaks?: RegExp;
  /**
   * Characters that join two letters into one word instead of breaking a clause. Default:
   * apostrophes and hyphens, as in "it's" and "well-known".
   */
  joiners?: RegExp;
  /** Load the dictionary. Called once, when a session is first built. */
  loadLexicon?: () => Promise<Lexicon>;
  /**
   * Load the language's own measures, once the dictionary has loaded. The core always adds a
   * spelling measure (edit distance) and a rarity measure; a measure here with the same role
   * replaces the built-in one.
   */
  loadMeasures?: (lexicon: Lexicon) => Promise<Measure[]> | Measure[];
}
