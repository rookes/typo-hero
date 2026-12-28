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

/**
 * A way of writing the language other than the one its dictionary uses, such as Simplified
 * Chinese for a dictionary in Traditional characters. Lines in another script are read
 * through it, so rules and the dictionary only ever see the dictionary's script, and every
 * typo is written back in the line's own script.
 */
export interface Script {
  /** A short id, such as "hans". Standards name the scripts they accept by these ids. */
  id: string;
  /** The name shown to players, such as "Simplified". */
  name: string;
  /**
   * How surely a text is written in this script, from 0 to 1: such as the share of its
   * telling characters that belong to this script. A track takes the script with the
   * highest share, if it is at least a half.
   */
  share(text: string): number;
  /** The text written the dictionary's way. */
  toLexicon(text: string): string;
  /** A text written the dictionary's way, written this script's way. */
  fromLexicon(text: string): string;
  /**
   * Single characters of the dictionary's script, each with the form of it that people write
   * in this one, such as 來 with 来. A rule can then plant a character from the wrong script
   * (see `R.otherScript`). Default: none.
   */
  forms?: ReadonlyMap<string, string>;
}

/** One way a word is read, and what it means read that way. */
export interface GlossReading {
  /** How it is read, spelled out, such as "hang4". */
  reading: string;
  /** What it means, commonest first, each with what kind of word it is, such as "v.", if known. */
  senses: readonly { kind: string; text: string }[];
}

/** A word looked up where it stands in a text. Its range counts the text's characters. */
export interface Gloss extends Piece {
  /** How it is read there, or null when that is not known. */
  reading: string | null;
  /** Each way it can be read, that one first. None when the dictionary does not have it. */
  readings: readonly GlossReading[];
}

/** A dictionary for players, who can look up a word they do not know. */
export interface Glossary {
  /** Whose dictionary it is, to give credit, such as "words.hk". */
  source: string;
  /** The word at one of a text's characters, or null where there is none, as on a comma. */
  lookUp(text: string, at: number): Gloss | null;
}

/** A language. Create one with `defineLanguage`. */
export interface Language {
  apiVersion: 3;
  /** A short id, such as "english". Standards name the language by this id. */
  id: string;
  /** The name shown to players, such as "English". */
  name: string;
  /** The language as a BCP 47 code, such as "en" or "yue". */
  code: string;
  /**
   * How to split a line into words, given the loaded dictionary. Default: the built-in word
   * segmenter for the code. For text without spaces, `(text, lexicon) =>
   * longestMatch(lexicon)(text)` takes the longest dictionary word at each character.
   */
  segment?: (text: string, lexicon: Lexicon) => Piece[];
  /**
   * Where the words a player taps and sees move as one begin and end: between spaces (the
   * default), or as `segment` finds them, for languages written without spaces. Proof counts
   * marks by the word for the first, and by the character for the second (see `markUnitOf`).
   */
  wordBreaks?: "spaces" | "segmenter";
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
  /** The id of the script the dictionary is written in, such as "hant". Default "". */
  script?: string;
  /**
   * Load the other scripts the language may be written in (see `Script`). Called once, after
   * the dictionary has loaded, so a script can use it to choose between conversions.
   */
  loadScripts?: (lexicon: Lexicon) => Promise<Script[]> | Script[];
  /** Load the dictionary. Called once, when a session is first built. */
  loadLexicon?: () => Promise<Lexicon>;
  /**
   * Load the language's own measures, once the dictionary has loaded. The core always adds a
   * spelling measure (edit distance) and a rarity measure; a measure here with the same role
   * replaces the built-in one.
   */
  loadMeasures?: (lexicon: Lexicon) => Promise<Measure[]> | Measure[];
  /**
   * Load a dictionary that tells players how a word is read and what it means. It only loads once
   * a player first looks a word up, so it may be large. Without it, games offer no such button.
   * Texts reach it in the dictionary's script.
   */
  loadGlossary?: (lexicon: Lexicon) => Promise<Glossary> | Glossary;
}
