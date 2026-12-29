/**
 * Shapes for the drawings: outlines and strokes with a hand's changing pressure. SVG strokes are as
 * wide at their ends as in the middle, so a stroke here is a filled shape around its line instead.
 */
export type Point = readonly [x: number, y: number];
/** A point of a stroke, and how wide the stroke is there. 0 at an end makes it a tip. */
export type Dab = readonly [x: number, y: number, width: number];

/** How many points the curves of a large shape need, and how far apart they are on a small one. */
const ENOUGH = 24;
const APART = 1.6;

/**
 * The same points with others between them, on the smoothest curve through them all (a cubic
 * spline, which bends evenly), so that a few are enough to draw with.
 */
function smooth<P extends Point | Dab>(points: readonly P[], closed = false): P[] {
  const count = points.length;
  const last = count - 1;
  const length = points.reduce((sum, [x, y], i) => {
    const next = points[i + 1] ?? (closed ? points[0]! : points[i]!);
    return sum + Math.hypot(next[0] - x, next[1] - y);
  }, 0);
  const steps = Math.ceil(Math.min(ENOUGH, length / APART) / (closed ? count : last));
  if (steps < 2) return [...points];
  /** One number of every point, on the curve. */
  const along = (k: number): number[] => {
    const through = points.map((p) => p[k]!);
    // The curve is pulled toward its controls. Moving them until it meets the points takes few turns.
    let pull = through;
    const near = (from: readonly number[], i: number) =>
      closed ? from[(i + count) % count]! : i < 0 ? 2 * from[0]! - from[1]! : from[i]!;
    const beyond = (from: readonly number[], i: number) =>
      !closed && i > last ? 2 * from[last]! - from[last - 1]! : near(from, i);
    for (let turn = 0; turn < 24; turn++)
      pull = through.map((v, i) =>
        !closed && (i === 0 || i === last)
          ? v
          : (6 * v - near(pull, i - 1) - beyond(pull, i + 1)) / 4,
      );
    return Array.from({ length: closed ? count * steps : last * steps + 1 }, (_, n) => {
      const i = Math.floor(n / steps);
      const t = n / steps - i;
      const [a, b, c] = [near(pull, i - 1), near(pull, i), beyond(pull, i + 1)];
      const d = i + 2 > last && !closed ? 2 * c - b : near(pull, i + 2);
      return (
        ((1 - t) ** 3 * a +
          (3 * t ** 3 - 6 * t * t + 4) * b +
          (-3 * t ** 3 + 3 * t * t + 3 * t + 1) * c +
          t ** 3 * d) /
        6
      );
    });
  };
  const numbers = points[0]!.map((_, k) => along(k));
  return numbers[0]!.map((_, n) => numbers.map((all) => all[n]!) as unknown as P);
}

const at = ([x, y]: Point) => `${+x.toFixed(2)} ${+y.toFixed(2)}`;

/** Curves through points that lie close together, from the first to the last. */
function curve(points: readonly Point[], closed = false): string {
  const count = points.length;
  const point = (i: number) =>
    points[closed ? (i + count) % count : Math.min(Math.max(i, 0), count - 1)]!;
  return Array.from({ length: closed ? count : count - 1 }, (_, i) => {
    const [a, b, c, d] = [point(i - 1), point(i), point(i + 1), point(i + 2)];
    const out: Point = [b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6];
    const into: Point = [c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6];
    return `C${at(out)} ${at(into)} ${at(c)}`;
  }).join("");
}

/** The way across a line at each of its points, to the left as it is drawn. */
function across(points: readonly (Point | Dab)[], closed = false): Point[] {
  const count = points.length;
  return points.map((_, i) => {
    const before = points[closed ? (i - 1 + count) % count : Math.max(i - 1, 0)]!;
    const after = points[closed ? (i + 1) % count : Math.min(i + 1, count - 1)]!;
    const [x, y] = [after[0] - before[0], after[1] - before[1]];
    const length = Math.hypot(x, y) || 1;
    return [y / length, -x / length];
  });
}

