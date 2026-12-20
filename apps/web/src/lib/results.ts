/**
 * What the results screen shows, worked out from a finished game in any mode: the headline,
 * a few counts, a row of splotches per clip or level with a card per typo, the share text,
 * and for Clips the full log for export.
 */
import {
  changeOf,
  chars,
  type Change,
  type Edit,
  type Game,
  type GamePack,
  type HuntResult,
  type Level,
  type PlayLine,
  type RushResult,
} from "@typo-hero/core";
import { m } from "../paraglide/messages.js";
import { levelName } from "./levels";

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
  if (!was)
    return next ? m.results_change_added({ now, next }) : m.results_change_added_end({ now });
  if (!now) return m.results_change_dropped({ was });
  return m.results_change({ was, now });
}

/** A typo's difficulty as the nearest level's fruit. */
export const levelOf = (difficulty: number): Level =>
  Math.min(5, Math.max(1, Math.round(difficulty))) as Level;

/** How a typo went: caught (in Hunt, fixed), found but not fixed, or missed. */
export type Mark = "caught" | "found" | "missed";

/** One typo on the results screen: a splotch in its row and a card in the list. */
export interface TypoCard {
  /** The level whose color its splotch takes. */
  level: Level;
  mark: Mark;
  /** The line as it should read, with the typo's characters picked out. */
  line: MarkedLine;
  /** The line as the player saw it, with the typo planted. */
  shown: MarkedLine;
  kind: string;
  change: string;
  /** The typo's own rating, and the level nearest it. */
  rating: number;
  fruit: Level;
  /** What the player typed, when it was not the fix. */
  typed: string | null;
}

/** A row of splotches: one clip (Clips) or one level (the other modes). */
export interface ReportRow {
  label: string;
  level: Level;
  cards: TypoCard[];
}

/** Everything the results screen shows, for any mode. */
export interface Report {
  /** The level whose color the screen takes. */
  level: Level;
  /** A small line above the headline, such as "Rush" or "Daily climb #12". */
  kicker: string;
  /** The big number, and what it counts. */
  headline: string;
  headlineLabel: string;
  title: string;
  stats: { label: string; value: string; tone?: "good" | "bad" }[];
  rows: ReportRow[];
  /** Mistakes in one line, such as "2 false alarms". */
  note: string;
  share: string;
  /** Extra counts for Details, with zeros left out. */
  details: { label: string; value: string }[];
}

/**
 * The share text's mark for a typo: full when caught, half when found but not fixed, empty
 * when missed. Plain shapes rather than emoji, so they look the same everywhere; the share
 * image carries the colors.
 */
export const MARKS: Record<Mark, string> = { caught: "●", found: "◐", missed: "○" };
const symbol = (card: Pick<TypoCard, "mark">) => MARKS[card.mark];

const plural = (n: number, one: () => string, many: (p: { count: number }) => string) =>
  n === 1 ? one() : many({ count: n });

const percentOf = (share: number) =>
  new Intl.NumberFormat(undefined, { style: "percent" }).format(share);
const numberOf = (value: number, digits = 0) =>
  new Intl.NumberFormat(undefined, {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  }).format(value);

