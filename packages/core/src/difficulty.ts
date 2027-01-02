/**
 * The player's difficulty: what they asked for, as plain data. See DESIGN.md, Difficulty.
 *
 * A difficulty says what follows each line, and what each stage of a run holds.
 * It is not a typo's rating (the game pack's), nor a clip's (worked out in ./material). The
 * modes play the stages they are given and know nothing else about difficulty, so an app may
 * use its own ladder in place of `DIFFICULTIES`.
 */
import type { Level } from "./api/fruit";
import { clamp } from "./text";

/** What the typos in a stretch of lines are like. */
export interface Stage {
  /** The rating to aim for in each typo, before its reading is counted, from 1 to 5. */
  rating: number;
  /**
   * How likely a line is to get a typo, as a multiple of the game pack's `density`. Only
   * Rush uses this and `extra`: Clips and Hunt plant one typo a line, in set numbers.
   */
  crowd: number;
  /** The chance that a line with a typo gets another, and then a third, from 0 to 1. */
  extra: number;
}

/**
 * How fast a player reads, as a place on the game pack's own scale of reading speeds: 0 is
 * its easy speed and 1 its hard one, and below 0 is slower still. See `paceSpeed`, which
 * turns it into characters or words a second.
 */
export type ReadingPace = number;

/**
 * What follows each line: `"wait"` holds it until the player goes on, a reading speed gives a
 * line that goes by faster a pause to read it in, and `"realtime"` never pauses.
 */
export type Pace = "wait" | "realtime" | ReadingPace;

/** One step of a ladder of difficulties. */
export interface Difficulty {
  /** A short id, such as "easy". The app names it for players. */
  id: string;
  /** What follows each line: what sets one difficulty apart from another most. */
  pace: Pace;
  /** From the start of a run to its end. */
  stages: readonly Stage[];
}

/** A stretch of a run: what its typos are like, and what follows its lines. */
export interface Section extends Stage {
  pace: Pace;
}

const CROWD = [1.2, 1.4, 1.6, 1.8, 2] as const;
/** Several typos a line come in the last two stages: the frenzy. */
const FRENZY = [0, 0, 0, 0.6, 1] as const;

/**
 * Five stages that climb from one rating to another, each more crowded than the last. In
 * the last two, a line may hold several typos: `extra` is the chance at the end.
 */
export const climb = (from: number, to: number, extra: number): Stage[] =>
  CROWD.map((crowd, i) => ({
    rating: from + ((to - from) * i) / (CROWD.length - 1),
    crowd,
    extra: extra * FRENZY[i]!,
  }));

/**
 * The difficulties, easiest first. What sets them apart is the pace, which suits any language:
 * Easy waits for the player after every line, Normal pauses to suit their reading speed (the
 * pack's easy speed, unless they set their own), and Hard plays in real time. The typos are
 * nearly the same at each, and as varied.
 */
export const DIFFICULTIES = [
  { id: "easy", pace: "wait", stages: climb(1.25, 3.25, 0.3) },
  { id: "normal", pace: 0, stages: climb(1.5, 3.5, 0.35) },
  { id: "hard", pace: "realtime", stages: climb(2, 4, 0.55) },
] as const satisfies readonly Difficulty[];

/** The stage a share of the way through a run: 0 is the first, 1 the last. */
export const stageAt = (stages: readonly Stage[], share: number): Stage =>
  stages[Math.round(clamp(share, 0, 1) * (stages.length - 1))]!;

/** The fruit of a run's stage, number `stage` (from 1) of `of`: the easiest first. */
export const stageLevel = (stage: number, of: number): Level =>
  levelOf(of > 1 ? 1 + (4 * (stage - 1)) / (of - 1) : 1);

/** A run's sections: some stages, all at one pace. */
export const sectionsOf = (stages: readonly Stage[], pace: Pace): Section[] =>
  stages.map((stage) => ({ ...stage, pace }));

/** The trial: one section for each difficulty, easiest first, each its middle stage. */
export const trialSections = (ladder: readonly Difficulty[] = DIFFICULTIES): Section[] =>
  ladder.map(({ stages, pace }) => ({ ...stageAt(stages, 0.5), pace }));

/** How one section of a run went. */
export interface SectionScore {
  typos: number;
  caught: number;
  wrongTaps: number;
}

/** Typos caught, out of the typos and the wrong taps, so tapping everything does not pay. */
export const accuracyOf = ({ typos, caught, wrongTaps }: SectionScore): number | null =>
  typos + wrongTaps ? caught / (typos + wrongTaps) : null;

/** The accuracy that passes a section of the trial. */
export const PASS = 0.6;

/**
 * The difficulty a trial suggests: the hardest one passed along with every easier one, or
 * the easiest when none was. A section with nothing to catch neither passes nor fails.
 */
export function suggestDifficulty<D extends Difficulty>(
  scores: readonly SectionScore[],
  ladder: readonly [D, ...D[]] | readonly D[],
): D {
  let best = ladder[0]!;
  for (const [i, difficulty] of ladder.entries()) {
    const score = scores[i];
    const accuracy = score && accuracyOf(score);
    if (accuracy == null) continue;
    if (accuracy < PASS) break;
    best = difficulty;
  }
  return best;
}

/** A typo's rating as the nearest of the five levels, which players see as fruits. */
export const levelOf = (rating: number): Level => clamp(Math.round(rating), 1, 5) as Level;

/** A rare find: a catch rated at the very top. */
export const RARE = 5;
export const isRareFind = (rating: number): boolean => rating >= RARE;
