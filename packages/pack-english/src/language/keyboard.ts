/**
 * The usual English keyboard (QWERTY). A fact about how English is typed, so it lives in the
 * language layer, where any game pack can use it.
 */

/** The rows of a QWERTY keyboard. */
const ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];

/**
 * The keys next to each letter on a QWERTY keyboard: on its own row, and the touching keys
 * on the rows above and below. Each row sits a little to the right of the one above, so a
 * key touches the key above it and the one above and to the right.
 */
export const NEIGHBOURS: Record<string, string> = (() => {
  const out: Record<string, string> = {};
  ROWS.forEach((row, r) => {
    [...row].forEach((key, c) => {
      const near = [row[c - 1], row[c + 1]];
      const above = ROWS[r - 1];
      if (above) near.push(above[c], above[c + 1]);
      const below = ROWS[r + 1];
      if (below) near.push(below[c - 1], below[c]);
      out[key] = near.filter(Boolean).join("");
    });
  });
  return out;
})();
