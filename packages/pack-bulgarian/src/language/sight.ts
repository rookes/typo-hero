/**
 * The Bulgarian sight measure: how alike two spellings look. The core does the measuring (see
 * `sightMeasure`); the letter shapes are facts about the Cyrillic alphabet, kept here as data.
 */
import { sightMeasure as defineSight } from "@typo-hero/core";

/** Pairs of letters that are easy to mistake for each other at a glance. */
// prettier-ignore
const LOOKALIKES = [
  "ий", "иѝ", "йѝ", "шщ", "цщ", "иц", "ин", "нп", "ни", "нк", "кж", "пл", "лд", "пи", "ьъ", "ьв", "ъв", "вб", "ъб",
  "се", "со", "ео", "ао", "ае", "гт", "тп", "мн", "юо", "ую", "ря", "ИЙ", "ШЩ", "ЬЪ", "ВБ", "ОС", "ПН", "ПЛ", "НИ",
  "ЪБ",
];

export const sightMeasure = defineSight({
  id: "bulgarian-sight",
  lookalikes: LOOKALIKES,
  rise: "бйѝф",
  drop: "друщцф",
});
