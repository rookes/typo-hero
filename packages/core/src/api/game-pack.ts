/**
 * The game pack interface: the third layer of a language pack. It chooses which mistakes to
 * plant and how hard each one is, using the language's dictionary and measures.
 * See docs/write-a-language-pack.md for a guide.
 */
import type { Change, Range } from "../edits";
import type { Lexicon } from "../lexicon";
import type { Rng } from "../random";
import type { Cue } from "../subtitles";
import type { FruitSet, Level } from "./fruit";
import type { Language, Script } from "./language";
import type { Measures } from "./measure";
import type { StandardView } from "./standard";

/** A player-facing group of typos, such as "Spelling" or "Dropped word". */
export interface Kind {
  id: string;
  label: string;
  /**
   * Parts that add up to a rating from 1 (obvious) to 5 (subtle) for every typo of this
   * kind, so the whole kind is rated one way: usually a starting number and some factors. A
   * rule's own `difficulty` replaces it. Default 2.5.
   */
  difficulty?: DifficultyPart | DifficultyPart[];
}

/**
 * How likely each kind is on one level, as a percentage by kind id. Percentages are shares of
 * the whole, so they need not add up to 100. A kind left out is never planted on that level.
 */
export type KindMix = Readonly<Record<string, number>>;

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
  /**
   * A word's rank among the words of these subtitles by how often each appears, 1 for the
   * commonest, ignoring case; null when the word does not appear.
   */
  wordRank(word: string): number | null;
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
  /** The other scripts the language may be written in (see `Script`). */
  scripts: readonly Script[];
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
  /**
   * Plant the replacement exactly as written. Otherwise a character with variants is written
   * as the variant the line already uses, such as a curly apostrophe in a line that has one.
   * A rule whose typo is the other variant itself, such as 說 for 説, sets this.
   */
  asWritten?: boolean;
  /**
   * The text of the line that this change relies on, such as the 太 that an added 陽 goes with.
   * No other typo in the line changes it. Default: none.
   */
  keeps?: Range;
}

/** A suggested typo before it is rated. */
export interface RawEdit extends Change {
  kind: string;
  rule: string;
  note: string;
  weight: number;
  features: Record<string, number>;
  /** From the suggestion: plant the replacement exactly as written. */
  asWritten?: boolean;
  /** From the suggestion: the text that no other typo may change. */
  keeps?: Range;
  /** From the rule: the hardest fruit it may be planted in. */
  upToLevel?: Level;
}

/** One reason a typo is easier or harder to spot, with how much it adds. */
export interface DifficultyAmount {
  why: string;
  amount: number;
}

/** The word a typo touches, before and after it, or null when it touches no word. */
export interface WordChange {
  was: string | null;
  now: string | null;
}

/** A number that tunes a factor, such as how much a real word adds, with its default and range. */
export interface FactorSetting {
  /** The default. */
  value: number;
  /** What the setting does, in one sentence. */
  about: string;
  /** The range and step that tools offer. */
  min: number;
  max: number;
  step: number;
}

/**
 * One reason a typo may be easier or harder to spot, such as "looks alike", with settings
 * that say how much it counts. Make one with `defineFactor` and use it in a `difficulty` list
 * with `R.use(factor, { setting: value })`.
 */
export interface Factor {
  /** A short name written like a variable, such as "looksAlike". */
  id: string;
  /** One sentence on what it rewards or punishes. */
  about: string;
  settings: Readonly<Record<string, FactorSetting>>;
  /**
   * A name for the number it reads, written like a variable, such as "distance". Tools show it
   * beside the number, and `formula` uses it.
   */
  reads?: string;
  /**
   * What `rate` adds, written out for people building a pack: an expression of `reads`, the
   * settings and `clamp(x, min, max)`, such as "isWord ? ifWord : ifNotAWord". Tools only show
   * it, and `rate` is what counts, so test that the two agree (see tools/formulas.test.ts).
   */
  formula?: string;
  /**
   * The number it reads from a typo, such as a distance, or null when it does not apply.
   * It must not depend on the settings, so tools can re-rate typos without reading again.
   */
  read(edit: RawEdit, line: LineView, ctx: RuleContext, word: WordChange): number | null;
  /**
   * True when `read` depends only on the word before and after the typo and the language, so
   * each result can be kept and reused for the same pair of words.
   */
  byWord?: boolean;
  /** The reasons and amounts for a number read, with these settings; null for nothing. */
  rate(
    value: number,
    settings: Readonly<Record<string, number>>,
  ): DifficultyAmount | readonly DifficultyAmount[] | null;
}

