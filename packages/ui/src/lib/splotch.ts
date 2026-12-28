/**
 * A juice splotch: the mark for one typo on the results screen and in the share image.
 * Its shape comes from a number, so a typo's splotch looks the same wherever it is drawn.
 * The shape is an SVG path, which both an `<svg>` and a canvas (through `Path2D`) can draw.
 */
import { createRandom } from "@typo-hero/core";

export type Point = [number, number];

/** A closed path through the points, smoothed into curves (Catmull-Rom as Bézier). */
export function smooth(points: readonly Point[]): string {
  const n = points.length;
  const at = (i: number) => points[(i + n) % n]!;
  const f = (p: Point) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`;
  let d = `M${f(at(0))}`;
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const c1: Point = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: Point = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${f(c1)} ${f(c2)} ${f(p2)}`;
  }
  return `${d}Z`;
}

/** A small round drop, as a closed path. */
function drop([x, y]: Point, r: number): string {
  const f = (v: number) => v.toFixed(2);
  return `M${f(x - r)},${f(y)}a${f(r)},${f(r)} 0 1 0 ${f(2 * r)},0a${f(r)},${f(r)} 0 1 0 ${f(-2 * r)},0Z`;
}

/** A splotch's outline and the spot where light catches it. */
export interface Splotch {
  /** The body and its drops, filling a square `size` wide. */
  path: string;
  /** Just the body, without the drops. */
  body: string;
  /** The center and size of a shine near the top left. */
  shine: { x: number; y: number; r: number };
}

/**
 * The mark for an ending in Last Word, which has no fruit: a small neon sign hung from two
 * hooks, in a square `size` wide. `wide` makes room for text on it.
 */
export function hungSign(size = 32, wide = false): Splotch {
  const u = size / 32;
  const f = (v: number) => (v * u).toFixed(2);
  const [x, y, w, h, r] = wide ? [2.5, 7, 27, 20, 4] : [8, 7, 16, 21, 4.5];
  const arc = (dx: number, dy: number) => `a${f(r)},${f(r)} 0 0 1 ${f(dx)},${f(dy)}`;
  const body = [
    `M${f(x + r)},${f(y)}h${f(w - 2 * r)}${arc(r, r)}v${f(h - 2 * r)}${arc(-r, r)}`,
    `h${f(2 * r - w)}${arc(-r, -r)}v${f(2 * r - h)}${arc(r, -r)}Z`,
  ].join("");
  const hook = (at: number) => `M${f(at)},${f(3)}h${f(2)}v${f(4)}h${f(-2)}Z`;
  return {
    path: body + hook(12) + hook(18),
    body,
    shine: { x: (x + 4.5) * u, y: 12 * u, r: (wide ? 1.2 : 2) * u },
  };
}

/**
 * The splotch for a number, in a square `size` wide. The body is a ragged round blob with
 * one or two splash arms; one or two drops land beside it, on the side the arms reach.
 */
export function splotch(seed: number, size = 32): Splotch {
  const rng = createRandom(Math.imul(seed + 1, 0x9e3779b1));
  for (let i = 0; i < 4; i++) rng();
  const range = (lo: number, hi: number) => lo + rng() * (hi - lo);
  const c = size / 2;
  const r = size * 0.3;
  const toward = range(0, 2 * Math.PI);
  const arms = [toward, toward + range(-1.1, 1.1)];
  const count = 22;
  const points: Point[] = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * 2 * Math.PI;
    let reach = r * (1 + range(-0.09, 0.09));
    for (const arm of arms) {
      const gap = Math.abs(Math.atan2(Math.sin(a - arm), Math.cos(a - arm)));
      if (gap < 0.3) reach += r * 0.28 * (1 - gap / 0.3);
    }
    points.push([c + Math.cos(a) * reach, c + Math.sin(a) * reach * 0.94]);
  }
  const body = smooth(points);
  const drops = Array.from({ length: rng() < 0.5 ? 1 : 2 }, (_, i) => {
    const a = toward + (i ? range(-0.7, -0.35) : range(0.2, 0.5));
    const out = r * range(1.36, 1.45);
    return drop([c + Math.cos(a) * out, c + Math.sin(a) * out], size * range(0.03, 0.05));
  });
  return {
    path: [body, ...drops].join(""),
    body,
    shine: { x: c - r * 0.38, y: c - r * 0.42, r: r * 0.2 },
  };
}
