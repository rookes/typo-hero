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
  ..."啦𠸎喇嗱嚹嘞呢咧哩囖咯囉嚛嚕吖嗄啊呀咓𠻺𡅅𠺢𠿪㗎嘎㗇噶𠺝嘅𠸏啫唧吒咋喳𠾵咤喎啝𡁜",
  ..."咩嘛嗎噃啩吓嗬嚱𠻹㖭哇吧",
];

/**
 * Affixes that only follow a verb or an adjective, and say how it goes: 食咗, 聽住, 睇下, 好晒. Most
 * also take 唔 or 得 before them: 食唔到, 食得晒. They are the ones in the CantoCaptions conventions
 * and words.hk that can end any verb.
 */
export const VERB_ENDINGS = [..."咗晒緊過住到返埋得下親起完極"];

/** Affixes that start a word, so nothing comes right after them: 阿爸, 第二. */
export const PREFIXES = [..."阿第"];

/** Words that someone who reads Cantonese subtitles found too plain to add anywhere but in easy fruits. */
export const PLAIN_TO_ADD = [..."乜等"];

/**
 * Words never added to a line: numbers, which nobody hears where none was said (一 is so weak that
 * they may), and 話, which is only believable in place of another word.
 */
export const NEVER_ADDED = [..."二三四五六七八九十百千萬兩話"];

/** Words that sound close, but that the same person said nobody would take for each other: [said, never written]. */
export const NEVER_HEARD_AS: [string, string][] = [
  ["冇事", "務使"],
  ["白", "蔔"],
  ["遲", "之"],
];

/**
 * Cries that are hardly ever anything else, wherever they open a clause. The dictionary calls these
 * phrases; it marks others as interjections (see isCry in ./rules/strange.ts).
 */
export const CRIES = [..."嘿唉喂嗱"];

/** Short words that get typed twice: 我我. */
export const DOUBLED = [..."我你佢嘅咗喺就都啲"];

/** Numbers and pointers that come before a measure word: 一個, 呢隻. */
export const COUNTERS = "一二三四五六七八九十兩幾呢嗰每成半";
