/**
 * Playing Proof or the daily climb: joins the game (in the core), the media player and the
 * screen. Each segment plays once by itself, its lines showing as they are said, and stops. Short
 * lines before it play too, that first time, and are gone when it starts. The
 * player may already mark by then, plays it or one of its lines again as often as they like, locks
 * in, and goes on.
 * The clock runs from the end of a segment's first play until its marks are locked in, and
 * stands still while the menu is open.
 */
import {
  PADDING,
  type PlannedLine,
  type PlayerPlugin,
  type ProofResult,
  type ProofScore,
  type ProofSegment,
  type Spot,
} from "@typo-hero/core";
import { m } from "../../paraglide/messages.js";
import type { Mark } from "../cards";
import { showsPicture, type Prepared } from "../prepare";
import { createStretcher } from "./stretch";

/** How long the picture takes to go dark on the way to the next scene, in milliseconds. */
const CUT_MS = 220;
/** A line shows this long before it is said, in seconds. */
const EARLY = 0.05;
/** A second press this soon after locking in was meant for the lock, in milliseconds. */
const SETTLE_MS = 450;

export interface ProofState {
  loading: boolean;
  /** The media was asked to play, and does not yet. */
  starting: boolean;
  /** Ready to start on a press: a video has loaded, or the browser wants a tap before sound. */
  needsTap: boolean;
  error: string | null;
  segment: ProofSegment | null;
  /** How many of its lines show. */
  shown: number;
  /** The line being said, if any. */
  speaking: number | null;
  /** On the way to the segment, past short lines that are not part of it. */
  passing: boolean;
  /** Which of those is being said, if any. */
  aside: PlannedLine | null;
  playing: boolean;
  /** It has played to its end once, so its marks can be locked in. */
  heard: boolean;
  /** It, or a line of it, was played again before its marks were locked in: that costs a bonus. */
  replayed: boolean;
  /** A word was looked up before its marks were locked in, which gives up another. */
  looked: boolean;
  /** On the way to the next scene: the picture is dark until it plays. */
  skipping: boolean;
  /** The player opened the menu, and nothing plays. */
  held: boolean;
  marks: ReadonlySet<Spot>;
  /** How the marks were judged, once locked in. */
  score: ProofScore | null;
  points: number;
  /** How each segment went so far, in order, as the results will show it. */
  done: { level: ProofSegment["level"]; mark: Mark; perfect: boolean }[];
  total: number;
}

export interface ProofPlayOptions {
  prepared: Extract<Prepared, { mode: "proof" }>;
  players: readonly PlayerPlugin<HTMLElement>[];
  mediaHost: HTMLElement;
  onState(state: ProofState): void;
  onDone(result: ProofResult): void;
}

export type ProofPlay = ReturnType<typeof createProofPlay>;

/** A segment as one mark: whole with every typo caught and no mistake, in part, or nothing right. */
export const segmentMark = ({ whole, points, typos }: ProofScore): Mark =>
  whole ? "caught" : points > 0 || typos.some((t) => t.outcome === "caught") ? "found" : "missed";

