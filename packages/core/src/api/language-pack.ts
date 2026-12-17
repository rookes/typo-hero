/**
 * The language pack interface: everything the typo engine needs to know about one language.
 * See docs/write-a-language-pack.md for a guide.
 */
import type { Change } from "../edits";
import type { Lexicon } from "../lexicon";
import type { Rng } from "../random";
import type { Cue } from "../subtitles";

/** A player-facing group of typos, such as "Spelling" or "Dropped word". */
export interface Kind {
  id: string;
  label: string;
}

/** A piece of a line found by the parser: a word, a punctuation mark or another run. */
export interface Token {
  text: string;
  /** Character positions in the line, counted in code points. */
  start: number;
  end: number;
  /** Tags from the lexicon, plus "punctuation", "clause-start" and "clause-end". */
  tags: Set<string>;
}

/** Splits text into pieces. Positions count code points; spaces may be left out. */
export type Segmenter = (text: string) => Pick<Token, "text" | "start" | "end">[];

/** Statistics about the subtitles being played, for rules that adapt to the material. */
export interface Corpus {
  /** Every letter used, in order of first use. */
  letters: string[];
  /** How often each letter is used. */
  charCount: ReadonlyMap<string, number>;
}

/** A subtitle line as rules see it: its characters, its tokens and some shared helpers. */
export interface LineView {
  cue: Cue;
  text: string;
  chars: readonly string[];
  tokens: readonly Token[];
  lexicon: Lexicon;
  /** The token covering character i, or null. */
  tokenAt(i: number): Token | null;
  /** True when a clause ends just before position i: at a clause break or the line's end. */
  clauseEndsAt(i: number): boolean;
  /** True when a clause starts at position i: after a clause break or at the line's start. */
  clauseStartsAt(i: number): boolean;
  /** How many letters and digits the line holds. */
  spoken: number;
}

/** What rules can use besides the line: the pack, its lexicon, the corpus and randomness. */
export interface RuleContext {
  pack: LanguagePack;
  lexicon: Lexicon;
  corpus: Corpus;
  /** The usual reading speed for this track, in letters per second. */
  medianSpeed: number;
  rng: Rng;
}

/** A place in a line where a rule could act. A gap (for adding text) has start === end. */
export interface Target {
  start: number;
  end: number;
  text: string;
  /** The characters just before and after the target, if any. */
  before?: string | undefined;
  after?: string | undefined;
}

/** One change a rule suggests for a target. */
export interface Suggestion {
  replacement: string;
  /** A short description for the results, such as "their written as there". */
  note?: string;
  /** How likely this suggestion is, compared with the rule's others. Default 1. */
  weight?: number;
  /** Numbers that difficulty parts can use, such as a sound distance. */
  features?: Record<string, number>;
  /** Override the target's range, for changes that reach past it. */
  start?: number;
  end?: number;
}

/** A suggested typo before it is rated. */
export interface RawEdit extends Change {
  kind: string;
  rule: string;
  note: string;
  weight: number;
  features: Record<string, number>;
}

/** One reason a typo is easier or harder to spot, with how much it adds. */
export interface DifficultyAmount {
  why: string;
  amount: number;
}

/** A difficulty part as written in a rule: a number, or a function of the edit. */
export type DifficultyPart =
  | number
  | (((edit: RawEdit, line: LineView, ctx: RuleContext) => number | DifficultyAmount | null) & {
      why?: string;
    });

/** A typo ready to plant: rated from 1 (obvious) to 5 (subtle), with the reasons. */
export interface Edit extends RawEdit {
  difficulty: number;
  difficultyParts: DifficultyAmount[];
}

/**
 * One kind of mistake. Write rules with `defineRule`, which checks them and explains any
 * problem in plain words. See docs/write-a-language-pack.md.
 */
export interface Rule {
  /** A short name, unique within the pack, such as "their-there". */
  id: string;
  /** The id of the kind it belongs to. */
  kind: string;
  /** One sentence for people reading the pack. */
  about: string;
  /** The places it applies. */
  where: (line: LineView, ctx: RuleContext) => Target[];
  /** Optional extra conditions on each place. */
  when?: (target: Target, line: LineView, ctx: RuleContext) => boolean;
  /** What it changes at each place. */
  change: (target: Target, line: LineView, ctx: RuleContext) => Suggestion[];
  /** How often it is chosen compared with other rules. Default 1. */
  weight?:
    number | ((target: Target, suggestion: Suggestion, line: LineView, ctx: RuleContext) => number);
  /** Parts that add up to a rating from 1 (obvious) to 5 (subtle). Default 2.5. */
  difficulty?: DifficultyPart | DifficultyPart[];
  /** A custom note for the results. */
  note?: (target: Target, suggestion: Suggestion, line: LineView) => string;
  /** Lines and what they may become. The tests check that each can happen. */
  examples?: Record<string, string | string[]>;
  /** Lines it must leave alone, or lines with results it must never give. */
  never?: string[] | Record<string, string | string[]>;
}

/** A language pack. Create one with `definePack`. */
export interface LanguagePack {
  apiVersion: 1;
  /** A short id, such as "english". */
  id: string;
  /** The name shown to players, such as "English". */
  name: string;
  /** The language as a BCP 47 code, such as "en" or "yue". */
  language: string;
  kinds: Kind[];
  /** The rules, in order. When two rules make the same change, the earlier one wins. */
  rules: Rule[];
  /** How to split a line into words. Default: the browser's word segmenter for the language. */
  segment?: Segmenter;
  /**
   * Characters that end a clause. Default: punctuation, symbols and line breaks. Chinese
   * subtitles often use spaces as commas, so a Chinese pack would add \s.
   */
  clauseBreaks?: RegExp;
  /** Load the pack's dictionary. Called once, when a session is first built. */
  loadLexicon?: () => Promise<Lexicon>;
  /** Difficulty parts added to every rule's own. */
  adjust?: DifficultyPart[];
}
