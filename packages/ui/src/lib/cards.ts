/**
 * One typo on the results screen: how it went, the line around it, and what changed. Every
 * mode's results are built from these cards.
 */
import {
  changeOf,
  chars,
  levelOf,
  type Change,
  type Edit,
  type GamePack,
  type Level,
  type PlayLine,
  type Range,
} from "@typo-hero/core";
import { m } from "../paraglide/messages.js";

/** A line split around its typo, as it should read. `gap` marks a typo that added text. */
export interface MarkedLine {
  before: string;
  typo: string;
  after: string;
  gap: boolean;
}

/** The original line with the characters the typo changed picked out. */
export function markTypo(line: Pick<PlayLine, "original" | "edit">): MarkedLine {
  const c = chars(line.original);
  if (!line.edit) return { before: line.original, typo: "", after: "", gap: false };
  const { start, end } = line.edit;
  return {
    before: c.slice(0, start).join(""),
    typo: c.slice(start, end).join(""),
    after: c.slice(end).join(""),
    gap: start === end,
  };
}

/**
 * The line as the player saw it, with the typo's new characters picked out. `gap` marks a
 * typo that dropped text: nothing is there to pick out, only the place it was.
 */
export function markShown(line: Pick<PlayLine, "original" | "edit">): MarkedLine {
  const c = chars(line.original);
  if (!line.edit) return { before: line.original, typo: "", after: "", gap: false };
  const { start, end, replacement } = line.edit;
  return {
    before: c.slice(0, start).join(""),
    typo: replacement,
    after: c.slice(end).join(""),
    gap: replacement === "",
  };
}

/** A typo's change in words, such as "their → there" or "+the before c". */
export function changeText(original: string, edit: Change): string {
  const { was, now, next } = changeOf(original, edit);
  if (!was) {
    if (next === null) return m.results_change_added_end({ now });
    // A whole word before a space needs no place: the space says nothing.
    return next.trim()
      ? m.results_change_added({ now, next })
      : m.results_change_added_word({ now: now.trim() });
  }
  if (!now) return m.results_change_dropped({ was });
  return m.results_change({ was, now });
}

/** How a typo went: caught (in Hunt, fixed), found but not fixed, or missed. */
export type Mark = "caught" | "found" | "missed";

/** When a line is said, in seconds of its media. */
export interface LineTimes {
  start: number;
  end: number;
}

/**
 * One thing to find on the results screen, a typo or the ending of a line: a splotch in its
 * row and a card in the list.
 */
export interface ResultCard {
  /** Its fruit, or null for an ending, which has none. */
  level: Level | null;
  /** An ending's tone color, from 1 (see tones.ts). */
  tone?: number | null;
  mark: Mark;
  /** The line as it should read, with the characters in question picked out. */
  line: MarkedLine;
  /** The line as the player saw it, or as they heard it. */
  shown: MarkedLine;
  /** The change in short, such as "their → there". */
  change: string;
  /** What kind of typo it was, or how an ending was named. */
  kind: string;
  rating: number | null;
  at: LineTimes;
  /** What the player typed, when it was not the fix. */
  typed?: string | null;
  /** In Proof, a card is a whole segment, with all of its typos. */
  segment?: SegmentCard;
}

/** A piece of a segment's text, and how it was marked, if it was or should have been. */
export interface Piece {
  text: string;
  mark: Mark | "wrong" | null;
}

/** A segment of a Proof: its typos, and its text in pieces, as it was shown and as it should read. */
export interface SegmentCard {
  /** How it starts, for a closed card. */
  text: string;
  typos: { change: string; mark: Mark; kind: string }[];
  shown: Piece[];
  right: Piece[];
  /** What it earned and the time it took, in words. */
  earned: string;
}

/** Split a text at some ranges. Pieces of no text stay, since they mark a gap. */
export function piecesOf(
  text: string,
  marks: readonly (Range & { mark: Exclude<Piece["mark"], null> })[],
): Piece[] {
  const c = chars(text);
  const pieces: Piece[] = [];
  let at = 0;
  const plain = (to: number) => {
    if (to > at) pieces.push({ text: c.slice(at, to).join(""), mark: null });
    at = Math.max(at, to);
  };
  for (const { from, to, mark } of [...marks].sort((a, b) => a.from - b.from || a.to - b.to)) {
    // Two marks never cover the same text. If they meet, the first keeps it.
    if (from < at) continue;
    plain(from);
    pieces.push({ text: c.slice(from, to).join(""), mark });
    at = to;
  }
  plain(c.length);
  return pieces;
}

/** One typo on the results screen. */
export interface TypoCard extends ResultCard {
  /** Its fruit: the level nearest its rating. */
  level: Level;
  rating: number;
  /** Seconds from its line appearing to the catch, where the mode times it. */
  reaction: number | null;
  /** What the player typed, when it was not the fix. */
  typed: string | null;
}

/** A typo's card. */
export function cardOf(
  pack: GamePack,
  typo: {
    original: string;
    start: number;
    end: number;
    edit: Edit;
    mark: Mark;
    typed?: string | null;
    reaction?: number | null;
  },
): TypoCard {
  return {
    level: levelOf(typo.edit.difficulty),
    mark: typo.mark,
    line: markTypo({ original: typo.original, edit: typo.edit }),
    shown: markShown({ original: typo.original, edit: typo.edit }),
    kind: pack.kinds.find((k) => k.id === typo.edit.kind)?.label ?? typo.edit.kind,
    change: changeText(typo.original, typo.edit),
    rating: typo.edit.difficulty,
    at: { start: typo.start, end: typo.end },
    reaction: typo.reaction ?? null,
    typed: typo.typed ?? null,
  };
}
