/**
 * What the results screen shows, worked out from a finished game in any mode: the headline,
 * a few counts, the highlights, a row of splotches per clip or fruit with a card per typo, the
 * share text, and for Clips the full log for export.
 */
import {
  accuracyOf,
  chars,
  type Game,
  type GamePack,
  type HuntResult,
  type LastWordResult,
  type Level,
  type MaterialRating,
  type ParticleChart,
  type ParticleHistory,
  type ProofResult,
  type ProofScore,
  type RushResult,
} from "@typo-hero/core";
import { m } from "../paraglide/messages.js";
import {
  cardOf,
  changeText,
  type Mark,
  type MarkedLine,
  piecesOf,
  type ResultCard,
  type TypoCard,
} from "./cards";
import { dayTitle, type Day } from "./daily";
import { clipName, difficultyName } from "./difficulty";
import { highlightsOf, kindsOf, verdictOf, type Highlight, type KindScore } from "./highlights";
import { LEVELS, levelName } from "./levels";
import { isNamed } from "./particles";
import { markOf } from "./play/last-word";
import { segmentMark } from "./play/proof";
import { lastTone } from "./tones";

/**
 * A row of splotches: one clip (Clips), one fruit, or in Proof every segment, which needs no label.
 */
export interface ReportRow {
  label: string;
  /** The fruit all its typos share, if they do. */
  level: Level | null;
  cards: ResultCard[];
}

/** What the results call things, where a mode has its own words. */
export interface ReportWords {
  /** The heading above the splotches. */
  heading: string;
  /** What each mark means. */
  marks: Record<Mark, string>;
  /** The two versions of a line: as the player saw or heard it, and as it should read. */
  shown: string;
  line: string;
}

/** The particles of a round of Last Word: the chart, and what the round added to it. */
export interface ParticleReport {
  chart: ParticleChart;
  history: ParticleHistory;
  /** Named on a first guess for the first time in this round. */
  fresh: string[];
  heardAs: LastWordResult["heardAs"];
}

/** Everything the results screen shows, for any mode. */
export interface Report {
  /** The hardest fruit caught, whose color the screen takes; null with no catch. */
  level: Level | null;
  /** In Last Word, the tone of the last ending named at once, whose color the screen takes. */
  tone?: number | null;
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
  words: ReportWords;
  /** Last Word's particles. */
  particles?: ParticleReport;
  /** Extra counts for Details, with zeros left out. */
  details: { label: string; value: string }[];
}

/**
 * The share text's mark for a typo: full when caught, half when found but not fixed, empty
 * when missed. Plain shapes rather than emoji, so they look the same everywhere; the share
 * image carries the colors.
 */
export const MARKS: Record<Mark, string> = { caught: "●", found: "◐", missed: "○" };
const symbol = (card: Pick<ResultCard, "mark">) => MARKS[card.mark];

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
    words: typoWords(),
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
  const lines = rows.map((r) => `${r.cards.map(symbol).join("") || "—"} ${r.label}`.trimEnd());
  return [`${m.app_name()} · ${head[0]}`, ...head.slice(1), ...lines, ...foot].join("\n");
}

/** What the modes that plant typos call things. */
const typoWords = (): ReportWords => ({
  heading: m.results_typos_heading(),
  marks: {
    caught: m.results_status_caught(),
    found: m.results_status_found(),
    missed: m.results_status_missed(),
  },
  shown: m.results_as_shown(),
  line: m.results_should_read(),
});

/** Group typos into one row per fruit, easiest first. */
function byFruit(cards: TypoCard[]): ReportRow[] {
  return LEVELS.map((level) => ({
    label: levelName(level),
    level,
    cards: cards.filter((c) => c.level === level),
  })).filter((r) => r.cards.length);
}

const caughtOf = (cards: ResultCard[]) => cards.filter((c) => c.mark === "caught").length;