/** A factor in a `difficulty` list, with its settings. Made by `R.use`. */
export interface FactorUse {
  factor: Factor;
  settings: Readonly<Record<string, number>>;
}

/**
 * A difficulty part as written in a kind or rule: a number, a factor with its settings, or a
 * function of the edit that returns a number, one reason with its amount, several reasons,
 * or null for nothing.
 */
export type DifficultyPart =
  | number
  | FactorUse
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
  /** What each factor read from the typo, by factor id, so tools can re-rate it quickly. */
  factorValues: Record<string, number>;
  /** The other kinds whose rules make the same typo, when the pack counts them (`severalKinds`). */
  alsoMadeBy?: readonly Pick<Edit, "kind" | "rule" | "factorValues">[];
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
  /**
   * The hardest fruit its typos are planted in, as a level from 1 to 5: with 2, only the two
   * easiest hold them. It goes by the fruit of the segment or stage, however the typo itself is
   * rated, and so gives the easy fruits something of their own. A function may say so of some of
   * its typos only. Default: any fruit.
   */
  upToLevel?:
    | Level
    | ((
        target: Target,
        suggestion: Suggestion,
        line: LineView,
        ctx: RuleContext,
      ) => Level | undefined);
  /** A custom note for the results. */
  note?: (target: Target, suggestion: Suggestion, line: LineView) => string;
  /** Lines and what they may become. The tests check that each can happen. */
  examples?: Record<string, string | string[]>;
  /** Lines it must leave alone, or lines with results it must never give. */
  never?: string[] | Record<string, string | string[]>;
}

/** A game pack. Create one with `defineGamePack`. */
export interface GamePack {
  apiVersion: 3;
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
   * What each further kind adds when rules of several kinds make the same typo, such as one that
   * both sounds and looks right. It keeps its first kind, and takes the hardest of their ratings
   * to start from, unless its first rule has a `difficulty` of its own. Default: only the first kind rates it.
   */
  severalKinds?: number;
  /**
   * The pack's own factors, so tools can offer them. One with the same id as a core factor
   * takes its place.
   */
  factors?: Factor[];
  /**
   * Measures the rules rely on, by id or role, such as ["sound"]. A missing one is reported
   * when a session is built, and the spelling measure stands in.
   */
  needs?: string[];
  /**
   * For each level of rating, easiest first, how likely each kind is among the typos aimed
   * at it, such as `{ spelling: 60, dropped: 25, capitals: 15 }`. This sits on the level, not
   * on the kinds: a kind says how hard its typos are, and the level says how much of each it
   * holds. The kind of each typo is chosen by these shares, then its rating picks among that
   * kind's typos. Default: no mix, and kinds are chosen by how well their typos fit the
   * rating aimed at.
   */
  levelMix?: readonly [KindMix, KindMix, KindMix, KindMix, KindMix];
  /**
   * How hard the reading itself is: a typo is harder to find when there is more to read,
   * faster. In Rush and Clips, most of a typo's rating is its reading: how fast its
   * lines are read, and how hard the clip's words are. The player's reading speed is a
   * place on this scale too: a line that goes by faster is followed by a pause.
   * Default: typos keep their own ratings, and no line is too fast.
   */
  reading?: Reading;
  /**
   * What makes a clip's text easy or hard to read in this language, for rating clips before
   * any typo is planted (see `rateMaterial`). Each range has a default.
   */
  material?: Material;
  /**
   * How many typos fit in a line, for the modes that play a stretch of lines (Rush, Hunt,
   * Proof). Counts are letters and digits, so set them for your script: a line of
   * Chinese holds far fewer characters than a line of English. Each field has a default.
   */
  density?: Density;
  /**
   * How Proof and the daily climb fill a segment (a few lines marked together) with typos, and
   * what makes one easy or hard. Each field has a default, which suits English and Chinese.
   */
  segments?: Segments;
  /**
   * The fruit for each level of difficulty, easiest first, such as ones known where the language is
   * spoken. The last two are drawn larger. Default: `DEFAULT_FRUITS`.
   */
  fruits?: FruitSet;
}

