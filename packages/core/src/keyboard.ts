/** Keyboard facts a language can build from its layout, for typing slips. */

/**
 * The keys next to each letter on a keyboard: on its own row, and the touching keys on the
 * rows above and below. `rows` are the letter rows from the top, in small letters. Each row
 * sits a little to the right of the one above, so a key touches the key above it and the one
 * above and to the right. A key with no letter of the language still takes up its place, so
 * write a space (or its own mark) there; it is never given as a neighbour.
 */
export function keyNeighbours(rows: readonly string[]): Record<string, string> {
  const keys = rows.map((row) => [...row]);
  const isKey = (ch: string | undefined): ch is string => !!ch && /\p{L}/u.test(ch);
  const out: Record<string, string> = {};
  keys.forEach((row, r) => {
    row.forEach((key, c) => {
      if (!isKey(key)) return;
      const above = keys[r - 1];
      const below = keys[r + 1];
      out[key] = [row[c - 1], row[c + 1], above?.[c], above?.[c + 1], below?.[c - 1], below?.[c]]
        .filter(isKey)
        .join("");
    });
  });
  return out;
}
