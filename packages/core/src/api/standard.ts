/**
 * The standard interface: the second layer of a language pack. A standard is a subtitle
 * house style, such as American spelling. It decides which forms count as correct, so a
 * change that only swaps one accepted form for another is never called a typo.
 * See DESIGN.md, Standards.
 */

/** What a standard says about forms. Every field is optional. */
export interface StandardRules {
  /**
   * Forms this standard uses. Within a group of variant spellings, the forms not listed
   * become mistakes once any form of the group is listed.
   */
  prefer?: readonly string[];
  /**
   * Groups of forms that count as the same, even though they sound different, such as
   * ["toward", "towards"].
   */
  accept?: readonly (readonly string[])[];
  /** Rewrite characters the standard treats as one, such as curly and straight apostrophes. */
  normalize?: (text: string) => string;
}

/** A subtitle standard. Create one with `defineStandard`. */
export interface Standard extends StandardRules {
  apiVersion: 1;
  /** A short id, such as "english-us". */
  id: string;
  /** The name shown to players, such as "American spelling". */
  name: string;
  /** The id of the language it applies to, such as "english". */
  language: string;
  /** One sentence for players choosing a standard. */
  about: string;
  /** Load long lists on demand. What it returns is added to the fields above. */
  load?: () => Promise<StandardRules>;
}

/** A standard ready to use, as rules see it in `ctx.standard`. */
export interface StandardView {
  /** The standard's id, or null when none was chosen. */
  id: string | null;
  /** True when two texts count as the same under the standard. */
  same(a: string, b: string): boolean;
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
}