/** Seconds as "1:05", or "42 s" under a minute. */
export function clock(seconds: number) {
  if (seconds < 60) return m.seconds({ value: numberOf(seconds) });
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** A typo's card. */
function cardOf(
  pack: GamePack,
  typo: { original: string; edit: Edit; level: Level; mark: Mark; typed?: string | null },
): TypoCard {
  return {
    level: typo.level,
    mark: typo.mark,
    line: markTypo({ original: typo.original, edit: typo.edit }),
    shown: markShown({ original: typo.original, edit: typo.edit }),
    kind: pack.kinds.find((k) => k.id === typo.edit.kind)?.label ?? typo.edit.kind,
    change: changeText(typo.original, typo.edit),
    rating: typo.edit.difficulty,
    fruit: levelOf(typo.edit.difficulty),
    typed: typo.typed ?? null,
  };
}

/** The share text: a heading, the rows of marks, then the mistakes. */
function shareOf(head: string[], rows: ReportRow[], foot: string[]): string {
  const lines = rows.map((r) => `${r.cards.map(symbol).join("") || "—"} ${r.label}`);
  return [`${m.app_name()} · ${head[0]}`, ...head.slice(1), ...lines, ...foot].join("\n");
}

/** Group typos into one row per level, in level order. */
function byLevel(cards: TypoCard[]): ReportRow[] {
  return ([1, 2, 3, 4, 5] as Level[])
    .map((level) => ({
      label: levelName(level),
      level,
      cards: cards.filter((c) => c.level === level),
    }))
    .filter((r) => r.cards.length);
}

const caughtOf = (cards: TypoCard[]) => cards.filter((c) => c.mark === "caught").length;

/** The results of a finished game of Clips. */
export function clipsReport(game: Game, pack: GamePack): Report {
  const summary = game.finish();
  const level = game.session.level;
  const rows: ReportRow[] = game.clips
    .map((clip, i) => ({
      label: m.results_clip({ number: i + 1 }),
      level,
      cards: clip.lines
        .filter((l) => l.played && l.edit && l.outcome)
        .map((l) =>
          cardOf(pack, {
            original: l.original,
            edit: l.edit!,
            level,
            mark: l.outcome === "caught" ? "caught" : "missed",
            typed: l.fixed === false ? l.typed : null,
          }),
        ),
    }))
    .filter((r) => r.cards.length);
  const typos = rows.flatMap((r) => r.cards);
  const falseAlarms = plural(
    summary.falseAlarms,
    m.results_false_alarm_one,
    m.results_false_alarms_n,
  );
  return {
    level,
    kicker: m.mode_clips(),
    headline: summary.percent === null ? "–" : percentOf(summary.percent),
    headlineLabel: summary.percent === null ? m.results_no_typos() : m.results_caught_share(),
    title: m.results_played({ fruit: levelName(level) }),
    stats: [
      { label: m.results_caught(), value: String(summary.caught), tone: "good" },
      { label: m.results_missed(), value: String(summary.missed), tone: "bad" },
      { label: m.results_time(), value: clock(summary.seconds) },
      {
        label: m.results_per_char(),
        value:
          summary.perCharacter === null
            ? "–"
            : m.seconds({ value: numberOf(summary.perCharacter, 2) }),
      },
    ],
    rows,
    note: falseAlarms,
    share: shareOf(
      [levelName(level), m.share_caught({ caught: caughtOf(typos), total: typos.length })],
      rows,
      [falseAlarms, m.results_seed({ seed: game.session.seed })],
    ),
    details: [
      { label: m.results_wrong_spots(), value: summary.wrongSpots },
      { label: m.results_idle(), value: summary.idleStops },
      { label: m.results_fixes(), value: summary.correctFixes },
      { label: m.results_rare_finds(), value: summary.rareFinds },
    ]
      .filter((d) => d.value > 0)
      .map((d) => ({ label: d.label, value: String(d.value) }))
      .concat(
        summary.averageReaction === null
          ? []
          : [
              {
                label: m.results_reaction(),
                value: m.seconds({ value: numberOf(summary.averageReaction, 1) }),
              },
            ],
      ),
  };
}

/** The results of a Rush or a daily climb. */
export function rushReport(
  result: RushResult,
  pack: GamePack,
  daily: { number: number; practice: boolean } | null,
): Report {
  const cards = result.typos.map((t) =>
    cardOf(pack, { ...t, mark: t.outcome === "caught" ? "caught" : "missed" }),
  );
  const rows = byLevel(cards);
  const caught = caughtOf(cards);
  const title =
    result.cleared && result.reached === 5
      ? m.results_through_plum()
      : m.results_reached({ fruit: levelName(result.reached) });
  const kicker = daily
    ? daily.practice
      ? m.daily_practice_title({ number: daily.number })
      : m.daily_title({ number: daily.number })
    : m.mode_rush();
  const falseAlarms = plural(result.wrongTaps, m.results_false_alarm_one, m.results_false_alarms_n);
  const speed = result.seconds > 0 ? result.characters / result.seconds : 0;
  return {
    level: result.reached,
    kicker,
    headline: `${caught}/${cards.length}`,
    headlineLabel: m.results_caught_share(),
    title,
    stats: [
      { label: m.results_caught(), value: String(caught), tone: "good" },
      { label: m.results_missed(), value: String(cards.length - caught), tone: "bad" },
      { label: m.results_streak(), value: String(result.streak) },
      { label: m.results_speed(), value: numberOf(speed) },
    ],
    rows,
    note: falseAlarms,
    share: shareOf(
      [kicker, `${title} · ${m.share_caught({ caught, total: cards.length })}`],
      rows,
      [falseAlarms],
    ),
    details: [],
  };
}

/** The results of a Hunt. */
export function huntReport(result: HuntResult, pack: GamePack): Report {
  const cards = result.typos.map((t) =>
    cardOf(pack, {
      ...t,
      mark: t.outcome,
      typed: t.outcome === "found" ? (t.typed ?? null) : null,
    }),
  );
  const rows = byLevel(cards);
  const pages = plural(result.pages, m.results_page_one, m.results_pages_n);
  const wrong = plural(result.wrongEdits, m.results_wrong_edit_one, m.results_wrong_edits_n);
  return {
    level: result.reached,
    kicker: m.mode_hunt(),
    headline: String(result.pages),
    headlineLabel: result.pages === 1 ? m.results_page_cleared() : m.results_pages_cleared(),
    title: m.results_reached({ fruit: levelName(result.reached) }),
    stats: [
      { label: m.results_found(), value: String(result.found), tone: "good" },
      { label: m.results_fixed(), value: String(result.fixed), tone: "good" },
      { label: m.results_wrong_edits(), value: String(result.wrongEdits), tone: "bad" },
    ],
    rows,
    note: wrong,
    share: shareOf(
      [m.mode_hunt(), `${pages} · ${m.share_fixed({ fixed: result.fixed, total: cards.length })}`],
      rows,
      [wrong],
    ),
    details: [],
  };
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
