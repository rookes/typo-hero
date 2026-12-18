/**
 * What the results screen shows, worked out from a finished game: the summary, the lines
 * grouped by clip with each typo marked, and the full log for export.
 */
import {
  changeOf,
  chars,
  type Change,
  type Game,
  type GamePack,
  type Level,
  type PlayLine,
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

/** A typo's change in words, such as "their → there" or "+the before c". */
export function changeText(original: string, edit: Change): string {
  const { was, now, next } = changeOf(original, edit);
  if (!was)
    return next ? m.results_change_added({ now, next }) : m.results_change_added_end({ now });
  if (!now) return m.results_change_dropped({ was });
  return m.results_change({ was, now });
}

/** A typo's difficulty as the nearest level's fruit. */
export const levelOf = (difficulty: number): Level =>
  Math.min(5, Math.max(1, Math.round(difficulty))) as Level;

export interface TypoRow {
  line: PlayLine;
  kind: string;
  level: Level;
  change: string;
}

/** The results of a finished game. */
export function resultsOf(game: Game, pack: GamePack) {
  const summary = game.finish();
  const clips = game.clips
    .map((clip, i) => ({
      number: i + 1,
      skipped: clip.skipped,
      lines: clip.lines.filter((l) => l.played),
    }))
    .filter((c) => c.lines.length);
  const lines = clips.flatMap((c) => c.lines);
  const longest = Math.max(1, ...lines.map((l) => l.time));
  const kindName = (id: string) => pack.kinds.find((k) => k.id === id)?.label ?? id;
  const typos: TypoRow[] = lines
    .filter((l) => l.edit && l.outcome)
    .map((line) => ({
      line,
      kind: kindName(line.edit!.kind),
      level: levelOf(line.edit!.difficulty),
      change: changeText(line.original, line.edit!),
    }));
  return { summary, clips, longest, typos };
}

/** Everything about a session, for saving as JSON. */
export function exportLog(game: Game, source: { id: string; title: string }) {
  return {
    app: "typo-hero",
    format: 1,
    played: new Date().toISOString(),
    source,
    session: {
      seed: game.session.seed,
      level: game.session.level,
      pack: game.session.pack,
      standard: game.session.standard,
    },
    summary: game.finish(),
    log: game.log,
    lines: game.played().map((l) => ({
      index: l.index,
      start: l.start,
      end: l.end,
      original: l.original,
      shown: l.shown,
      edit: l.edit,
      outcome: l.outcome,
      attempts: l.attempts,
      reaction: l.reaction,
      fixed: l.fixed,
      typed: l.typed,
      rare: l.rare,
      time: Math.round(l.time),
    })),
  };
}