/** A line moved to one side, by half of its width. */
const edge = (dabs: readonly Dab[], side: 1 | -1): Point[] => {
  const ways = across(dabs);
  return dabs.map(([x, y, width], i): Point => {
    const reach = (side * Math.max(width, 0)) / 2;
    return [x + ways[i]![0] * reach, y + ways[i]![1] * reach];
  });
};

/** A closed shape through its points. */
export const blob = (points: readonly Point[]): string => {
  const all = smooth(points, true);
  return `M${at(all[0]!)}${curve(all, true)}Z`;
};

/** A stroke. Its wide ends are round. */
export function brush(few: readonly Dab[]): string {
  const dabs = smooth(few);
  const [left, right] = [edge(dabs, 1), edge(dabs, -1).reverse()];
  const cap = (width: number, to: Point) =>
    width > 0 ? `A${width / 2} ${width / 2} 0 0 1 ${at(to)}` : "";
  return (
    `M${at(left[0]!)}${curve(left)}${cap(few.at(-1)![2], right[0]!)}` +
    `${curve(right)}${cap(few[0]![2], left[0]!)}Z`
  );
}

/** Half of a stroke: what lies to the right of its line as it is drawn, with its half of the ends. */
export function half(few: readonly Dab[]): string {
  const dabs = smooth(few);
  const line = dabs.map(([x, y]): Point => [x, y]);
  const side = edge(dabs, -1).reverse();
  const ways = across(dabs);
  /** The middle of an end's round cap, `on` past the line or before it. */
  const cap = (i: number, on: 1 | -1): Point => {
    const [[x, y], [wayX, wayY]] = [line.at(i)!, ways.at(i)!];
    const reach = (on * few.at(i)![2]) / 2;
    return [x - wayY * reach, y + wayX * reach];
  };
  const round = (width: number, to: Point) =>
    width > 0 ? `A${width / 2} ${width / 2} 0 0 1 ${at(to)}` : "";
  return (
    `M${at(line[0]!)}${curve(line)}L${at(cap(-1, 1))}${round(few.at(-1)![2], side[0]!)}` +
    `${curve(side)}${round(few[0]![2], cap(0, -1))}Z`
  );
}

/** A stroke along part of an oval, widest in the middle. Degrees go clockwise from the right. */
export function arc(
  [x, y]: Point,
  [wide, tall]: Point,
  [from, to]: readonly [number, number],
  width: number,
): string {
  const STEPS = 8;
  return brush(
    Array.from({ length: STEPS + 1 }, (_, i): Dab => {
      const angle = ((from + ((to - from) * i) / STEPS) * Math.PI) / 180;
      const press = i % STEPS ? Math.sin((i / STEPS) * Math.PI) : 0;
      return [x + Math.cos(angle) * wide, y + Math.sin(angle) * tall, width * press];
    }),
  );
}

/** The points of an oval, clockwise. `reach` pushes each out or in. */
export const oval = (
  [x, y]: Point,
  [wide, tall]: Point,
  count = 12,
  reach: (i: number) => number = () => 1,
): Point[] =>
  Array.from({ length: count }, (_, i) => {
    const angle = (i / count) * 2 * Math.PI;
    return [x + Math.cos(angle) * wide * reach(i), y + Math.sin(angle) * tall * reach(i)];
  });

/**
 * A closed shape, drawn clockwise, pulled in from its edge: a little where the light falls, at the
 * upper left, and more on the far side. Over the whole shape in ink, this leaves an outline that
 * swells in the shade.
 */
export function inside(few: readonly Point[], thin: number, thick: number): Point[] {
  const points = smooth(few, true);
  const ways = across(points, true);
  return points.map(([x, y], i) => {
    const [outX, outY] = ways[i]!;
    const width = thin + ((thick - thin) * (outX * 0.6 + outY * 0.8 + 1)) / 2;
    return [x - outX * width, y - outY * width];
  });
}
