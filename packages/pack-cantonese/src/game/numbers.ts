/**
 * How Cantonese writes numbers, so a slip in one leaves another that could be said: 三十四 for
 * 三十二, but never 三四十二 or a thirteenth month.
 */
import { chars } from "@typo-hero/core";

const DIGITS = "零一二三四五六七八九";
const SMALL_UNITS: Record<string, number> = { 十: 10, 百: 100, 千: 1000 };
const BIG_UNITS: Record<string, number> = { 萬: 10_000, 億: 100_000_000 };

/** A run of number characters, in Chinese or Arabic digits. */
export const NUMBER = /[零一二兩三四五六七八九十百千萬億廿卅]+|\d+/gu;

const digitOf = (ch: string) => (ch === "兩" ? 2 : DIGITS.indexOf(ch));

/** What a number written this way is, or null when nobody writes one so (三四十, 七七八八). */
export function valueOf(text: string): number | null {
  if (/^\d+$/.test(text)) return Number(text);
  const list = chars(text);
  let total = 0;
  // What is counted since the last 萬 or 億, which multiplies all of it.
  let section = 0;
  let digit: number | null = null;
  let lastUnit = Infinity;
  for (const [i, ch] of list.entries()) {
    if (ch === "零") {
      if (digit != null || (list.length > 1 && i === list.length - 1)) return null;
    } else if (digitOf(ch) > 0) {
      if (digit != null) return null;
      digit = digitOf(ch);
    } else if (ch === "廿" || ch === "卅") {
      if (i) return null;
      section = ch === "廿" ? 20 : 30;
      lastUnit = 10;
    } else if (SMALL_UNITS[ch]) {
      const unit = SMALL_UNITS[ch];
      if (unit >= lastUnit || (digit == null && (ch !== "十" || section))) return null;
      section += (digit ?? 1) * unit;
      [digit, lastUnit] = [null, unit];
    } else {
      section += digit ?? 0;
      if (!section) return null;
      total += section * BIG_UNITS[ch]!;
      [section, digit, lastUnit] = [0, null, Infinity];
    }
  }
  return total + section + (digit ?? 0);
}

/** Words before a number that count it off: 第三, 星期五, 初一. */
const COUNTED_OFF = /(?:第|星期|禮拜|初)$/u;
/** What a number may count besides the dictionary's measure words. */
const COUNTED = "月年歲號樓蚊點折度時分秒";
/** After 一, these make a word of their own rather than count: 一啲, 一陣, 一樣. */
const NOT_ONE = "啲陣下齊樣";
/** A measure before which 二 stays 二: 二月, 二號, 二樓. */
const NAMED = "月號樓";
/** How far a slip strays: 三十二 is written as 三十四, seldom as 三十九. */
const FARTHEST = 3;

/** The highest number that makes sense in its place, given the right one. */
function highest(value: number, before: string, after: string): number {
  if (/(?:星期|禮拜)$/u.test(before)) return 6;
  const limits: Record<string, number[]> = {
    ...{ 月: [12], 號: [31], 點: [12, 24], 時: [12, 24], 分: [59], 秒: [59], 年: [2100] },
  };
  return limits[after]?.find((limit) => value <= limit) ?? Infinity;
}

/** One digit of a number written as another. */
export interface DigitSlip {
  /** The digit's place in the number. */
  at: number;
  digit: string;
}

/**
 * The ways to get one digit of a number wrong and still have a number that fits its place.
 * `before` is the text it follows, `after` the character it comes before, and `counts` says
 * whether that is a measure word.
 */
export function digitSlips(
  number: string,
  { before, after, counts }: { before: string; after: string; counts: boolean },
): DigitSlip[] {
  const list = chars(number);
  const arabic = /^\d+$/.test(number);
  const countedOff = COUNTED_OFF.test(before);
  const measured = counts || (after !== "" && COUNTED.includes(after));
  if (/[\p{Script=Latin}\d.,:]$/u.test(before) || /^[\p{Script=Latin}.,:]/u.test(after)) return [];
  if (list.length === 1 && !measured && !countedOff) return [];
  // 一個 is seldom a number so much as "a".
  if (number === "一" && !countedOff && !NAMED.includes(after || " ")) return [];
  // Years are read out digit by digit.
  const spelled =
    !arabic && after === "年" && list.length > 1 && list.every((c) => digitOf(c) >= 0);
  const value = spelled ? 0 : valueOf(number);
  if (value == null || (list[0] === "一" && list.length === 1 && NOT_ONE.includes(after)))
    return [];
  const limit = highest(value, before, after);
  return list.flatMap((ch, at) => {
    const digit = arabic ? Number(ch) : digitOf(ch);
    if (digit < 0 || (!arabic && !spelled && digit === 0)) return [];
    const out: DigitSlip[] = [];
    const least = at && (arabic || spelled) ? 0 : 1;
    for (let to = Math.max(least, digit - FARTHEST); to <= Math.min(9, digit + FARTHEST); to++) {
      if (to === digit) continue;
      const next = list[at + 1];
      const pair =
        next == null
          ? list.length === 1 && measured && !countedOff && !NAMED.includes(after)
          : "千萬億".includes(next) && at === 0;
      const written = arabic ? String(to) : to === 2 && pair && !spelled ? "兩" : DIGITS[to]!;
      const made = [...list.slice(0, at), written, ...list.slice(at + 1)].join("");
      const madeValue = spelled ? 0 : valueOf(made);
      if (madeValue != null && madeValue <= limit) out.push({ at, digit: written });
    }
    return out;
  });
}
