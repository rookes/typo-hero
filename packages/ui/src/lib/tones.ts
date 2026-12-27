/**
 * The tones of a particle chart: each one's place, which decides its color, and how its pitch
 * moves. The theme has a color for each place (`--th-tone-1` to `--th-tone-6`).
 */
import { TONE_TOKENS, type ParticleChart } from "@typo-hero/core";

/** The chart's tones, in the order of its columns. */
export const tonesOf = (chart: ParticleChart): string[] =>
  [...new Set(chart.particles.map((p) => p.tone))].sort();

/** A tone's color, from 1. A chart with more tones than there are colors uses them again. */
export const toneNumber = (chart: ParticleChart, tone: string): number =>
  (tonesOf(chart).indexOf(tone) % TONE_TOKENS.length) + 1;

/** The color of the last of some particles, which is the one that ends the line. */
export function lastTone(chart: ParticleChart, particles: readonly string[]): number | null {
  const last = chart.particles.find((p) => p.text === particles.at(-1));
  return last ? toneNumber(chart, last.tone) : null;
}

/** The box a contour is drawn in. */
export const CONTOUR = { width: 24, height: 11 };

/** A tone's pitch over time, as an SVG path: high pitches at the top. */
export function contourPath(pitch: readonly number[]): string {
  const { width, height } = CONTOUR;
  const edge = 2;
  return pitch
    .map((p, i) => {
      const x = edge + (i / (pitch.length - 1)) * (width - 2 * edge);
      const y = edge + ((5 - p) / 4) * (height - 2 * edge);
      return `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join("");
}
