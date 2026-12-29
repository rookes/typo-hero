/**
 * How a Bulgarian line is split into words. The core's splitter breaks words at hyphens, but
 * some hyphenated words are one word with an entry of their own: г-н, по-добре. Those are
 * put back together when the dictionary lists them.
 */
import { type Lexicon, type Piece, segmentWords } from "@typo-hero/core";

export function segmentBulgarian(text: string, lexicon: Lexicon): Piece[] {
  const out: Piece[] = [];
  const pieces = segmentWords(text, "bg");
  for (let i = 0; i < pieces.length; i++) {
    const [first, hyphen, last] = [pieces[i]!, pieces[i + 1], pieces[i + 2]];
    if (hyphen?.text === "-" && first.end === hyphen.start && last?.start === hyphen.end) {
      const word = `${first.text}-${last.text}`;
      if (lexicon.has(word) || lexicon.has(word.toLowerCase())) {
        out.push({ text: word, start: first.start, end: last.end });
        i += 2;
        continue;
      }
    }
    out.push(first);
  }
  return out;
}
