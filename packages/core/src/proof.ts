/**
 * Proof, and the daily climb: the rules of play, with no screen attached. See DESIGN.md, Proof.
 *
 * Some lines play and stop. The player marks every wrong character, and every gap where text is
 * missing, for as long as they like, then locks the answer in and goes on. Nobody can fail. The
 * app calls `mark` as the player marks, `giveUp` when they hear the lines again or look up a word,
 * `lock` and `next`. The same calls on a new game bring it to where another was left.
 */
import { createGameEvents, type GameEvents } from "./api/events";
import type { Level } from "./api/session";
import { levelOf } from "./difficulty";
import type { Range } from "./edits";
import type { PlannedLine, PlannedSegment } from "./plan";
import { breakTimes, PADDING } from "./reading";
import type { RunTypo } from "./rush";
import { SCENE } from "./scenes";
import {
  gradeMarks,
  joinLines,
  type MarkedTypo,
  type MarkGrade,
  type MarkUnit,
  markTypos,
  markRuns,
  type Spot,
  type SpotFinder,
  spotsInside,
  spotsOf,
} from "./spots";
import { chars, clamp } from "./text";

/**
 * What a segment earns. Its `total` is shared equally between its typos, or its wrong characters
 * where those are counted (see `MarkUnit`), so it is the same however many there are. `found`,
 * `missed` and `mistake` are parts of one such share.
 */
export const PROOF_SCORE = {
  /** For a segment with every typo marked whole, in points. */
  total: 100,
  /** Earned for a typo marked in part. */
  found: 0.5,
  /** Taken off for a typo that was missed. */
  missed: 0.5,
  /** Taken off for a mistake: at least this, and enough that marking everything earns nothing. */
  mistake: 0.35,
  /**
   * Every typo marked whole and nothing else: this many times as much. With both bonuses below, a
   * segment earns an even 200.
   */
  perfect: 2 / 1.2 ** 2,
  /** Locked in after hearing the lines just once, whatever the marks: this many times as much. */
  first: 1.2,
  /** Locked in without looking up a word, whatever the marks: this many times as much. */
  unaided: 1.2,
} as const;

/** How a player went about a segment, which can earn them more. */
export interface ProofCare {
  /** They heard its lines just once. */
  first: boolean;
  /** They looked no word up. */
  unaided: boolean;
}

/**
 * How far apart to show how each mark went, in milliseconds, for `count` of them: the typos in
 * order, then the wrong marks. The screen and the theme both go by it, so they keep together.
 */
export const revealStep = (count: number): number => Math.min(120, 900 / Math.max(1, count));

/** What a segment earns for its marks, and for the care taken with it. */
export function proofPoints(grade: MarkGrade, { first, unaided }: ProofCare): number {
  const { total, found, missed, mistake, perfect } = PROOF_SCORE;
  // Lines that are right as they stand are worth as much to a player who leaves them alone.
  const shares = grade.total || 1;
  const caught = grade.total ? grade.caught : 1;
  const cost = Math.max(mistake, shares / Math.max(1, grade.clean));
  const kept = Math.max(
    0,
    caught + found * grade.found - missed * grade.missed - cost * grade.mistakes,
  );
  const times =
    (grade.perfect ? perfect : 1) *
    (first ? PROOF_SCORE.first : 1) *
    (unaided ? PROOF_SCORE.unaided : 1);
  return Math.round(((total * kept) / shares) * times);
}

/** A line of a segment while it is played. */
export interface ProofLine extends PlannedLine {
  /** Its place in the segment, from 0, which events and screens call it by. */
  number: number;
  /** The text it shows, typos and all, and where that starts in the segment's text. */
  shown: string;
  from: number;
  /** Where that text has names. */
  names: readonly Range[];
}

/** Some lines played together and marked as one text, with a line break between them. */
export interface ProofSegment {
  number: number;
  lines: ProofLine[];
  /** Its fruit. */
  level: Level;
  rating: number;
  original: string;
  /** The text shown, and the typos in it. Marks and ranges count its characters. */
  text: string;
  typos: MarkedTypo[];
  spots: SpotFinder;
  /** The spots in names, which can be marked, but count for nothing. */
  free: ReadonlySet<Spot>;
  /** What to play of the media, in seconds. */
  play: { from: number; to: number };
  /** Short lines that play on the way to it, the first time only, and where that starts. */
  passed: PlannedLine[];
  start: number;
  /** It starts a new scene, so getting there is a jump. */
  jump: boolean;
}

/** A line that was heard: as it should read, and when it is said. */
export type HeardLine = Pick<PlannedLine, "original" | "start" | "end">;

