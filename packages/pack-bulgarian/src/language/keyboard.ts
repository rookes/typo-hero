/**
 * The two usual Bulgarian keyboards. Which one someone types on cannot be told from a text, so
 * a slip may come from either.
 */
import { keyNeighbours } from "@typo-hero/core";

/**
 * The БДС (standard) layout. The comma has a key among the letters, and so does ы, which is
 * not a Bulgarian letter: a space holds each one's place.
 */
export const BDS_NEIGHBOURS = keyNeighbours([" уеишщксдзц", "ьяаожгтнвмч", "юйъ фхпрлб"]);

/** The phonetic layout, where Bulgarian letters sit on the Latin ones they sound like. */
export const PHONETIC_NEIGHBOURS = keyNeighbours(["явертъуиопшщ", "асдфгхйкл", "зьцжбнм"]);
