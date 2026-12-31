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
  ["係", "喺"], ["喺", "係"], ["個", "過"], ["過", "個"], 
  ["再", "在"], ["在", "再"], ["返", "翻"], ["晒", "曬"],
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

/** Aspect markers, which follow a verb: 食咗, 做緊, 去過, 講晒. */
export const ASPECT = [..."咗緊過晒"];

/** Short adverbs that come before a verb: 我都去, 佢就嚟. */
export const ADVERBS = [..."都就先又仲"];

/** Small words that are easy to leave out. */
export const DROPPABLE = [..."嘅啲都就先又仲咗"];

/** Short words that get typed twice: 我我. */
export const DOUBLED = [..."我你佢嘅咗喺就都啲"];

/**
 * Words that 唔 does not turn into their opposite: 唔好 is "don't", 唔使 "no need", 唔該 "thanks",
 * and 使 or 該 alone are seldom said.
 */
export const NEVER_NEGATED = [..."好使該同通止單妥制少似起放再關切正痛快算話着飲準為過定"];

/** What may follow a verb to say how it turned out: 揾到, 睇見, 搞掂. */
export const RESULTS = [..."到見明掂"];

/** The commonest small words, which go with nearly everything around them. */
export const SMALL_WORDS = [..."係就會又有都要想仲先再唔冇未去嚟咗過到晒埋返住緊同畀喺"];

/** The dictionary's tags for words that hold a sentence together, more than name something. */
export const GRAMMAR_TAGS = ["adverb", "pronoun", "conjunction", "preposition"];

/** Numbers and pointers that come before a measure word: 一個, 呢隻. */
export const COUNTERS = "一二三四五六七八九十兩幾呢嗰每成半";

/** Verbs that sound wrong with a marker added to them: 係咗, 唔緊. */
export const AWKWARD_VERBS = [..."係喺唔冇有要會可想應使得叫話"];
