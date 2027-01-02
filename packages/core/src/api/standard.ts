/**
 * The standard interface: the second layer of a language pack. A standard is a subtitle
 * house style, such as American spelling. It decides which forms count as correct, so a
 * change that only swaps one accepted form for another is never called a typo.
 * See DESIGN.md, Standards.
 */

/** A sentence-final particle, as a standard writes it. */
export interface Particle {
  /** How it is written, such as "喇". Each particle of a chart is written its own way. */
  text: string;
  /** Its sound without its tone, such as "laa": its row in the chart. */
  syllable: string;
  /** Its tone, such as "3": its column in the chart. */
  tone: string;
  /** Other readings and spellings a player may type for it, such as ["la3"]. */
  also?: readonly string[];
  /**
   * True when it is a particle only within one of the chart's compounds. 下 is one in 下哇,
   * but at the end of 睇下 it is a suffix. Default: false.
   */
  onlyInCompounds?: boolean;
  /**
   * True when no other particle can follow it. 咩 is one, so in 做咩啊 it is the word "what".
   * Default: false.
   */
  alwaysLast?: boolean;
  /**
   * True when it only ends questions, so it counts only before a question mark. 咩 is one, so
   * in 我想做啲咩 it is the word "what". Default: false.
   */
  asks?: boolean;
  /** Text it is never a particle after, such as ["做"]: 做咩 is "do what". Default: none. */
  notAfter?: readonly string[];
}

/** The particles that end sentences, arranged by syllable and tone. */
export interface ParticleChart {
  /** Every particle, in the order the chart shows its syllables. */
  particles: readonly Particle[];
  /** Runs of the particles above that are used as one, such as "下哇". */
  compounds?: readonly string[];
  /**
   * How each tone's pitch moves, from 1 (low) to 5 (high), such as { "2": [2, 5] } for one that
   * rises. Screens draw it beside the particle. Default: no drawing.
   */
  contours?: Readonly<Record<string, readonly number[]>>;
  /**
   * How often each ending closes a clause in real subtitles, such as { 喇: 7890, 㗎喇: 1520 }.
   * What a player types lists the commonest endings first. Default: the chart's own order.
   */
  counts?: Readonly<Record<string, number>>;
  /**
   * Endings with more than one spelling, and the one this standard uses, such as
   * { 嘅啫: "㗎啫" }. They count as the same. A line that ends in another spelling plays in the
   * standard's, and so does a guess. Default: none.
   */
  respell?: Readonly<Record<string, string>>;
  /**
   * Groups of particles, or runs of them, that count as the same when they come last, such as
   * [["喇", "嘞"], ["嗄", "啊吓"]]. A guess that ends in one counts as the one that was said, and is
   * shown as it. Before another particle they stay apart. Default: none.
   */
  alikeAtEnd?: readonly (readonly string[])[];
}

/** What a standard says about forms. Every field is optional. */
export interface StandardRules {
  /**
   * Forms this standard uses. Within a group of variant spellings, the forms not listed
   * become mistakes once any form of the group is listed. A single character from one of the
   * language's `characterVariants` groups works the same way inside every word: preferring
   * 説 makes 說 a mistake wherever it appears.
   */
  prefer?: readonly string[];
  /**
   * Groups of forms that count as the same, even though they sound different, such as
   * ["toward", "towards"]. A group of single characters counts inside every word.
   */
  accept?: readonly (readonly string[])[];
  /**
   * Groups of forms that count as different words under this standard, although the
   * language counts them as one way of writing the same thing, such as ["啦", "喇", "嘞"]
   * for a style that gives each tone of a particle its own character.
   */
  distinguish?: readonly (readonly string[])[];
  /**
   * Groups of forms this standard counts as one word written different ways, besides the
   * language's own variant groups, such as ["而家", "宜家"]. Its `prefer` chooses among them as
   * among the language's: with 而家 preferred, 宜家 becomes a mistake.
   */
  variants?: readonly (readonly string[])[];
  /**
   * The scripts this standard accepts, by the language's script ids, such as ["hant"].
   * Lines in any other script are rewritten in the dictionary's script before play.
   * Default: every script.
   */
  scripts?: readonly string[];
  /**
   * The particles that end sentences, for a style that writes each one its own way. The Last
   * Word mode is offered only under a standard with a chart. Default: none.
   */
  particles?: ParticleChart;
  /** Rewrite characters the standard treats as one, such as curly and straight apostrophes. */
  normalize?: (text: string) => string;
}

/** A subtitle standard. Create one with `defineStandard`. */
export interface Standard extends StandardRules {
  apiVersion: 3;
  /** A short id, such as "english-us". */
  id: string;
  /** The name shown to players, such as "American spelling". */
  name: string;
  /** The id of the language it applies to, such as "english". */
  language: string;
  /** One sentence for players choosing a standard. */
  about: string;
  /**
   * True for the standard the setup screen starts on, until the player chooses another or
   * none. At most one standard of a language should say so (the first is used). A language's
   * main house style is the usual choice, as CantoCaptions is for Cantonese. Default: none.
   */
  byDefault?: boolean;
  /** Load long lists on demand. What it returns is added to the fields above. */
  load?: () => Promise<StandardRules>;
}

/** A standard ready to use, as rules see it in `ctx.standard`. */
export interface StandardView {
  /** The standard's id, or null when none was chosen. */
  id: string | null;
  /** The scripts the standard accepts, or null for every script. */
  scripts: readonly string[] | null;
  /** The standard's chart of particles, or null when it has none. */
  particles: ParticleChart | null;
  /** True when two texts count as the same under the standard. */
  same(a: string, b: string): boolean;
  /** A line with its endings spelled the standard's way (see `ParticleChart.respell`). */
  respell(text: string): string;
  /** A text with every accepted variant written one way, for comparing. */
  canonical(text: string): string;
  /** True when the standard counts this form as a mistake. */
  rejects(form: string): boolean;
  /**
   * True when changing word `was` to `now` corrects it: `was` is a form the standard
   * rejects, and `now` is an accepted spelling of the same word ("colour" to "color" under
   * American spelling).
   */
  corrects(was: string, now: string): boolean;
  /**
   * The other ways to write a word that the language or the standard knows: its variant
   * groups, and the word with one character written as another of its character variants.
   * A game pack can plant those the standard rejects (`rejects`) or tells apart (`same`).
   */
  formsOf(word: string): string[];
}
