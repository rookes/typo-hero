/**
 * The keys of Last Word's own keyboard, for touch screens: the letters and tones that the
 * chart's readings use, and no others. Letters sit where a keyboard has them.
 */
import { canMatch, type ParticleChart } from "@typo-hero/core";
import { tonesOf } from "./tones";

/** A keyboard's rows, the lower two as one, since few of their letters are used. */
const ROWS = ["qwertyuiop", "asdfghjklzxcvbnm"];

export interface Keypad {
  tones: string[];
  letters: string[][];
}

export function keypadOf(chart: ParticleChart): Keypad {
  const used = new Set(chart.particles.flatMap((p) => [...p.syllable.toLowerCase()]));
  const letters = ROWS.map((row) => [...row].filter((letter) => used.delete(letter)));
  // Letters no such keyboard has go at the end.
  letters.at(-1)!.push(...[...used].sort());
  return { tones: tonesOf(chart), letters: letters.filter((row) => row.length) };
}

/** The keys that lead to a particle after what was typed. The rest are switched off. */
export function liveKeys({ tones, letters }: Keypad, typed: string, chart: ParticleChart) {
  const keys = [...tones, ...letters.flat()];
  return new Set(keys.filter((key) => canMatch(typed + key, chart)));
}
