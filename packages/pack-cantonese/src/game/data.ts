/**
 * Word lists the Cantonese rules use. They were written for this pack, from the mistakes
 * found in CantoCaptions drafts and from the earlier Typo Hero prototype.
 */

/**
 * Characters people write for others out of habit or because the input method offers them
 * first, as [right, mistaken]. Most sound the same or nearly so. (Any other character with
 * the same sound comes from the dictionary.) Forms a standard may choose between, such as
 * 畀 and 俾, are left to the standard, and written Chinese for spoken words (冇 as 無) to
 * ./written.ts.
 */
// prettier-ignore
export const MIXUPS: [string, string][] = [
  ["係", "系"], ["係", "喺"], ["喺", "係"], ["咗", "左"], ["嘅", "既"], ["嚟", "黎"],
  ["畀", "比"], ["嘢", "野"], ["佢", "距"], ["哋", "地"], ["睇", "體"], ["諗", "念"],
  ["唔", "吾"], ["嘥", "徙"], ["啲", "D"], ["咁", "甘"], ["攞", "羅"],
  ["嗰", "果"], ["瞓", "訓"], ["嬲", "鳥"], ["嘈", "曹"], ["咪", "米"], ["咧", "列"],
  ["返", "翻"], ["晒", "曬"], ["個", "過"], ["過", "個"], ["隻", "只"], ["只", "隻"],
  ["再", "在"], ["在", "再"],
];

/** Particles that end a sentence, in every form the CantoCaptions standard tells apart. */
export const PARTICLES = [
  ..."啦喇嗱嘞囖咯囉嚛吖嗄啊呀𠻺㗎𠺢𠿪嘎噶嘅𠸏啫唧咋吒喳喎啝𡁜呢咩嘛噃啩吓嗎吧",
];

/** Aspect markers, which follow a verb: 食咗, 做緊, 去過, 講晒. */
export const ASPECT = [..."咗緊過晒"];

/** Short adverbs that come before a verb: 我都去, 佢就嚟. */
export const ADVERBS = [..."都就先又仲"];

/** Small words that are easy to leave out. */
export const DROPPABLE = [..."嘅啲都就先又仲咗"];

/** Short words that get typed twice: 我我. */
export const DOUBLED = [..."我你佢嘅咗喺就都啲"];

/** Numbers and pointers that come before a measure word: 一個, 呢隻. */
export const COUNTERS = "一二三四五六七八九十兩幾呢嗰每成半";

/** Verbs that sound wrong with a marker added to them: 係咗, 唔緊. */
export const AWKWARD_VERBS = [..."係喺唔冇有要會可想應使得叫話"];
