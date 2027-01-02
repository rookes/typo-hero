/**
 * Word lists the Cantonese rules use. They were written for this pack, from the mistakes
 * found in CantoCaptions drafts and from the earlier Typo Hero prototype.
 */

/**
 * Everyday characters mistaken for each other, as [right, mistaken]. Both are ones readers meet in
 * every line, and sound the same or nearly so, so a slip is easy to read past.
 */
// prettier-ignore
export const MIXUPS: [string, string][] = [
  ["係", "喺"], ["喺", "係"], ["個", "過"], ["過", "個"], ["個", "嗰"], ["嗰", "個"],
  ["再", "在"], ["在", "再"], ["返", "翻"], ["晒", "曬"],
  ["坐", "座"], ["座", "坐"], ["低", "底"], ["底", "低"],
];

/**
 * Cantonese characters written as simpler ones that sound alike, as beginners and quick typists
 * do: [right, borrowed]. Readers know them well, so they are plain to see. (Any other character
 * with the same sound comes from the dictionary.) Forms a standard may choose between, such as
 * 畀 and 俾, are left to the standard, and written Chinese for spoken words (冇 as 無) to
 * ./written.ts.
 */
// prettier-ignore
export const BORROWED: [string, string][] = [
  ["係", "系"], ["咗", "左"], ["嘅", "既"], ["嚟", "黎"], ["畀", "比"], ["嘢", "野"],
  ["佢", "距"], ["哋", "地"], ["唔", "吾"], ["啲", "D"], ["攞", "羅"], ["嗰", "果"],
  ["瞓", "訓"], ["咪", "米"],
];

/** Particles that end a sentence, in every form the CantoCaptions standard tells apart. */
export const PARTICLES = [
  ..."啦喇嗱嘞囖咯囉嚛吖嗄啊呀𠻺㗎𠺢𠿪嘎噶嘅𠸏啫唧咋吒喳喎啝𡁜呢咩嘛噃啩吓嗎吧",
];

/**
 * Cries that are hardly ever anything else, wherever they open a clause. The dictionary calls these
 * phrases; it marks others as interjections (see isCry in ./rules/strange.ts).
 */
export const CRIES = [..."嘿唉喂嗱"];

/**
 * Particles so alike that even native speakers find them hard to tell apart, as [said, written]. They
 * are for Last Word, where the ear is asked about nothing else.
 */
export const FOR_LAST_WORD: [string, string][] = [
  ["啦", "喇"],
  ["喇", "啦"],
];

/** Short words that get typed twice: 我我. */
export const DOUBLED = [..."我你佢嘅咗喺就都啲"];

/** Numbers and pointers that come before a measure word: 一個, 呢隻. */
export const COUNTERS = "一二三四五六七八九十兩幾呢嗰每成半";
