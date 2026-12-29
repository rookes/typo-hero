/**
 * The fruits that stand for the five levels of difficulty. The screens draw them, the theme colors
 * them, and a game pack chooses five of them (see `GamePack.fruits`).
 */

/** Every fruit there is. Each has a drawing in the screens, and a color in each theme. */
export const FRUITS = [
  "cherry",
  "plum",
  "lemon",
  "orange",
  "watermelon",
  "kumquat",
  "lychee",
  "mangosteen",
  "mango",
  "durian",
] as const;
export type FruitId = (typeof FRUITS)[number];

/**
 * A fruit for each level, easiest first. The screens draw each larger than the one before it, so
 * choose fruits that grow in life too, and whose colors are far apart.
 */
export type FruitSet = readonly [FruitId, FruitId, FruitId, FruitId, FruitId];

/** The fruits of a pack that chooses none. */
export const DEFAULT_FRUITS: FruitSet = ["cherry", "plum", "lemon", "orange", "watermelon"];
