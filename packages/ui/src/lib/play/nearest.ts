/**
 * Finds the letter nearest a click, so a click in the space around a line's text still lands
 * on a word. The browser's own caretPositionFromPoint only works on top of the text itself,
 * which is why this small search is written by hand.
 */

/** A letter's place in its line and its box on screen. */
export interface LetterBox {
  index: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** How far a point lies outside a range, or 0 inside it. */
const outside = (value: number, from: number, to: number) => Math.max(from - value, 0, value - to);

/**
 * The index of the letter nearest the point (x, y), or null when there are no letters. The
 * nearest row of text wins first, then the nearest letter along it, so a click above a
 * wrapped line picks from its first row.
 */
export function nearestLetter(letters: readonly LetterBox[], x: number, y: number): number | null {
  let best: { index: number; dy: number; dx: number } | null = null;
  for (const box of letters) {
    const dy = outside(y, box.top, box.bottom);
    const dx = outside(x, box.left, box.right);
    // Letters on one row can differ by a pixel or so, so a small difference counts as a tie.
    if (!best || dy < best.dy - 1 || (Math.abs(dy - best.dy) <= 1 && dx < best.dx)) {
      best = { index: box.index, dy, dx };
    }
  }
  return best?.index ?? null;
}
