/**
 * Written Chinese: a spoken word written as the standard Chinese word for it, such as 一起 for
 * 一齊 or 無 for 冇. It reads well, so eyes pass over it, but it is not what was said.
 */
import { type DifficultyPart, defineRule, factors, R, type Rule } from "@typo-hero/core";
import { COUNTERS } from "../data";
import { EVERYDAY } from "../factors";
import { HOURS, INSIDE, MANNER, OPENERS, WRITTEN } from "../written";

const spoken = (pairs: readonly [string, string][]) => [...new Set(pairs.map(([from]) => from))];

export const writtenWord: Rule = defineRule({
  id: "written-word",
  kind: "written",
  about: "Writes a spoken word as the standard Chinese word for it, such as 一起 for 一齊.",
  where: R.text(spoken(WRITTEN)),
  when: R.wholeWords(),
  change: R.replace(WRITTEN),
  examples: {
    我哋一齊去: ["我哋一起去", "我們一齊去"],
    佢有啲攰: ["佢有點攰"],
    你喺邊度: ["你在邊度", "你喺哪裏"],
  },
  never: { 冇關係: ["冇關是"], 先生好: ["先生很"] },
});

const listed = new Set(spoken(WRITTEN));

export const writtenInside: Rule = defineRule({
  id: "written-inside",
  kind: "written",
  about: "Writes a character only spoken Cantonese uses as the written one, such as 無錢 for 冇錢.",
  where: R.eachChar({ is: spoken(INSIDE) }),
  when: (t, line) => !listed.has(line.tokenAt(t.start)?.text ?? t.text),
  change: R.replace(INSIDE),
  examples: { 我冇錢: ["我無錢", "我沒有錢"] },
  never: { 唔該晒: ["不該晒"] },
});

export const writtenOpener: Rule = defineRule({
  id: "written-opener",
  kind: "written",
  about: "Writes 噉 as 那 where it opens a sentence or follows a comma.",
  where: R.eachChar({ is: spoken(OPENERS), at: "clause-start" }),
  when: R.wholeWords(),
  change: R.replace(OPENERS),
  examples: { "噉，你去唔去": ["那，你去唔去"], "好，噉走啦": ["好，那走啦"] },
  never: { 係噉: ["係那"] },
});

export const writtenManner: Rule = defineRule({
  id: "written-manner",
  kind: "written",
  about: "Writes 噉 as 這樣 inside a sentence.",
  where: R.eachChar({ is: spoken(MANNER) }),
  when: R.all(R.wholeWords(), (t, line) => !line.clauseStartsAt(t.start)),
  change: R.replace(MANNER),
  examples: { 佢好好噉講: ["佢好好這樣講"] },
});

export const writtenHours: Rule = defineRule({
  id: "written-hours",
  kind: "written",
  about: "Writes 個鐘 as 小時 after a number, such as 三小時 for 三個鐘.",
  where: R.text(spoken(HOURS)),
  when: R.all(R.wholeWords(), (t) => COUNTERS.includes(t.before ?? " ")),
  change: R.replace(HOURS),
  examples: { 我等咗三個鐘: ["我等咗三小時"] },
});

export const writtenRules = [
  writtenOpener,
  writtenManner,
  writtenHours,
  writtenWord,
  writtenInside,
];

/**
 * How hard a written form is to spot: readers know it well, so it does not jump out, and least
 * of all when it shares its look with the spoken one (有點 for 有啲).
 */
export const writtenDifficulty: DifficultyPart[] = [
  2.5,
  R.use(factors.looksAlike, { maxAmount: 1, neutralDistance: 0.8 }),
  R.use(factors.familiarForm, { maxAmount: 0.6, fadesAt: 0.8 }),
  R.use(factors.everydayWord, EVERYDAY),
];
