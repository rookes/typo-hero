/**
 * The English sight measure: how alike two spellings look. The core does the measuring (see
 * `sightMeasure`); the letter shapes are facts about the Latin alphabet, kept here as data.
 */
import { sightMeasure as defineSight } from "@typo-hero/core";

/** Pairs of characters that are easy to mistake for each other at a glance. */
// prettier-ignore
const LOOKALIKES = [
  "ce", "co", "eo", "ae", "ao", "un", "uv", "vw", "nm", "nh", "hb", "bd", "pq", "gq",
  "il", "ij", "lt", "ft", "rn", "Il", "O0", "l1", "S5", "B8",
];

export const sightMeasure = defineSight({
  id: "english-sight",
  lookalikes: LOOKALIKES,
  rise: "bdfhklt",
  drop: "gjpqy",
});
