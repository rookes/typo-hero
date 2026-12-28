/**
 * Small text helpers shared by the whole core.
 *
 * Positions in Typo Hero always count characters (Unicode code points), not UTF-16 units,
 * so a rare character such as 𠻹 counts as one.
 */

/** A text split into characters (code points). */
export const chars = (text: string): string[] => Array.from(text);

/** The length of a text in characters (code points). */
export const length = (text: string): number => chars(text).length;

/** True for a letter or digit in any script. */
export const isLetter = (ch: string | undefined): boolean => !!ch && /[\p{L}\p{N}]/u.test(ch);

/** How many letters and digits a text holds. */
export const lettersIn = (text: string): number => chars(text).filter((ch) => isLetter(ch)).length;

/** True for a Chinese character. */
export const isHan = (ch: string | undefined): boolean => !!ch && /\p{Script=Han}/u.test(ch);

/** True for whitespace, including line breaks. */
export const isSpace = (ch: string | undefined): boolean => !!ch && /\s/u.test(ch);

/** Keep a number between two limits. */
export const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));
