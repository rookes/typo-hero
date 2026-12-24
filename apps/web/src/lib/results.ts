/**
 * What the results screen shows, worked out from a finished game in any mode: the headline,
 * a few counts, the highlights, a row of splotches per clip or fruit with a card per typo, the
 * share text, and for Clips the full log for export.
 */
import {
  accuracyOf,
  type Game,
  type GamePack,
  type HuntResult,
  type Level,
  type MaterialRating,
  type RushResult,
} from "@typo-hero/core";
import { m } from "../paraglide/messages.js";
import { cardOf, type Mark, type TypoCard } from "./cards";
import { clipName, difficultyName } from "./difficulty";
import { highlightsOf, kindsOf, verdictOf, type Highlight, type KindScore } from "./highlights";
import { LEVELS, levelName } from "./levels";

/** A row of splotches: one clip (Clips), or one fruit (the other modes). */
export interface ReportRow {
  label: string;
  /** The fruit all its typos share, if they do. */
  level: Level | null;
  cards: TypoCard[];
}

/** Everything the results screen shows, for any mode. */
export interface Report {
  /** The hardest fruit caught, whose color the screen takes; null with no catch. */
  level: Level | null;
  /** A small line above the headline, such as "Rush" or "Daily climb #12". */
  kicker: string;
  /** The big number, and what it counts. */
  headline: string;
  headlineLabel: string;
  title: string;
  stats: { label: string; value: string; tone?: "good" | "bad" }[];
  highlights: Highlight[];
  kinds: KindScore[];
  /** What was played, such as "Moderate clip · Hard". */
  setting: string;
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

/** What was played: how hard the clip is, and the difficulty the player chose. */
export interface Setting {
  clip: Pick<MaterialRating, "rating">;
  difficulty: { id: string };
}
const settingText = ({ clip, difficulty }: Setting) =>
  m.results_setting({ clip: clipName(clip), difficulty: difficultyName(difficulty.id) });

/** The parts of a report that come from its typos alone, the same in every mode. */
function fromCards(cards: TypoCard[]) {
  const caught = cards.filter((c) => c.mark === "caught");
  return {
    level: caught.length ? (Math.max(...caught.map((c) => c.level)) as Level) : null,
    highlights: highlightsOf(cards),
    kinds: kindsOf(cards),
  };
}

const averageOf = (cards: TypoCard[]): string => {
  const times = cards.flatMap((c) => (c.reaction === null ? [] : [c.reaction]));
  if (!times.length) return "–";
  return m.seconds({ value: numberOf(times.reduce((a, b) => a + b, 0) / times.length, 1) });
};
const shareText = (share: number | null) => (share === null ? "–" : percentOf(share));

/** The share text: a heading, the rows of marks, then the mistakes. */
function shareOf(head: string[], rows: ReportRow[], foot: string[]): string {
  const lines = rows.map((r) => `${r.cards.map(symbol).join("") || "—"} ${r.label}`);
  return [`${m.app_name()} · ${head[0]}`, ...head.slice(1), ...lines, ...foot].join("\n");
}

/** Group typos into one row per fruit, easiest first. */
function byFruit(cards: TypoCard[]): ReportRow[] {
  return LEVELS.map((level) => ({
    label: levelName(level),
    level,
    cards: cards.filter((c) => c.level === level),
  })).filter((r) => r.cards.length);
}

const caughtOf = (cards: TypoCard[]) => cards.filter((c) => c.mark === "caught").length;

/** The results of a finished game of Clips. */
export function clipsReport(game: Game, pack: GamePack, setting: Setting): Report {
  const summary = game.finish();
  const rows: ReportRow[] = game.clips
    .map((clip, i) => ({
      label: m.results_clip({ number: i + 1 }),
      level: null,
      cards: clip.lines
        .filter((l) => l.played && l.edit && l.outcome)
        .map((l) =>
          cardOf(pack, {
            original: l.original,
            edit: l.edit!,
            reaction: l.outcome === "caught" ? l.reaction : null,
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
  const accuracy = accuracyOf({
    typos: typos.length,
    caught: summary.caught,
    wrongTaps: summary.falseAlarms + summary.wrongSpots,
  });
  const title = verdictOf(accuracy);
  const caughtText = m.share_caught({ caught: caughtOf(typos), total: typos.length });
  return {
    ...fromCards(typos),
    setting: settingText(setting),
    kicker: m.mode_clips(),
    headline: shareText(summary.percent),
    headlineLabel: summary.percent === null ? m.results_no_typos() : m.results_caught_share(),
    title,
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
    share: shareOf([m.mode_clips(), `${title} · ${caughtText}`], rows, [
      settingText(setting),
      falseAlarms,
      m.results_seed({ seed: game.session.seed }),
    ]),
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
  setting: Setting,
  daily: { number: number; practice: boolean } | null,
): Report {
  const cards = result.typos.map((t) =>
    cardOf(pack, { ...t, mark: t.outcome === "caught" ? "caught" : "missed" }),
  );
  const rows = byFruit(cards);
  const caught = caughtOf(cards);
  // Everyone's daily climb holds the same typos, so all of them count, reached or not.
  const total = daily ? result.planted : cards.length;
  const accuracy = accuracyOf({ typos: total, caught, wrongTaps: result.wrongTaps });
  const title = verdictOf(accuracy);
  const kicker = daily
    ? daily.practice
      ? m.daily_practice_title({ number: daily.number })
      : m.daily_title({ number: daily.number })
    : m.mode_rush();
  const falseAlarms = plural(result.wrongTaps, m.results_false_alarm_one, m.results_false_alarms_n);
  const note = [falseAlarms, ...(result.complete ? [] : [m.results_ended_early()])].join(" · ");
  const speed = result.seconds > 0 ? result.characters / result.seconds : 0;
  return {
    ...fromCards(cards),
    setting: settingText(setting),
    kicker,
    headline: `${caught}/${total}`,
    headlineLabel: m.results_caught_share(),
    title,
    stats: [
      { label: m.results_accuracy(), value: shareText(accuracy), tone: "good" },
      { label: m.results_streak(), value: String(result.streak) },
      { label: m.results_reaction(), value: averageOf(cards) },
      { label: m.results_speed(), value: numberOf(speed) },
    ],
    rows,
    note,
    share: shareOf([kicker, `${title} · ${m.share_caught({ caught, total })}`], rows, [
      settingText(setting),
      note,
    ]),
    details: [],
  };
}

/** The results of a Hunt. */
export function huntReport(result: HuntResult, pack: GamePack, setting: Setting): Report {
  const cards = result.typos.map((t) =>
    cardOf(pack, {
      ...t,
      mark: t.outcome,
      typed: t.outcome === "found" ? (t.typed ?? null) : null,
    }),
  );
  const rows = byFruit(cards);
  const pages = plural(result.pages, m.results_page_one, m.results_pages_n);
  const wrong = plural(result.wrongEdits, m.results_wrong_edit_one, m.results_wrong_edits_n);
  const accuracy = accuracyOf({
    typos: cards.length,
    caught: result.fixed,
    wrongTaps: result.wrongEdits,
  });
  return {
    ...fromCards(cards),
    setting: settingText(setting),
    kicker: m.mode_hunt(),
    headline: String(result.pages),
    headlineLabel: result.pages === 1 ? m.results_page_cleared() : m.results_pages_cleared(),
    title: verdictOf(accuracy),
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
      [settingText(setting), wrong],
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
      difficulty: game.session.difficulty,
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