/** The results of a finished game of Clips. */
export function clipsReport(game: Game, pack: GamePack, setting: Setting): Report {
  const summary = game.finish();
  const rows = game.clips
    .map((clip, i) => ({
      label: m.results_clip({ number: i + 1 }),
      level: null,
      cards: clip.lines
        .filter((l) => l.played && l.edit && l.outcome)
        .map((l) =>
          cardOf(pack, {
            original: l.original,
            start: l.start,
            end: l.end,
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

type NamedDay = Pick<Day, "daily" | "number" | "practice">;

/** Wrong marks in words, such as "2 wrong marks". */
export const wrongText = (count: number) => plural(count, m.proof_wrong_one, m.proof_wrong_n);

/** A segment of a Proof as a card: one fruit, whole or in part, with all of its typos. */
function segmentCard(pack: GamePack, score: ProofScore): ResultCard {
  const typos = score.typos.map((typo) => ({
    change: changeText(typo.original, typo.edit),
    mark: typo.outcome,
    kind: pack.kinds.find((k) => k.id === typo.edit.kind)?.label ?? typo.edit.kind,
  }));
  // Where each typo's right text is, in the segment as it should read.
  let shift = 0;
  const right = score.typos.map(({ edit, outcome, planted }) => {
    const from = planted.from + shift;
    shift += edit.end - edit.start - (planted.to - planted.from);
    return { from, to: from + edit.end - edit.start, mark: outcome };
  });
  const whole = { before: score.original.replaceAll("\n", " / "), typo: "", after: "", gap: false };
  const points = numberOf(score.points);
  return {
    level: score.level,
    mark: segmentMark(score),
    line: whole,
    shown: whole,
    change: typos.map((t) => t.change).join(", ") || m.proof_nothing_wrong(),
    kind: "",
    rating: score.rating,
    at: { start: score.start, end: score.end },
    segment: {
      text: score.original.replaceAll("\n", " "),
      typos,
      shown: piecesOf(score.text, [
        ...score.typos.map(({ range, outcome }) => ({ ...range, mark: outcome })),
        ...score.wrong.map((range) => ({ ...range, mark: "wrong" as const })),
      ]),
      right: piecesOf(score.original, right),
      earned: m.proof_took({ points, time: clock(score.seconds) }),
    },
  };
}

/** The results of a Proof or a daily climb. Each segment is one fruit. */
export function proofReport(
  result: ProofResult,
  pack: GamePack,
  setting: Pick<Setting, "clip">,
  daily: NamedDay | null,
): Report {
  const { segments } = result;
  const cards = segments.map((score) => segmentCard(pack, score));
  const typos = segments.flatMap((s) =>
    s.typos.map((t) => cardOf(pack, { ...t, mark: t.outcome })),
  );
  const caught = caughtOf(typos);
  // Everyone's daily climb holds the same typos, so all of them count, reached or not.
  const total = daily ? result.planted : typos.length;
  const wrong = segments.reduce((sum, s) => sum + s.mistakes, 0);
  const title = verdictOf(accuracyOf({ typos: total, caught, wrongTaps: wrong }));
  const kicker = daily ? dayTitle(daily) : m.mode_proof();
  const clip = clipName(setting.clip);
  const note = [wrongText(wrong), ...(result.complete ? [] : [m.results_ended_early()])].join(
    " · ",
  );
  const points = numberOf(result.points);
  const whole = cards.filter((c) => c.mark === "caught");
  const any = whole.length ? whole : cards.filter((c) => c.mark === "found");
  const rows = cards.length ? [{ label: "", level: null, cards }] : [];
  return {
    level: any.length ? (Math.max(...any.map((c) => c.level!)) as Level) : null,
    highlights: [],
    kinds: kindsOf(typos),
    setting: clip,
    kicker,
    headline: points,
    headlineLabel: m.proof_headline(),
    title,
    stats: [
      { label: m.results_caught(), value: `${caught}/${total}`, tone: "good" },
      {
        label: m.proof_perfect(),
        value: `${segments.filter((s) => s.perfect).length}/${result.planned}`,
        tone: "good",
      },
      { label: m.results_time(), value: clock(segments.reduce((sum, s) => sum + s.seconds, 0)) },
    ],
    rows,
    note,
    share: shareOf([kicker, `${title} · ${m.proof_points({ points })}`], rows, [
      m.share_caught({ caught, total }),
      note,
    ]),
    words: {
      ...typoWords(),
      heading: m.proof_heading(),
      marks: {
        caught: m.proof_mark_whole(),
        found: m.proof_mark_part(),
        missed: m.proof_mark_missed(),
      },
    },
    details: [],
  };
}

/** The results of a Rush. */
export function rushReport(result: RushResult, pack: GamePack, setting: Setting): Report {
  const cards = result.typos.map((t) =>
    cardOf(pack, { ...t, mark: t.outcome === "caught" ? "caught" : "missed" }),
  );
  const rows = byFruit(cards);
  const caught = caughtOf(cards);
  const total = cards.length;
  const accuracy = accuracyOf({ typos: total, caught, wrongTaps: result.wrongTaps });
  const title = verdictOf(accuracy);
  const kicker = m.mode_rush();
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

/** A line with one of its endings picked out, reading `text` there. */
function markEnding(original: string, ending: { from: number; to: number }, text: string) {
  const c = chars(original);
  const line: MarkedLine = {
    before: c.slice(0, ending.from).join(""),
    typo: text,
    after: c.slice(ending.to).join(""),
    gap: text === "",
  };
  return line;
}

/** A few words on how a round went, from the share named on the first guess. */
function earVerdict(share: number | null): string {
  if (share === null) return m.results_none_played();
  if (share >= 1) return m.ear_perfect();
  if (share >= 0.7) return m.ear_good();
  if (share >= 0.4) return m.ear_fair();
  return m.ear_low();
}

/**
 * The results of a round of Last Word, or of the final particle daily, given with how many
 * endings it holds. Its endings have no fruit, so nothing is colored by one.
 */
export function lastWordReport(
  result: LastWordResult,
  chart: ParticleChart,
  before: ParticleHistory,
  source: { title: string },
  daily: (NamedDay & { endings: number }) | null = null,
): Report {
  const readings = new Map(chart.particles.map((p) => [p.text, p.syllable + p.tone]));
  const read = (particles: readonly string[]) =>
    particles.map((p) => readings.get(p) ?? p).join(" ");
  const words: ReportWords = {
    heading: m.last_word_endings(),
    marks: {
      caught: m.last_word_first(),
      found: m.last_word_later(),
      missed: m.last_word_missed(),
    },
    shown: m.last_word_heard(),
    line: m.last_word_said(),
  };
  const cards = result.lines.flatMap(({ line, blanks }) =>
    blanks.map((blank): ResultCard => {
      const { ending, guesses } = blank;
      const said = `${ending.text} ${read(ending.particles)}`;
      const heard = guesses[0]?.particles ?? [];
      const mark = markOf(blank);
      return {
        level: null,
        tone: lastTone(chart, ending.particles),
        mark,
        line: markEnding(line.original, ending, ending.text),
        shown: markEnding(line.original, ending, heard.join("")),
        change:
          mark === "caught" || !heard.length
            ? said
            : m.results_change({ was: `${heard.join("")} ${read(heard)}`, now: said }),
        kind: words.marks[mark],
        rating: null,
        at: { start: line.start, end: line.end },
      };
    }),
  );
  // Everyone's daily holds the same endings, so all of them count, reached or not.
  const total = daily?.endings ?? cards.length;
  const early = total > cards.length;
  const setting = [source.title, ...(early ? [m.results_ended_early()] : [])].join(" · ");
  const kicker = daily ? dayTitle(daily) : m.mode_last_word();
  const title = earVerdict(total ? result.first / total : null);
  const fresh = chart.particles
    .map((p) => p.text)
    .filter((text) => isNamed(result.history, text) && !isNamed(before, text));
  const rows = [{ label: m.last_word_endings(), level: null, cards }];
  const named = chart.particles.filter((p) => isNamed(result.history, p.text)).length;
  const note = m.last_word_chart_count({ named, total: chart.particles.length });
  return {
    level: null,
    tone: cards.findLast((c) => c.mark === "caught")?.tone ?? null,
    highlights: [],
    kinds: [],
    setting,
    kicker,
    headline: `${result.first}/${total}`,
    headlineLabel: m.last_word_headline(),
    title,
    stats: [
      { label: words.marks.caught, value: String(result.first), tone: "good" },
      { label: words.marks.found, value: String(result.later) },
      { label: words.marks.missed, value: String(result.missed), tone: "bad" },
      { label: m.last_word_new(), value: String(fresh.length), tone: "good" },
    ],
    rows,
    note,
    share: shareOf([kicker, `${title} · ${result.first}/${total}`], rows, [setting, note]),
    words,
    particles: { chart, history: result.history, fresh, heardAs: result.heardAs },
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