/**
 * A number a pack may set, or a few of them, described so that tools can show and change it.
 * The core lists them all in `packSettings`.
 */
export interface PackSetting {
  /** What it does, in a sentence or two. */
  about: string;
  /** The default, or null for one that the pack must give. */
  value: number | readonly number[] | null;
  /** The range and step that tools offer. */
  min: number;
  max: number;
  step: number;
  /** What each number is, for a setting with several, such as ["easy", "hard"]. */
  names?: readonly string[];
}

/** The settings of one field of a pack, such as `density`. */
export interface PackSettings {
  /** What people call it. */
  name: string;
  about: string;
  /** Each setting, by its name in code. */
  settings: Readonly<Record<string, PackSetting>>;
}

/** How many typos fit in lines of a given size. See `GamePack.density`. */
export interface Density {
  /** About one typo per this many letters, so a long line is likelier to get one. Default 100. */
  lettersPerTypo?: number;
  /** A line needs this many letters for each typo it holds, so a short line keeps one. Default 12. */
  lettersPerExtraTypo?: number;
  /** Lines with fewer letters than this never get a typo. Default 6. */
  fewestLetters?: number;
  /** Lines with fewer letters than this are passed over when a stage needs more typos. Default 10. */
  fewestToTopUp?: number;
}

/** What Proof's segments hold, and how they are rated. See `GamePack.segments`. */
export interface Segments {
  /**
   * How much text a segment aims to hold, in typos' worth at `density.lettersPerTypo`. A scene
   * takes these sizes in an order of its own. Default [1.2, 1.5, 1.8], about four lines.
   */
  sizes?: readonly number[];
  /**
   * The ratings a game's segments are spread over, so it holds most fruits. Default [1, 4.7]: the
   * top is just inside the hardest fruit, so that about half of daily climbs have one.
   */
  ratings?: readonly [easy: number, hard: number];
  /**
   * The lowest rating a segment aims for, as this many times what reading its lines gives it (see
   * `start` and below). Plain typos do not make hard lines easy: they only look out of place.
   * Default 1.5.
   */
  lowest?: number;
  /**
   * Typos planted for each one `density.lettersPerTypo` gives, from the easiest segment to the
   * hardest. Default [2.4, 3.6].
   */
  crowd?: readonly [easy: number, hard: number];
  /** The fewest typos in a segment, where its lines have room. Default 2. */
  fewest?: number;
  /** The most typos in one line. Default 4. */
  mostInLine?: number;
  /**
   * How closely each typo keeps to the rating it should have, as a standard deviation: smaller
   * is closer (see `PickOptions.aim`). Default 0.4.
   */
  aim?: number;
  /**
   * The chance that a typo goes near another, from 0 to 1. Two never share a word, which would only
   * make both plain. Default 0.3.
   */
  beside?: number;
  /** How near that is, in characters. Default 2. */
  near?: number;
  /**
   * What a segment's rating starts from, before its parts are added. It is below 1 since nearly
   * every segment has something hard in it. Default 0.3.
   */
  start?: number;
  /**
   * The mean rating of a segment's typos that adds nothing to its own, and the one that adds
   * all of `mostTypos`. Default [1.3, 3.3].
   */
  typos?: readonly [easy: number, hard: number];
  /** The most its typos add to its rating. Default 3.5. */
  mostTypos?: number;
  /**
   * How much harder the hardest of some typos side by side is, since each hides the others.
   * Default 0.5.
   */
  mostBeside?: number;
  /** The most characters between two typos for them to be side by side. Default 1. */
  besideNear?: number;
  /**
   * The most that fast speech adds. It counts from halfway between `reading`'s speeds, up to as
   * far past the hard one, and in full only where the text adds all of `mostLength`: a few quick
   * words can be held in mind. Default 1.4.
   */
  mostSpeed?: number;
  /** What it adds that everything is said while someone else speaks. Default 1. */
  mostOverlap?: number;
  /**
   * How much text adds nothing, and how much adds all of `mostLength`, in typos' worth at
   * `density.lettersPerTypo`. Default [0.8, 2].
   */
  length?: readonly [easy: number, hard: number];
  /** The most that having much text adds. Default 0.7. */
  mostLength?: number;
  /** The most that rare words add (see `Material.rarity`). Default 0.5. */
  mostRarity?: number;
  /**
   * How much the text of a name counts for in all of that, from 0 to 1: it is read past, as
   * nothing in it is ever wrong. Default 0.2.
   */
  nameShare?: number;
  /** The most that speech which is hard to make out adds (see `Track.hardToHear`). Default 0.8. */
  mostHearing?: number;
  /**
   * How much shorter segments are where speech is hardest to make out, and how many fewer typos
   * they get for their length, as shares from 0 to 1. Default 0.2 for both.
   */
  relief?: number;
}

