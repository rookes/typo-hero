/**
 * Names in the subtitles. A name has no one right spelling a player could know: 托 and 託 sound
 * the same, and so do Jon and John. So nothing in one is ever changed, and a mark on one counts
 * for nothing. A track lists its names (see `Track.names`).
 */
import type { LineView } from "./api/game-pack";
import type { Language, Script } from "./api/language";
import type { Change, Range } from "./edits";
import type { Lexicon } from "./lexicon";
import { markUnitOf } from "./spots";
import { chars, isLetter } from "./text";

/** What finding names needs to know of a track (see `TrackContext`). */
export interface NameContext {
  names: readonly string[];
  language: Pick<Language, "wordBreaks">;
  lexicon: Lexicon;
}

/** A track's names as its lines are read: in the dictionary's script, variants written one way. */
export function readNames(
  names: readonly string[],
  lexicon: Lexicon,
  scripts: readonly Script[],
): string[] {
  const written = names.flatMap((name) => [name, ...scripts.map((s) => s.toLexicon(name))]);
  return [...new Set(written.map((name) => lexicon.fold(name.trim())))].filter(Boolean);
}

/**
 * Where the names are in a text that is in the dictionary's script, in order. Names that overlap
 * are one. In a language written with spaces a name is a whole word, so Al is not found in Also.
 */
export function namesIn(text: string, { names, language, lexicon }: NameContext): Range[] {
  if (!names.length) return [];
  const byWord = markUnitOf(language) === "word";
  const read = lexicon.fold(text);
  const c = chars(read);
  const found: Range[] = [];
  for (const name of names)
    for (let at = read.indexOf(name); at >= 0; at = read.indexOf(name, at + 1)) {
      const from = chars(read.slice(0, at)).length;
      const to = from + chars(name).length;
      if (!byWord || (!isLetter(c[from - 1]) && !isLetter(c[to]))) found.push({ from, to });
    }
  const joined: Range[] = [];
  for (const range of found.sort((a, b) => a.from - b.from)) {
    const last = joined.at(-1);
    if (last && range.from < last.to) last.to = Math.max(last.to, range.to);
    else joined.push(range);
  }
  return joined;
}

/**
 * True when an edit changes a name, or may seem to. Beside a name, that is text added or dropped
 * that matches its edge, as nobody can tell which copy is the extra one, and in a language
 * written with spaces, a letter that would join its word.
 */
export function touchesName(edit: Change, line: LineView, ctx: NameContext): boolean {
  const { start, end } = edit;
  const byWord = markUnitOf(ctx.language) === "word";
  const was = line.chars.slice(start, end);
  const now = chars(edit.replacement);
  /** What was only added, or only dropped. */
  const block = !was.length ? now : !now.length ? was : [];
  return namesIn(line.text, ctx).some(({ from, to }) => {
    if (start === to)
      return block.at(-1) === line.chars[to - 1] || (byWord && isLetter(now[0] ?? line.chars[end]));
    if (end === from)
      return (
        block[0] === line.chars[from] || (byWord && isLetter(now.at(-1) ?? line.chars[start - 1]))
      );
    return start < to && end > from;
  });
}
