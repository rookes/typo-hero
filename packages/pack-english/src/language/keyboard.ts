/**
 * The usual English keyboard (QWERTY). A fact about how English is typed, so it lives in the
 * language layer, where any game pack can use it.
 */
import { keyNeighbours } from "@typo-hero/core";

/** The keys next to each letter on a QWERTY keyboard. */
export const NEIGHBOURS = keyNeighbours(["qwertyuiop", "asdfghjkl", "zxcvbnm"]);