/** What counts as easy and hard text, as ranges from easy to hard. See `GamePack.material`. */
export interface Material {
  /**
   * Variety: the share of different words in every hundred. Text that repeats its words
   * reads easily. Default [0.6, 0.76].
   */
  variety?: readonly [easy: number, hard: number];
  /** The share of words that are rare in the dictionary. Default [0.05, 0.3]. */
  rareWords?: readonly [easy: number, hard: number];
  /**
   * How rare a word must be to count as rare, on the language's rarity measure, from 0 to 1.
   * Default 0.1, which suits rarity by rank.
   */
  rareFrom?: number;
  /**
   * How rare the words of a few lines are on average, for rating Proof's segments. Each word
   * counts from 0 to 1, where 1 is as rare as `rareFrom` or rarer. Default [0, 0.35].
   */
  rarity?: readonly [easy: number, hard: number];
}

/**
 * How reading speed adds to a typo's difficulty. `easy` and `hard` are also the scale players'
 * reading speeds are measured on (see `paceSpeed`). See `GamePack.reading`.
 */
export interface Reading {
  /**
   * What a reader takes in, to count speeds by: "letters" (letters and digits, the
   * default, which suits Chinese characters) or "words" (the language's words).
   */
  unit?: "letters" | "words";
  /**
   * When counting letters, how much one counts, by its Unicode script, such as
   * `{ Han: 1, other: 0.5 }`: in Chinese, a Latin letter is a small part of a word, so it
   * counts as half a character. `other` covers every script not named. Default: 1 each.
   */
  weights?: Readonly<Record<string, number>>;
  /** The reading speed, in units a second, that adds nothing to a typo's difficulty. */
  easy: number;
  /** The reading speed that adds all of `most`. Faster adds no more. */
  hard: number;
  /** The most the reading load adds to a typo's difficulty. Default 3.5. */
  most?: number;
  /**
   * How much of a typo's own rating above 1 counts beside its reading, from 0 to 1: at 0.4,
   * the default, the subtlest typo adds 1.6.
   */
  typoShare?: number;
  /**
   * How much of what variety and rare words add to the clip's rating (up to 2.25) is added to
   * each typo's, from 0 to 1. Default 0.5.
   */
  levelShare?: number;
  /**
   * The shortest pause after a line, in seconds. A line that needs less than half of it is
   * left alone, so no pause is a short stop. Default 1.
   */
  minPause?: number;
  /** The longest pause after a line, in seconds. Default 6. */
  maxPause?: number;
}