/** How one segment went. */
export interface ProofScore
  extends Pick<ProofSegment, "level" | "rating" | "original" | "text">, ProofCare {
  /** All that played for it, in order: the short lines on the way to it, then its own. */
  heard: HeardLine[];
  /** When it is said. */
  start: number;
  end: number;
  /**
   * Its typos in order. `range` is where each is in `text`, by the answer the player came closest
   * to, and `planted` is where it was put, which differs only for a typo with several answers.
   * `replaced` is all that this answer replaces, which may hold right characters too.
   */
  typos: (RunTypo & { range: Range; planted: Range; replaced: Range })[];
  /** Stretches of `text` marked by mistake. */
  wrong: Range[];
  /** How many mistakes those are: words, or characters where those are counted. */
  mistakes: number;
  /** Every typo caught, with no mistakes. */
  whole: boolean;
  /** It is whole, and no mark was astray, not even one near enough to be forgiven. */
  perfect: boolean;
  points: number;
  /** The seconds the player took, from the end of the lines to locking in. */
  seconds: number;
}

/** How a game of Proof went. */
export interface ProofResult {
  /** Every segment was answered: the player did not end early. */
  complete: boolean;
  /** The segments answered, and how many the game holds. */
  segments: ProofScore[];
  planned: number;
  /** The typos in the whole game, answered or not. */
  planted: number;
  points: number;
  /** Seconds of speech, and characters, in the segments answered. */
  seconds: number;
  characters: number;
}

export type Proof = ReturnType<typeof createProof>;

/** Start a game on planned segments (see `Planter.segments`). */
export function createProof(
  planned: readonly PlannedSegment[],
  options: {
    events?: GameEvents;
    /** What marks are counted in: see `markUnitOf`. Default: words. */
    unit?: MarkUnit;
  } = {},
) {
  const events = options.events ?? createGameEvents();
  const { unit = "word" } = options;
  const segments = prepareSegments(planned);
  const scores: ProofScore[] = [];
  let current = 0;
  let marks = new Set<Spot>();
  let grade: MarkGrade | null = null;
  let care: ProofCare = { first: true, unaided: true };
  let over = false;

  const segment = (): ProofSegment | null => segments[current] ?? null;
  const points = () => scores.reduce((sum, s) => sum + s.points, 0);

  /** A range of a segment's text, as a line and a range of that line's own characters. */
  function inLine({ lines }: ProofSegment, { from, to }: Range): { line: number; range: Range } {
    const line = lines.findLast((l) => l.from <= from) ?? lines[0]!;
    const length = chars(line.shown).length;
    const start = Math.min(length, from - line.from);
    return { line: line.number, range: { from: start, to: clamp(to - line.from, start, length) } };
  }

  return {
    events,
    segments,
    /** The segment being played, or null after the last. */
    get segment() {
      return segment();
    },
    /** The spots marked in it. */
    get marks(): ReadonlySet<Spot> {
      return marks;
    },
    /** How they were judged, once locked in. */
    get grade() {
      return grade;
    },
    /** Which bonuses the segment can still earn or, once its marks are locked in, did earn. */
    get care(): Readonly<ProofCare> {
      return care;
    },
    /** The segments answered so far, and their points together. */
    get scores(): readonly ProofScore[] {
      return scores;
    },
    get points() {
      return points();
    },

    /** Mark these spots, or take their marks away. False when that changes nothing. */
    mark(spots: readonly Spot[], on: boolean): boolean {
      const now = segment();
      if (!now || grade || over) return false;
      const changed = new Set(spots.map((spot) => now.spots.at(spot)));
      for (const spot of changed) if (marks.has(spot) === on) changed.delete(spot);
      if (!changed.size) return false;
      const next = new Set(marks);
      for (const spot of changed)
        if (on) next.add(spot);
        else next.delete(spot);
      marks = next;
      events.emit("mark", { on, marks: marks.size });
      return true;
    },

    /**
     * Give up a bonus of this segment. False when it was given up already, or when the marks are
     * locked in, as everything is free from then on.
     */
    giveUp(bonus: keyof ProofCare): boolean {
      if (!segment() || grade || over || !care[bonus]) return false;
      care = { ...care, [bonus]: false };
      events.emit("bonus-lost", { bonus });
      return true;
    },

    /** Lock in the marks, `seconds` after the lines ended. Null when there is nothing to lock. */
    lock(seconds: number): ProofScore | null {
      const now = segment();
      if (!now || grade || over) return null;
      const { first, unaided } = care;
      const judged = gradeMarks(now.spots, now.typos, marks, unit, now.free);
      grade = judged;
      const wrong = markRuns(now.spots, judged.wrong);
      // What each typo's marks cover, from the first to the last.
      const shownAt = judged.typos.map(({ spots }) => ({
        from: now.spots.range(spots[0]!).from,
        to: now.spots.range(spots.at(-1)!).to,
      }));
      let k = 0;
      const score: ProofScore = {
        level: now.level,
        rating: now.rating,
        original: now.original,
        text: now.text,
        heard: [...now.passed, ...now.lines].map(({ original, start, end }) => ({
          ...{ original, start, end },
        })),
        start: now.lines[0]!.start,
        end: now.lines.at(-1)!.end,
        typos: now.lines.flatMap(({ original, start, end, typos }) =>
          typos.map((edit) => {
            const at = k++;
            const { outcome, at: replaced } = judged.typos[at]!;
            return {
              original,
              start,
              end,
              edit,
              outcome,
              range: shownAt[at]!,
              planted: now.typos[at]!.range,
              replaced,
            };
          }),
        ),
        wrong,
        mistakes: judged.mistakes,
        whole: !judged.mistakes && judged.typos.every((t) => t.outcome === "caught"),
        perfect: judged.perfect,
        ...{ first, unaided },
        points: proofPoints(judged, { first, unaided }),
        seconds,
      };
      scores.push(score);
      events.emit("answer", {
        level: now.level,
        typos: judged.typos.map(({ outcome }, i) => ({ ...inLine(now, shownAt[i]!), outcome })),
        wrong: wrong.map((range) => inLine(now, range)),
        perfect: judged.perfect,
        points: score.points,
      });
      return score;
    },

    /** Go on to the next segment once the last is locked in. Null after the last. */
    next(): ProofSegment | null {
      if (!grade || over) return segment();
      current++;
      marks = new Set();
      grade = null;
      care = { first: true, unaided: true };
      return segment();
    },

    finish(): ProofResult {
      if (!over) {
        over = true;
        events.emit("run-end", {});
      }
      const played = segments.slice(0, scores.length).flatMap((s) => s.lines);
      return {
        complete: scores.length === segments.length,
        segments: [...scores],
        planned: segments.length,
        planted: segments.reduce((sum, s) => sum + s.typos.length, 0),
        points: points(),
        seconds: played.reduce((sum, l) => sum + Math.max(0, l.end - l.start), 0),
        characters: played.reduce((sum, l) => sum + chars(l.original).length, 0),
      };
    },
  };
}

