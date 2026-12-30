/**
 * Edits: the one shape every typo takes, and how a player's change to a line is judged.
 *
 * An edit replaces the characters from `start` up to (not including) `end` in the original
 * line with `replacement`. Inserting uses start === end; dropping uses an empty replacement.
 */
import { chars } from "./text";

/** The smallest description of a change to a line. */
export interface Change {
  start: number;
  end: number;
  replacement: string;
}

/** A range of characters, from `from` up to (not including) `to`. */
export interface Range {
  from: number;
  to: number;
}

/**
 * A line as text, or already split into its characters, which saves splitting it again for
 * each of the many changes tried on one line.
 */
type Line = string | readonly string[];
const split = (line: Line): readonly string[] => (typeof line === "string" ? chars(line) : line);

/** Apply a change to a line. */
export function applyEdit(line: Line, edit: Change): string {
  const c = split(line);
  return c.slice(0, edit.start).join("") + edit.replacement + c.slice(edit.end).join("");
}

/**
 * The characters of the shown line that count as a correct tap: the new characters, or for
 * dropped text, the characters on either side of the gap.
 */
export function hitZone(edit: Change, shownLength: number): Range {
  const added = chars(edit.replacement).length;
  if (added > 0) return { from: edit.start, to: edit.start + added };
  return { from: Math.max(0, edit.start - 1), to: Math.min(shownLength, edit.start + 1) };
}

/** True when the character at `index` of the shown line is inside the typo's hit zone. */
export function isHit(edit: Change, shown: string, index: number): boolean {
  const zone = hitZone(edit, chars(shown).length);
  return index >= zone.from && index < zone.to;
}

/** A change, with the text it relies on, if any (see `Suggestion.keeps`). */
type Relying = Change & { keeps?: Range };

/**
 * True when neither of two changes to a line touches the text the other relies on. With 陽 added
 * to 太, changing 太 to 大 would leave 大陽, which nobody would type.
 */
export function canShareLine(a: Relying, b: Relying): boolean {
  const breaks = (change: Change, keeps?: Range) =>
    !!keeps && change.start < keeps.to && change.end > keeps.from;
  return !breaks(a, b.keeps) && !breaks(b, a.keeps);
}

const normalize = (text: string) => text.replace(/\s+/g, " ").trim();

/**
 * A fix is right when it matches the original line, ignoring differences in spacing. A
 * standard can supply its own test (`StandardView.same`), which also accepts variant forms.
 */
export const checkFix = (original: string, typed: string): boolean =>
  normalize(original) === normalize(typed);

/** Whether a typed line counts as the original: `checkFix`, or a standard's own test. */
export type SameLine = (original: string, typed: string) => boolean;

/** What an edit changed, as data for the app to put into words. */
export interface ChangeParts {
  /** The original text that was replaced or dropped; empty when text was added. */
  was: string;
  /** The text put in its place; empty when text was dropped. */
  now: string;
  /** The character after the edit, or null at the end of the line. */
  next: string | null;
}

/** The parts of an edit: "their" became "there", or "the" was added before "c". */
export function changeOf(text: string, edit: Change): ChangeParts {
  const c = chars(text);
  return {
    was: c.slice(edit.start, edit.end).join(""),
    now: edit.replacement,
    next: c[edit.end] ?? null,
  };
}

/** Basic checks every planted edit must pass: in range, and it changes something. */
export function isValid(line: Line, edit: Change): boolean {
  const c = split(line);
  const n = c.length;
  if (!Number.isInteger(edit.start) || !Number.isInteger(edit.end)) return false;
  if (edit.start < 0 || edit.end < edit.start || edit.end > n) return false;
  if (typeof edit.replacement !== "string") return false;
  if (c.slice(edit.start, edit.end).join("") === edit.replacement) return false;
  return applyEdit(c, edit).trim() !== "";
}

/**
 * Shrink an edit to the characters that actually change, so "they're → there're" becomes
 * "y → r" and the hit zone covers only what the player should tap.
 */
export function tighten<E extends Change>(line: Line, edit: E): E {
  const c = split(line);
  const was = c.slice(edit.start, edit.end);
  const now = chars(edit.replacement);
  let head = 0;
  while (head < was.length && head < now.length && was[head] === now[head]) head++;
  let tail = 0;
  while (
    tail < was.length - head &&
    tail < now.length - head &&
    was[was.length - 1 - tail] === now[now.length - 1 - tail]
  )
    tail++;
  return {
    ...edit,
    start: edit.start + head,
    end: edit.end - tail,
    replacement: now.slice(head, now.length - tail).join(""),
  };
}

/**
 * The part of `before` that differs from `after`, as a range in `before`, or null when they
 * are the same. A pure insertion gives from === to.
 */
export function changedRange(before: string, after: string): Range | null {
  const a = chars(before);
  const b = chars(after);
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head++;
  if (head === a.length && head === b.length) return null;
  let tail = 0;
  while (
    tail < a.length - head &&
    tail < b.length - head &&
    a[a.length - 1 - tail] === b[b.length - 1 - tail]
  )
    tail++;
  return { from: head, to: a.length - tail };
}

/** What a finished edit of a line amounted to. */
export type Result = "catch" | "wrong-spot" | "false-alarm" | "none";

export interface Verdict {
  result: Result;
  /** Whether the original line was restored; null when nothing was typed. */
  fixed: boolean | null;
}

/** A line as the judge sees it. `edit` is null when the line has no typo left to find. */
export interface JudgedLine {
  original: string;
  shown: string;
  edit: Change | null;
}

/**
 * Judge a player's finished edit of a shown line.
 *
 * - `edited` is the line's text when the player finished.
 * - `marked` is the selected range, used when nothing was typed: selecting the typo counts.
 *
 * A change that restores the original (by `same`) is a catch. Otherwise the change must overlap the typo
 * and be about as small as it is, so selecting or retyping the whole line does not count.
 */
export function judgeEdit(
  line: JudgedLine,
  edited: string,
  marked: Range | null = null,
  same: SameLine = checkFix,
): Verdict {
  const typed = edited !== line.shown;
  let range = typed
    ? changedRange(line.shown, edited)
    : marked && marked.to > marked.from
      ? marked
      : null;
  if (!range) return { result: "none", fixed: null };
  const length = chars(line.shown).length;
  if (range.from === range.to)
    range = { from: Math.max(0, range.from - 1), to: Math.min(length, range.to + 1) };
  if (!line.edit) return { result: "false-alarm", fixed: null };
  const fixed = typed ? same(line.original, edited) : null;
  if (fixed) return { result: "catch", fixed };
  const zone = hitZone(line.edit, length);
  const overlaps = range.from < zone.to && zone.from < range.to;
  const tight = range.to - range.from <= Math.max(3, zone.to - zone.from + 2);
  return overlaps && tight ? { result: "catch", fixed } : { result: "wrong-spot", fixed: null };
}
