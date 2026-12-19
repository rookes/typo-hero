/**
 * The game pack interface: the third layer of a language pack. It chooses which mistakes to
 * plant and how hard each one is, using the language's dictionary and measures.
 * See docs/write-a-language-pack.md for a guide.
 */
import type { Change } from "../edits";
import type { Lexicon } from "../lexicon";
import type { Rng } from "../random";
import type { Cue } from "../subtitles";
import type { Language } from "./language";
import type { Measures } from "./measure";
import type { StandardView } from "./standard";

/** A player-facing group of typos, such as "Spelling" or "Dropped word". */
export interface Kind {
  id: string;
  label: string;
  /**
   * Parts that add up to a rating from 1 (obvious) to 5 (subtle) for every typo of this
   * kind, so the whole kind is rated one way. A rule's own `difficulty` replaces it. Default
   * 2.5.
   */
  difficulty?: DifficultyPart | DifficultyPart[];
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
  /**
   * True when a sentence starts at position i: at the line's start or after a sentence
   * break, with only spaces and other punctuation, such as quote marks, between.
   */
  sentenceStartsAt(i: number): boolean;
  /** How many letters and digits the line holds. */
  spoken: number;
}

/** What rules can use besides the line: the pack, its language, the standard and more. */
export interface RuleContext {
  pack: GamePack;
  language: Language;
  lexicon: Lexicon;
  /** The language's measures, such as ctx.measures.distance("sound", a, b). */
  measures: Measures;
  /** The chosen standard, or a default that accepts every written-only variant. */
  standard: StandardView;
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

/**
 * A difficulty part as written in a kind or rule: a number, or a function of the edit that
 * returns a number, one reason with its amount, several reasons, or null for nothing.
 */
export type DifficultyPart =
  | number
  | (((
      edit: RawEdit,
      line: LineView,
      ctx: RuleContext,
    ) => number | DifficultyAmount | readonly DifficultyAmount[] | null) & {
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
  /**
   * Parts that add up to a rating from 1 (obvious) to 5 (subtle). Leave it out to use the
   * kind's, which is usual; when given, it replaces the kind's.
   */
  difficulty?: DifficultyPart | DifficultyPart[];
  /** A custom note for the results. */
  note?: (target: Target, suggestion: Suggestion, line: LineView) => string;
  /** Lines and what they may become. The tests check that each can happen. */
  examples?: Record<string, string | string[]>;
  /** Lines it must leave alone, or lines with results it must never give. */
  never?: string[] | Record<string, string | string[]>;
}

/** A game pack. Create one with `defineGamePack`. */
export interface GamePack {
  apiVersion: 1;
  /** A short id, such as "english". */
  id: string;
  /** The name shown to players, such as "English". */
  name: string;
  /** The language whose dictionary, parser and measures the rules use. */
  language: Language;
  kinds: Kind[];
  /** The rules, in order. When two rules make the same change, the earlier one wins. */
  rules: Rule[];
  /** Difficulty parts added to every typo's own, whatever its kind. */
  adjust?: DifficultyPart[];
  /**
   * Measures the rules rely on, by id or role, such as ["sound"]. A missing one is reported
   * when a session is built, and the spelling measure stands in.
   */
  needs?: string[];
  /**
   * One short sentence per level, easiest first, on the typos it holds, such as "Clear
   * slips, like swapped or doubled letters." The setup screen shows it under the level
   * picker. Default: the app's general notes.
   */
  levelNotes?: readonly [string, string, string, string, string];
}