/** Where a line's names are once its typos are in it: moved along by those before them. */
function namesShown({ names = [], typos }: PlannedLine): Range[] {
  return names.map(({ from, to }) => {
    const moved = typos
      .filter(({ end }) => end <= from)
      .reduce((sum, t) => sum + chars(t.replacement).length - (t.end - t.start), 0);
    return { from: from + moved, to: to + moved };
  });
}

function prepareSegments(planned: readonly PlannedSegment[]): ProofSegment[] {
  const all = planned.flatMap((s) => [...(s.passed ?? []), ...s.lines]);
  const rests = breakTimes(all, PADDING);
  let last = -1;
  return planned.map(({ lines, passed = [], rating }, number) => {
    const first = passed[0] ?? lines[0]!;
    const before = all[last];
    last += passed.length + lines.length;
    // Nothing follows the end of a scene, so it need not stop short.
    const closing = lines.at(-1)!;
    const ends = all[last + 1]?.scene !== closing.scene;
    const jump = !!before && before.scene !== first.scene;
    const lead = jump || !before ? SCENE.lead : PADDING;
    const start = Math.max(0, first.start - lead);
    const [original, edits] = joinLines(lines);
    const { text, typos } = markTypos(original, edits);
    const spots = spotsOf(text);
    let from = 0;
    const placed = lines.map((line, i): ProofLine => {
      const shown = markTypos(line.original, line.typos).text;
      const own = { ...line, number: i, shown, from, names: namesShown(line) };
      from += chars(shown).length + 1;
      return own;
    });
    const names = placed.flatMap((l) =>
      l.names.map((name) => ({ from: name.from + l.from, to: name.to + l.from })),
    );
    return {
      number,
      lines: placed,
      level: levelOf(rating),
      rating,
      original,
      text,
      typos,
      spots,
      free: spotsInside(spots, names),
      play: {
        from: passed.length ? Math.max(start, lines[0]!.start - PADDING) : start,
        to: ends ? closing.end + SCENE.tail : rests[last]!.at,
      },
      passed,
      start,
      jump,
    };
  });
}
