/**
 * Names in the subtitles. A name has no one right spelling a player could know: 托 and 託 sound
 * the same, and so do Jon and John. A change that writes a name as something that sounds much
 * the same is therefore no typo. One that can be heard still is, and so is a dropped or doubled
 * character. A track lists its names (see `Track.names`).
 */
import type { LineView, RawEdit, RuleContext } from "./api/game-pack";
import type { Script } from "./api/language";
import type { Change } from "./edits";
import type { Lexicon } from "./lexicon";
import { originalWord, shownWord } from "./rulekit";
import { markUnitOf } from "./spots";
import { chars, isLetter } from "./text";

/** How far apart two texts may be on the sound measure, from 0 to 1, and still sound alike. */
const ALIKE = 0.25;

/** A track's names as its lines are read: in the dictionary's script, variants written one way. */
export function readNames(
  names: readonly string[],
  lexicon: Lexicon,
  scripts: readonly Script[],
): string[] {
  const written = names.flatMap((name) => [name, ...scripts.map((s) => s.toLexicon(name))]);
  return [...new Set(written.map((name) => lexicon.fold(name.trim())))].filter(Boolean);
}

/** True when an edit replaces characters of a name with others that sound much the same. */
export function respellsName(
  edit: RawEdit,
  line: LineView,
  ctx: Pick<RuleContext, "language" | "measures"> & { names: readonly string[] },
): boolean {
  if (!ctx.names.length || !edit.replacement || !ctx.measures.has("sound")) return false;
  const byWord = markUnitOf(ctx.language) === "word";
  if (!touchesName(edit, line, ctx.names, byWord)) return false;
  // Letters have no sound by themselves, so where words have spaces, whole words are compared.
  const was = byWord ? originalWord(edit, line) : line.chars.slice(edit.start, edit.end).join("");
  const now = byWord ? shownWord(edit, line) : edit.replacement;
  if (!was || !now) return false;
  // Without a known sound for both, nothing says they sound alike.
  if ([was, now].some((text) => ctx.measures.encode("sound", text) == null)) return false;
  return ctx.measures.distance("sound", was, now) <= ALIKE;
}

/** True when an edit changes a character of a name. With `byWord`, Al is not found in Also. */
function touchesName(
  { start, end }: Change,
  line: LineView,
  names: readonly string[],
  byWord: boolean,
): boolean {
  const text = line.lexicon.fold(line.text);
  return names.some((name) => {
    const size = chars(name).length;
    for (let at = text.indexOf(name); at >= 0; at = text.indexOf(name, at + 1)) {
      const from = chars(text.slice(0, at)).length;
      const to = from + size;
      const whole = !byWord || (!isLetter(line.chars[from - 1]) && !isLetter(line.chars[to]));
      if (whole && start < to && end > from) return true;
    }
    return false;
  });
}