export function createProofPlay(options: ProofPlayOptions) {
  const { prepared, onState, onDone } = options;
  const { proof } = prepared;
  const media = prepared.source.media;
  const plugin = options.players.find((p) => p.canPlay(media));
  if (!plugin) throw new Error(m.error_no_player());
  const player = plugin.create(options.mediaHost);

  let loading = true;
  let starting = false;
  let needsTap = false;
  let error: string | null = null;
  let closed = false;
  let over = false;
  let shown = 0;
  let speaking: number | null = null;
  let passing = false;
  let aside: PlannedLine | null = null;
  let playing = false;
  let waiting = false;
  let heard = false;
  let replayed = false;
  let looked = false;
  /** The one line that plays, by its number, or null for them all. */
  let alone: number | null = null;
  let skipping = false;
  let held = false;
  /** The menu cut off what was playing. */
  let cut = false;
  /** Seconds on the clock before it was last stopped, and when it was last started. */
  let clock = { spent: 0, since: null as number | null };
  let lockedAt = 0;
  /** Counts the times something was asked for, so an older one does not carry on. */
  let turn = 0;

  const now = () => performance.now() / 1000;
  const spent = () => clock.spent + (clock.since === null ? 0 : now() - clock.since);
  function run(on: boolean) {
    clock = { spent: spent(), since: on ? now() : null };
  }

  const stretcher = createStretcher(player, () => {
    if (closed || over) return;
    const { segment } = proof;
    if (!segment) return;
    let saying: number | null = null;
    passing = false;
    aside = null;
    if (stretcher.playing) {
      const t = player.time();
      passing = !shown && segment.passed.length > 0 && t < segment.lines[0]!.start - EARLY;
      if (passing) aside = segment.passed.find((l) => t >= l.start - EARLY && t < l.end) ?? null;
      for (const line of segment.lines)
        if (t >= line.start - EARLY) {
          shown = Math.max(shown, line.number + 1);
          if (t < line.end) saying = line.number;
        }
      saying = alone ?? saying;
    } else if (!held) {
      // It played to its end. From here on it waits for the player.
      shown = segment.lines.length;
      if (!heard) {
        heard = true;
        run(true);
      }
    }
    const key = [shown, saying, passing, aside?.index, stretcher.playing, stretcher.waiting].join();
    if (key === moved) return;
    moved = key;
    speaking = saying;
    playing = stretcher.playing;
    waiting = stretcher.waiting;
    changed();
  });
  /** What the last move showed, so the screen is told only of changes. */
  let moved = "";

  const state = (): ProofState => ({
    loading,
    starting: starting || waiting,
    needsTap,
    error,
    segment: proof.segment,
    shown,
    speaking,
    passing,
    aside,
    playing,
    heard,
    replayed,
    looked,
    skipping,
    held,
    marks: proof.marks,
    score: proof.grade ? proof.scores.at(-1)! : null,
    points: proof.points,
    done: proof.scores.map((score) => ({
      ...{ level: score.level, perfect: score.perfect },
      mark: segmentMark(score),
    })),
    total: proof.segments.length,
  });
  const changed = () => onState(state());

  /**
   * Play the segment to its end: the first time from any lines that lead to it. Once it has been
   * heard, one line of it can play alone.
   */
  async function hear(only: number | null = null) {
    const { segment } = proof;
    if (!segment || over || closed || loading || held) return;
    const line = only === null ? null : segment.lines[only];
    if (line && !heard) return;
    turn++;
    const mine = turn;
    if (heard && !proof.grade) replayed = true;
    alone = line ? only : null;
    const stretch = line
      ? { from: Math.max(0, line.start - PADDING), to: line.end }
      : { ...segment.play, ...(!heard && { from: segment.start }) };
    starting = true;
    needsTap = false;
    changed();
    try {
      if (!(await stretcher.play(stretch))) return;
    } catch {
      if (mine === turn) needsTap = true;
    }
    if (closed || mine !== turn) return;
    starting = false;
    skipping = false;
    changed();
  }

  /** The next segment, or the results after the last. A jump goes behind a dark picture. */
  async function next() {
    const segment = proof.next();
    if (!segment) return quit();
    turn++;
    const mine = turn;
    stretcher.stop();
    shown = 0;
    speaking = null;
    passing = segment.passed.length > 0;
    aside = null;
    heard = replayed = looked = false;
    alone = null;
    moved = "";
    clock = { spent: 0, since: null };
    if (segment.jump) {
      skipping = true;
      changed();
      await new Promise((resolve) => setTimeout(resolve, CUT_MS));
      if (closed || over || mine !== turn) return;
      // The menu opened meanwhile, and closing it plays on.
      if (held) return void (cut = true);
    }
    await hear();
  }

  function quit() {
    if (over) return;
    over = true;
    stretcher.stop();
    onDone(proof.finish());
  }

  return {
    proof,
    get state() {
      return state();
    },

    async start() {
      changed();
      try {
        await player.load(media, proof.segment?.start ?? 0);
      } catch (problem) {
        if (closed) return;
        error = problem instanceof Error ? problem.message : String(problem);
        loading = false;
        return changed();
      }
      if (closed) return;
      loading = false;
      if (!showsPicture(media)) return hear();
      needsTap = true;
      changed();
    },

    /** Play the segment, or play it or one of its lines again. */
    hear,

    /** The player looked a word up. */
    look() {
      if (looked || proof.grade || over) return;
      looked = true;
      changed();
    },

    /** Mark some spots, or clear them. */
    mark(spots: readonly Spot[], on: boolean) {
      if (over || held) return;
      if (proof.mark(spots, on)) changed();
    },

    /** Lock the marks in, once the segment has been heard, or go on if they are. */
    goOn() {
      if (over || held || loading) return;
      if (proof.grade) {
        if (performance.now() - lockedAt >= SETTLE_MS) void next();
        return;
      }
      if (!heard) return;
      run(false);
      lockedAt = performance.now();
      stretcher.stop();
      proof.lock(clock.spent, { first: !replayed, unaided: !looked });
      changed();
    },

    /** The menu opened, and everything stops, or it closed, and what played starts again. */
    hold(on: boolean) {
      if (held === on || over) return;
      held = on;
      if (on) {
        cut = starting || skipping || stretcher.playing;
        turn++;
        starting = false;
        run(false);
        stretcher.stop();
        playing = false;
        speaking = null;
        aside = null;
        changed();
      } else {
        if (heard && !proof.grade) run(true);
        changed();
        if (cut) void hear(alone);
        cut = false;
      }
    },

    quit,

    destroy() {
      closed = true;
      stretcher.stop();
      player.destroy();
    },
  };
}
