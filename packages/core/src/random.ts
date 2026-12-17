/**
 * Seeded random numbers, so a session can be replayed exactly from its seed.
 * Uses pure-rand's xoroshiro128+ generator.
 */
import { uniformFloat64 } from "pure-rand/distribution/uniformFloat64";
import { xoroshiro128plus } from "pure-rand/generator/xoroshiro128plus";

/** A function that returns a number from 0 (included) to 1 (excluded). */
export type Rng = () => number;

/** A random number source that gives the same numbers for the same seed. */
export function createRandom(seed: number): Rng {
  const generator = xoroshiro128plus(seed | 0);
  return () => uniformFloat64(generator);
}

/** A new random seed, for sessions the player did not ask to repeat. */
export const newSeed = (): number => Math.floor(Math.random() * 2 ** 31);

/** Pick one item, where each item's chance is proportional to its weight. */
export function weightedPick<T>(
  items: readonly T[],
  weightOf: (item: T) => number,
  rng: Rng,
): T | null {
  const weights = items.map(weightOf);
  const total = weights.reduce((sum, w) => sum + w, 0);
  if (!(total > 0)) return null;
  let roll = rng() * total;
  for (let i = 0; i < items.length; i++) {
    roll -= weights[i]!;
    if (roll < 0) return items[i]!;
  }
  return items[items.length - 1] ?? null;
}
