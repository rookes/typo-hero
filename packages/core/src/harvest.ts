/**
 * The fruit a player keeps: one for each segment of Proof they get perfect, of that segment's
 * level. An app stores the counts, and adds each game's to them.
 */
import type { Level } from "./api/session";
import type { ProofScore } from "./proof";

/** How many fruits of each level, easiest first. */
export type FruitCounts = readonly [number, number, number, number, number];

export const NO_FRUIT: FruitCounts = [0, 0, 0, 0, 0];

/** The fruit some segments earned. */
export function fruitOf(segments: readonly Pick<ProofScore, "level" | "perfect">[]): FruitCounts {
  const of = (level: Level) => segments.filter((s) => s.perfect && s.level === level).length;
  return [of(1), of(2), of(3), of(4), of(5)];
}

export const addFruit = (a: FruitCounts, b: FruitCounts): FruitCounts => [
  a[0] + b[0],
  a[1] + b[1],
  a[2] + b[2],
  a[3] + b[3],
  a[4] + b[4],
];

/** How many there are together, whatever their level. */
export const countFruit = (counts: FruitCounts): number => counts.reduce((sum, n) => sum + n, 0);
