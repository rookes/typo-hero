/**
 * One typo on the results screen: how it went, the line around it, and what changed. Every
 * mode's results are built from these cards.
 */
import {
  changeOf,
  chars,
  levelOf,
  markUnitOf,
  type Change,
  type Edit,
  type GamePack,
  type Level,
  type PlayLine,
  type ProofScore,
  type Range,
  wordsOf,
} from "@typo-hero/core";
import { m } from "../paraglide/messages.js";
import { segmentSwaps } from "./play/swaps";

/** How a typo went: caught (in Hunt, fixed), found but not fixed, or missed. */
export type Mark = "caught" | "found" | "missed";

/**
 * A piece of a text put right: what it reads now, what the player saw or heard there if that was
 * something else, and how it was marked. A "wrong" piece was marked and had nothing wrong.
 */
export interface Piece {
  text: string;
  was?: string;
  mark: Mark | "wrong" | null;
}

/** A line as it should read, with the characters its typo changed as a piece of their own. */
export function markTypo(line: Pick<PlayLine, "original" | "edit">, mark: Mark): Piece[] {
  const { original, edit } = line;
  if (!edit) return [{ text: original, mark: null }];
  return markPart(original, { from: edit.start, to: edit.end }, edit.replacement, mark);
}

/** A line with one part of it marked, which the player saw or heard as `was`. */
export function markPart(line: string, { from, to }: Range, was: string, mark: Mark): Piece[] {
  const c = chars(line);
  const text = c.slice(from, to).join("");
  return [
    { text: c.slice(0, from).join(""), mark: null },
    { text, ...(was !== text && { was }), mark } as Piece,
    { text: c.slice(to).join(""), mark: null },
  ].filter((piece) => piece.mark || piece.text);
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
  /** The line as it should read, with the part in question marked. */
  pieces: Piece[];
  /** The change in short, such as "their → there". */
  change: string;
  /** What kind of typo it was, or how an ending was named. */
  kind: string;
  rating: number | null;
  at: LineTimes;
  /** What the player typed, when it was not the fix. */
  typed?: string | null;
  /** How an ending sounds, and how the player heard it, spelled out. */
  sounds?: Fix;
  /** In Proof, a card is a whole segment, with all of its typos. */
  segment?: SegmentCard;
  /** All that was heard for it, for a report, where that is more than its line. */
  heard?: SourceLine[];
}

/** A segment of a Proof: its text put right, its typos, and what it earned. */
export interface SegmentCard {
  /** How it starts, for a closed card. */
  text: string;
  typos: SegmentTypo[];
  points: string;
  time: string;
  /** Every typo was marked and nothing else. */
  perfect: boolean;
  /** The lines were heard just once, and no word was looked up in a language that offers it. */
  first: boolean;
  unaided: boolean;
}

/** A change on its own: what was shown or heard, and what is right. Either may be empty. */
export interface Fix {
  was: string;
  now: string;
}

/** One of a segment's typos. */
export interface SegmentTypo extends Fix {
  mark: Mark;
  kind: string;
}

/**
 * A typo as a change on its own. Where a language has spaces between its words, that is the
 * words it touches, since a few letters would say little without the rest.
 */
export function fixOf(
  { language }: Pick<GamePack, "language">,
  original: string,
  edit: Change,
): Fix {
  const { start, end, replacement } = edit;
  const touched =
    markUnitOf(language) === "word"
      ? wordsOf(original).filter((word) => word.from <= end && start <= word.to)
      : [];
  const from = Math.min(start, ...touched.map((word) => word.from));
  const to = Math.max(end, ...touched.map((word) => word.to));
  const c = chars(original);
  const part = (a: number, b: number) => c.slice(a, b).join("");
  return { was: part(from, start) + replacement + part(end, to), now: part(from, to) };
}

/** A segment's text put right, with every mark on it. */
export function segmentPieces(
  score: Pick<ProofScore, "text" | "original" | "typos" | "wrong">,
): Piece[] {
  const text = chars(score.text);
  const pieces: Piece[] = [];
  let at = 0;
  const plain = (to: number) => {
    if (to > at) pieces.push({ text: text.slice(at, to).join(""), mark: null });
    at = Math.max(at, to);
  };
  const wrong = [...score.wrong];
  /** Text that was right, up to a place: some of it may have been marked by mistake. */
  const keep = (to: number) => {
    while (wrong[0] && wrong[0].from <= to) {
      const { from, to: end } = wrong[0];
      // A mark that runs into a swap goes on after it.
      if (end > to) {
        if (from < to) mark(from, to);
        break;
      }
      wrong.shift();
      if (from === end || end > at) mark(from, end);
    }
    plain(to);
  };
  const mark = (from: number, to: number) => {
    plain(from);
    pieces.push({ text: text.slice(at, to).join(""), mark: "wrong" });
    at = Math.max(at, to);
  };
  for (const { from, to, was, now, look } of segmentSwaps(score)) {
    keep(from);
    pieces.push({ text: now, ...(was && { was }), mark: look });
    at = to;
  }
  keep(text.length);
  return pieces;
}

/** The pieces of each line of a text put right, without the breaks between them. */
export function linesOf(pieces: readonly Piece[]): Piece[][] {
  const lines: Piece[][] = [[]];
  for (const piece of pieces)
    piece.text.split("\n").forEach((text, i) => {
      if (i) lines.push([]);
      // What was there before is shown once, with the first of a piece that goes on.
      const { was, ...rest } = piece;
      if (text || (!i && was) || (piece.mark && !piece.text))
        lines.at(-1)!.push({ ...rest, text, ...(!i && was !== undefined && { was }) });
    });
  return lines.filter((line) => line.length);
}

/** A line of the subtitles that can be reported. */
export interface SourceLine {
  text: string;
  at: LineTimes;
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

/** What a pack calls a kind of typo. */
export const kindOf = (pack: GamePack, { kind }: Pick<Edit, "kind">): string =>
  pack.kinds.find((k) => k.id === kind)?.label ?? kind;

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
    pieces: markTypo(typo, typo.mark),
    kind: kindOf(pack, typo.edit),
    change: changeText(typo.original, typo.edit),
    rating: typo.edit.difficulty,
    at: { start: typo.start, end: typo.end },
    reaction: typo.reaction ?? null,
    typed: typo.typed ?? null,
  };
}
