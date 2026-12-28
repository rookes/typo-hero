/**
 * The shapes of marks in Proof, as SVG paths. One character gets a round blob, a stretch of them
 * one long brush stroke, and a gap a wedge that stands between its neighbours. Once judged, right
 * ones turn to juice, with arms and drops. A shape comes from a number, or else from its place, so
 * it does not flicker as it grows or moves.
 */
import { createRandom } from "@typo-hero/core";
import { smooth, type Point } from "../splotch";
import type { Box, GapPlace } from "./marking";

const middle = ({ left, right }: Box) => (left + right) / 2;

/** A random source for a number, the same each time it is drawn. */
function chance(place: number) {
  const rng = createRandom(Math.imul(Math.round(place) + 7, 0x9e3779b1));
  rng();
  return (lo: number, hi: number) => lo + rng() * (hi - lo);
}

/** The part of a row's height that text fills, a little more than its letters. */
function band({ top, bottom }: Box) {
  const height = bottom - top;
  return { y: top + height * 0.5, ry: height * 0.46, em: height / 1.3 };
}

/** A blob for one character: round, and never quite a circle. */
export function blob(box: Box, seed = box.left + box.top * 3): string {
  const range = chance(seed);
  const { y, ry, em } = band(box);
  const cx = middle(box);
  const rx = Math.max((box.right - box.left) / 2 + em * 0.07, em * 0.24);
  const count = 10;
  const turn = range(0, 1);
  return smooth(
    Array.from({ length: count }, (_, i): Point => {
      const a = ((i + turn) / count) * 2 * Math.PI;
      const k = range(0.95, 1.06);
      return [cx + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k];
    }),
  );
}

/** A stroke for a stretch of characters: long and level, wavy at its edges, with slanted ends. */
export function stroke(box: Box): string {
  const { y, ry, em } = band(box);
  const left = box.left - em * 0.1;
  const right = box.right + em * 0.1;
  const step = em * 0.55;
  // The waves belong to the line, not to the stretch, so they stay put as it grows.
  const wave = (x: number, edge: number) =>
    Math.sin(x / (em * 0.62) + edge * 2.1) * em * 0.035 + Math.sin(x / (em * 0.27)) * em * 0.012;
  const xs: number[] = [];
  for (let x = Math.ceil((left + em * 0.3) / step) * step; x < right - em * 0.3; x += step)
    xs.push(x);
  const r = ry * 0.86;
  const top = xs.map((x): Point => [x, y - r + wave(x, 1)]);
  const foot = xs.map((x): Point => [x, y + r + wave(x, 2)]);
  return smooth([
    [left + em * 0.16, y - r * 0.92],
    ...top,
    [right - em * 0.02, y - r * 0.98],
    [right + em * 0.05, y - r * 0.3],
    [right - em * 0.14, y + r * 0.92],
    ...foot.reverse(),
    [left + em * 0.02, y + r * 0.98],
    [left - em * 0.05, y + r * 0.3],
  ]);
}

/** A plate for a name: flat, with even corners, so that it looks like no mark. */
export function plate(box: Box): string {
  const { y, ry, em } = band(box);
  const half = ry * 0.92;
  const [left, right] = [box.left - em * 0.05, box.right + em * 0.05];
  const r = Math.min(em * 0.16, (right - left) / 2);
  const f = (n: number) => n.toFixed(2);
  const corner = (dx: number, dy: number) => `a${f(r)},${f(r)} 0 0 1 ${f(dx * r)},${f(dy * r)}`;
  return [
    `M${f(left + r)},${f(y - half)}`,
    `H${f(right - r)}${corner(1, 1)}`,
    `V${f(y + half - r)}${corner(-1, 1)}`,
    `H${f(left + r)}${corner(-1, -1)}`,
    `V${f(y - half + r)}${corner(1, -1)}Z`,
  ].join("");
}

