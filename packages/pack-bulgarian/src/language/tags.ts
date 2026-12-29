/**
 * What kind of form a word is, where a typo rule needs to know. data/words.json keeps one
 * digit a word, which adds up these numbers.
 */

/** A masculine word with its full article: "учителят", "градът", "добрият". */
export const FULL = 1;
/** The same with its short article: "учителя", "града", "добрия". */
export const SHORT = 2;
/** A verb's "we" form in -им or -ем, which people lengthen by mistake: "правим". */
export const WE = 4;

/** The tags' names in the dictionary. */
export const TAGS: Readonly<Record<string, number>> = {
  "full-article": FULL,
  "short-article": SHORT,
  we: WE,
};
