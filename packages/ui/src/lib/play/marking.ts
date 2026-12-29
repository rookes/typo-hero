/**
 * Marking the characters of a line and the gaps between them: which one a point is nearest, and
 * where to draw marks. Written by hand, since the browser finds carets only on the text itself,
 * and never says whether a character or the place beside it was meant.
 */
import { chars, charSpot, gapSpot, isSpace, type Range, type Spot } from "@typo-hero/core";

/** A character's box on screen, in its line's own coordinates. */
export interface CharBox {
  left: number;
  right: number;
  top: number;
  bottom: number;
  space: boolean;
}

export interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** The share of a character's width, at each side, that means the gap beside it. */
const EDGE = 0.22;
/** How far outside the text a point still counts, in heights of a row. */
const REACH = 0.9;

/** Characters on one row, by their place in the line: from `from` up to `to`. */
interface Row extends Box {
  from: number;
  to: number;
}

/** The rows a line is wrapped into. Characters on one row may differ by a pixel or so. */
export function rowsOf(boxes: readonly CharBox[]): Row[] {
  const rows: Row[] = [];
  boxes.forEach((box, i) => {
    const row = rows.at(-1);
    if (row && box.top < (row.top + row.bottom) / 2) {
      row.to = i + 1;
      row.left = Math.min(row.left, box.left);
      row.right = Math.max(row.right, box.right);
    } else rows.push({ from: i, to: i + 1, ...edges(box) });
  });
  return rows;
}

const edges = ({ left, right, top, bottom }: Box): Box => ({ left, right, top, bottom });
const outside = (value: number, from: number, to: number) => Math.max(from - value, 0, value - to);

/**
 * The spot nearest a point: the middle of a character means the character, its edges and any
 * space the gap there. Null when the point is not near the text. Spots count the line's own
 * characters.
 */
export function spotAt(boxes: readonly CharBox[], x: number, y: number): Spot | null {
  let row: Row | null = null;
  for (const each of rowsOf(boxes))
    if (!row || outside(y, each.top, each.bottom) < outside(y, row.top, row.bottom)) row = each;
  if (!row) return null;
  const reach = (row.bottom - row.top) * REACH;
  if (outside(y, row.top, row.bottom) > reach || outside(x, row.left, row.right) > reach)
    return null;
  for (let i = row.from; i < row.to; i++) {
    const { left, right, space } = boxes[i]!;
    if (x >= right && i + 1 < row.to) continue;
    const edge = (right - left) * EDGE;
    if (space || x < left + edge) return gapSpot(i);
    return x > right - edge ? gapSpot(i + 1) : charSpot(i);
  }
  return null;
}

/** The character nearest a point, for painting a stretch: its place in the line. */
export function charAt(boxes: readonly CharBox[], x: number, y: number): number | null {
  let best: { i: number; dy: number; dx: number } | null = null;
  boxes.forEach((box, i) => {
    if (box.space) return;
    const dy = outside(y, box.top, box.bottom);
    const dx = outside(x, box.left, box.right);
    if (!best || dy < best.dy - 1 || (dy <= best.dy + 1 && dx < best.dx)) best = { i, dy, dx };
  });
  return (best as { i: number } | null)?.i ?? null;
}

/** The boxes that cover a stretch of characters, one for each row it is on. */
export function piecesOf(boxes: readonly CharBox[], { from, to }: Range): Box[] {
  return rowsOf(boxes).flatMap((row) => {
    let first = Math.max(from, row.from);
    let last = Math.min(to, row.to) - 1;
    while (first <= last && boxes[first]!.space) first++;
    while (last >= first && boxes[last]!.space) last--;
    if (first > last) return [];
    return [{ ...edges(row), left: boxes[first]!.left, right: boxes[last]!.right }];
  });
}

/**
 * Where the characters of a line are once it is put right: the ones that stayed, and in between
 * the right ones, which share the place of their swap. `places` has that of each swap.
 */
export function boxesRight(
  boxes: readonly CharBox[],
  swaps: readonly (Range & { now: string })[],
  places: readonly Box[],
): CharBox[] {
  const right: CharBox[] = [];
  let at = 0;
  swaps.forEach(({ from, to, now }, k) => {
    right.push(...boxes.slice(at, from), ...sharing(places[k]!, chars(now)));
    at = to;
  });
  return [...right, ...boxes.slice(at)];
}

/** Boxes for some characters that share one place between them. */
export function sharing(place: Box, letters: readonly string[]): CharBox[] {
  const each = (place.right - place.left) / letters.length;
  return letters.map((ch, i) => ({
    ...place,
    ...{ left: place.left + i * each, right: place.left + (i + 1) * each },
    space: isSpace(ch),
  }));
}

/** Where a gap is: a place on a row, and how wide the space there is, which may be nothing. */
export interface GapPlace {
  x: number;
  top: number;
  bottom: number;
  width: number;
}

/**
 * Where to draw the gap that a range of spaces, or none, stands for. A gap where a row ends has
 * two places: the end of that row, and the start of the next.
 */
export function gapPlaces(boxes: readonly CharBox[], { from, to }: Range): GapPlace[] {
  const rows = rowsOf(boxes);
  const before = from > 0 ? boxes[from - 1]! : null;
  const after = to < boxes.length ? boxes[to]! : null;
  const rowOf = (i: number) => rows.find((r) => i >= r.from && i < r.to)!;
  if (!before && !after) return [];
  if (before && after && rowOf(from - 1) === rowOf(to)) {
    const { top, bottom } = rowOf(to);
    const width = Math.max(0, after.left - before.right);
    return [{ x: (before.right + after.left) / 2, top, bottom, width }];
  }
  const places: GapPlace[] = [];
  for (const [box, i, side] of [
    [before, from - 1, 1],
    [after, to, -1],
  ] as const) {
    if (!box) continue;
    const { top, bottom } = rowOf(i);
    const away = (bottom - top) * 0.08;
    places.push({ x: side > 0 ? box.right + away : box.left - away, top, bottom, width: 0 });
  }
  return places;
}