/** A wedge for a gap: a stem as tall as the text, spreading into a drop at its foot. */
export function wedge({ x, top, bottom, width }: GapPlace): string {
  const height = bottom - top;
  const em = height / 1.3;
  const w = Math.max(em * 0.055, Math.min(width * 0.28, em * 0.11));
  const foot = em * 0.21;
  const y0 = top + height * 0.05;
  const y1 = bottom - height * 0.14;
  const y2 = bottom + height * 0.08;
  const f = (n: number) => n.toFixed(2);
  return [
    `M${f(x - w)},${f(y0)}`,
    `Q${f(x)},${f(y0 - w * 1.4)} ${f(x + w)},${f(y0)}`,
    `L${f(x + w)},${f(y1 - foot * 0.7)}`,
    `C${f(x + w * 1.2)},${f(y1)} ${f(x + foot)},${f(y1 + foot * 0.1)} ${f(x + foot)},${f(y2 - foot * 0.5)}`,
    `C${f(x + foot)},${f(y2 + foot * 0.25)} ${f(x - foot)},${f(y2 + foot * 0.25)} ${f(x - foot)},${f(y2 - foot * 0.5)}`,
    `C${f(x - foot)},${f(y1 + foot * 0.1)} ${f(x - w * 1.2)},${f(y1)} ${f(x - w)},${f(y1 - foot * 0.7)}Z`,
  ].join("");
}

/** Juice around a box: a ragged splash with an arm or two, and drops that landed beside it. */
export function juice(box: Box, seed = box.left * 5 + box.top): string {
  const range = chance(seed);
  const { y, ry, em } = band(box);
  const cx = middle(box);
  const rx = Math.max((box.right - box.left) / 2 + em * 0.2, em * 0.4);
  const count = Math.max(16, Math.round((rx / em) * 14));
  const arms = [range(0, count), range(0, count), range(0, count)].map(Math.floor);
  const body = smooth(
    Array.from({ length: count }, (_, i): Point => {
      const a = (i / count) * 2 * Math.PI;
      const [cos, sin] = [Math.cos(a), Math.sin(a)];
      const out = arms.includes(i) ? range(0.1, 0.2) : range(-0.05, 0.05);
      return [
        cx + Math.sign(cos) * Math.abs(cos) ** 0.62 * (rx + em * out),
        y + Math.sign(sin) * Math.abs(sin) ** 0.62 * (ry * 1.06 + em * out),
      ];
    }),
  );
  const drops = [-1, 1].map((side) => {
    const r = em * range(0.04, 0.085);
    const x = cx + side * (rx + em * range(0.16, 0.3));
    const at = y + ry * range(-0.9, 0.9);
    return `M${(x - r).toFixed(2)},${at.toFixed(2)}a${r.toFixed(2)},${r.toFixed(2)} 0 1 0 ${(2 * r).toFixed(2)},0a${r.toFixed(2)},${r.toFixed(2)} 0 1 0 ${(-2 * r).toFixed(2)},0Z`;
  });
  return [body, ...drops].join("");
}

/** A hasty scribble through a box, for a mark on something that was right. */
export function scribble(box: Box): string {
  const { y, em } = band(box);
  const left = box.left - em * 0.08;
  const right = box.right + em * 0.08;
  const steps = Math.max(3, Math.round((right - left) / (em * 0.24)));
  return Array.from({ length: steps + 1 }, (_, i) => {
    const x = left + ((right - left) * i) / steps;
    return `${i ? "L" : "M"}${x.toFixed(1)},${(y + em * (i % 2 ? -0.13 : 0.15)).toFixed(1)}`;
  }).join("");
}

/** A gap as a box to draw juice or a scribble in: narrow, and as tall as its row. */
export const gapBox = ({ x, top, bottom, width }: GapPlace): Box => {
  const half = Math.max(width / 2, (bottom - top) * 0.06);
  return { left: x - half, right: x + half, top, bottom };
};
