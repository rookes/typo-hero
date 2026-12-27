/**
 * Planting typos for the modes that play one stretch of lines: Rush, the daily climb and
 * the trial (a run of lines in sections) and Hunt (pages of lines). The caller says what each
 * section or page holds (see ./difficulty).
 *
 * Unlike a session's clips, a line of a run may hold several typos (see `Stage.extra`).
 */
import type { Edit, GamePack } from "./api/game-pack";
import type { Standard } from "./api/standard";
import type { Section, Stage } from "./difficulty";
import {
  candidates,
  fitScript,
  mixFor,
  pick,
  plantTypo,
  prepareTrack,
  type TrackContext,
  withReading,
} from "./engine";
import { loadPack } from "./load";
import { apart } from "./marks";
import { readingLevel } from "./material";
import type { Warn } from "./measures";
import { createRandom, newSeed } from "./random";
import { createReader, type ReadingLoad } from "./reading";
import { SCENE, SCENE_LIMITS, sceneRuns, sceneSpans, shareOut } from "./scenes";
import { fewestTypos, shuffle, type TrackCues } from "./session";
import type { Cue } from "./subtitles";
import { chars, clamp, isLetter } from "./text";
import { createVariety, type Variety } from "./variety";

/** A line to play, with its typos (none, one or several). */
export interface PlannedLine {
  /** The id of its track, and its position in the track's subtitles. */
  track: string;
  index: number;
  start: number;
  end: number;
  original: string;
  /** Which section of the run it is in, from 0. A page is all one section. */
  section: number;
  /** Which scene of the run it is in, from 0. The player is asked to go on to each new one. */
  scene: number;
  /** Its section's lines may hold several typos: the frenzy. */
  hot: boolean;
  /** The seconds to pause after it; Infinity to wait until the player goes on (see `Pace`). */
  pause: number;
  /** Edits to the original line, in order and never overlapping. */
  typos: Edit[];
}

/** How typos are planted in a run of lines. */
export interface PlantOptions {
  /**
   * About one typo per this many letters, so a long line is likelier to get one. Default:
   * the game pack's `density`, or 100.
   */
  lettersPerTypo?: number;
  /** Only these kinds of typo; all of the pack's kinds when left out. */
  kinds?: readonly string[] | null;
}

export interface PlanterOptions extends PlantOptions {
  /** Repeat an earlier run exactly. */
  seed?: number;
  standard?: Standard | null;
  warn?: Warn;
}

export interface RunOptions {
  /** Lines in each section. Default 8. */
  linesPerSection?: number;
  /**
   * The most scenes to play, each a stretch of lines in a row: every jump to another breaks
   * the flow. The sections are shared out between them, the earlier scenes the longer. Default 2.
   */
  scenes?: number;
  /**
   * The fewest typos each section holds, where its lines allow. Default: 3 for a section of
   * at least 7 lines (see `fewestTypos`), and 2 for a shorter one.
   */
  minTypos?: number;
}

/** The game pack's `density`, with its defaults. */
export const DENSITY = {
  lettersPerTypo: 100,
  lettersPerExtraTypo: 12,
  fewestLetters: 6,
  fewestToTopUp: 10,
} as const;
/** The highest chance of a typo in any one line. */
const MOST_LIKELY = 0.85;

const letters = (text: string) => chars(text).filter((ch) => isLetter(ch)).length;

export type Planter = Awaited<ReturnType<typeof createPlanter>>;

/**
 * Get ready to plant typos in lines of these tracks: loads the pack once, and works out
 * each track's context. The planter's methods are then quick and synchronous.
 */
export async function createPlanter(
  tracks: readonly TrackCues[],
  pack: GamePack,
  options: PlanterOptions = {},
) {
  const seed = options.seed ?? newSeed();
  const rng = createRandom(seed);
  const standard = options.standard ?? null;
  const setup = await loadPack(pack, { standard, ...(options.warn && { warn: options.warn }) });
  // Lines in a script the standard refuses play in the dictionary's script.
  const usable = tracks
    .filter((t) => t.cues.length > 0)
    .map((t) => ({ ...t, cues: fitScript(setup, t.cues) }));
  const contexts = new Map(usable.map((t) => [t, prepareTrack(setup, t.cues)]));
  const density = { ...DENSITY, ...pack.density };
  const { kinds = null } = options;
  const lettersPerTypo = options.lettersPerTypo ?? density.lettersPerTypo;
  const reader = createReader(pack.reading, setup.words);

  const levels = new Map<TrackCues, number>();
  /** How hard line `k` of a track is to read, or null when the pack does not say. */
  const readingAt = (track: TrackCues, k: number): ReadingLoad | null => {
    if (!pack.reading) return null;
    let level = levels.get(track);
    if (level === undefined) levels.set(track, (level = readingLevel(setup, track.cues)));
    return { speed: reader.loadAt(track.cues, k), level };
  };
  /** What Hunt's pages have held: they follow each other in one game. */
  const pages = createVariety(setup.words);

  /** A line of a track, with no typos yet, paused after as `pace` says. */
  const bare = (
    track: TrackCues,
    k: number,
    {
      section = 0,
      scene = 0,
      hot = false,
      pace = "realtime",
    }: Partial<Section & Pick<PlannedLine, "section" | "scene" | "hot">> = {},
  ): PlannedLine => {
    const cue = track.cues[k]!;
    return {
      track: track.id,
      index: k,
      start: cue.start,
      end: cue.end,
      original: cue.text,
      section,
      scene,
      hot,
      pause: reader.pauseAfter(cue, pace),
      typos: [],
    };
  };

  /**
   * Plant typos in a bare line, as a stage says: one at the line's chance, or for sure with
   * `force`, then maybe more. A line that could only repeat a typo is left alone, unless
   * forced. `reading` counts toward each rating.
   */
  function plant(
    line: PlannedLine,
    track: TrackCues,
    stage: Stage,
    variety: Variety,
    { force = false, reading = null }: { force?: boolean; reading?: ReadingLoad | null } = {},
  ): PlannedLine {
    const cue = track.cues[line.index]!;
    const n = letters(cue.text);
    const chance = Math.min(MOST_LIKELY, (n / lettersPerTypo) * stage.crowd);
    const roll = rng();
    if (n < density.fewestLetters || (!force && roll >= chance)) return line;
    const ctx = contexts.get(track)!;
    const before = variety.on(cue.text);
    const first = plantTypo(cue, ctx, {
      kinds,
      target: stage.rating,
      reading,
      variety: before,
      rng,
    });
    if (!first || (!force && before.repeats(first))) return line;
    variety.add(cue.text, first);
    const planted = { ...line, typos: [first] };
    addExtras(planted, cue, ctx, stage, n, variety, reading);
    return planted;
  }

  /** More typos in a line that has one, each at least a whole word from the others. */
  function addExtras(
    line: PlannedLine,
    cue: Cue,
    ctx: TrackContext,
    { rating, extra }: Stage,
    n: number,
    variety: Variety,
    reading: ReadingLoad | null,
  ) {
    while (
      line.typos.length < 3 &&
      extra > 0 &&
      n >= density.lettersPerExtraTypo * (line.typos.length + 1) &&
      rng() < extra
    ) {
      const clear = (e: Edit) =>
        line.typos.every((t) => e.end + 1 < t.start || e.start > t.end + 1);
      const before = variety.on(cue.text);
      let list = candidates(cue, ctx, rng).filter((e) => clear(e) && !before.repeats(e));
      let added = false;
      for (let tries = 0; tries < 4 && list.length && !added; tries++) {
        const found = pick(list, {
          kinds,
          mix: mixFor(pack, rating),
          target: rating,
          variety: before,
          rng,
        });
        if (!found) break;
        const edit = withReading(found, reading, pack.reading);
        const typos = [...line.typos, edit].sort((a, b) => a.start - b.start);
        if (
          apart(
            line.original,
            typos.map((e) => ({ edit: e, on: true })),
            setup.words,
          )
        ) {
          line.typos = typos;
          variety.add(cue.text, edit);
          added = true;
        } else list = list.filter((e) => e !== found);
      }
      if (!added) break;
    }
  }

  const pickFrom = <T>(list: readonly T[]): T => list[Math.floor(rng() * list.length)]!;

  /** A random track with at least `count` lines, or else the longest. */
  function trackFor(count: number): TrackCues | null {
    const long = usable.filter((t) => t.cues.length >= count);
    if (long.length) return pickFrom(long);
    return usable.reduce<TrackCues | null>(
      (a, t) => (!a || t.cues.length > a.cues.length ? t : a),
      null,
    );
  }

  /**
   * The lines for a run, by their positions in a random track, in as few scenes as asked.
   * A track cut into scenes too short for that gives each section one of its own. `scene` says
   * which scene of the run each line is in, from 0.
   */
  function scenesFor(
    sections: number,
    lines: number,
    scenes: number,
  ): { track: TrackCues; at: { k: number; scene: number }[] } | null {
    const isDull = (cue: Cue) => letters(cue.text) < density.fewestToTopUp;
    const inARow = (from: number, count: number) =>
      Array.from({ length: count }, (_, i) => from + i);
    const spansOf = new Map(usable.map((t) => [t, sceneSpans(t.cues, t.scenes)]));
    /** A new scene starts where the track's own does, or after a silence between two parts. */
    const numbered = (track: TrackCues, parts: number[][]) => {
      const spans = spansOf.get(track)!;
      let scene = 0;
      let before: number | null = null;
      return parts.flatMap((part) =>
        part.map((k, i) => {
          if (before !== null) {
            const silence = track.cues[k]!.start - track.cues[before]!.end;
            if (spans[k] !== spans[before] || (i === 0 && silence > SCENE.gap)) scene++;
          }
          before = k;
          return { k, scene };
        }),
      );
    };
    for (const layout of [shareOut(sections, scenes), shareOut(sections, sections)]) {
      const lengths = layout.map((n) => n * lines);
      for (const limits of SCENE_LIMITS) {
        const staged = usable
          .map((track) => {
            const spans = spansOf.get(track)!;
            return { track, runs: sceneRuns(track.cues, { lengths, isDull, spans, ...limits }) };
          })
          .filter(({ runs }) => runs.length);
        if (!staged.length) continue;
        const { track, runs } = pickFrom(staged);
        const parts = pickFrom(runs).map((from, i) => inARow(from, lengths[i]!));
        return { track, at: numbered(track, parts) };
      }
    }
    const track = trackFor(sections * lines);
    if (!track) return null;
    const count = Math.min(sections * lines, track.cues.length);
    const from = Math.floor(rng() * (track.cues.length - count + 1));
    return { track, at: numbered(track, [inARow(from, count)]) };
  }

  return {
    seed,
    /** The words of a line as the player taps them, in the pack's language. */
    words: setup.words,
    /** The pack, loaded, for tools that need more of it (see `rateMaterial`). */
    setup,

    /**
     * A run of lines from one track, `linesPerSection` in each section, in story order. It
     * plays in one scene or a few (see `RunOptions.scenes` and `sceneRuns`), and a short track
     * gives one stretch of lines in a row, and a shorter run. The first line is a
     * warm-up with no typo. The same seed plants the same typos whatever the sections' paces,
     * which only say how it plays.
     */
    run(
      sections: readonly Section[],
      { linesPerSection = 8, scenes = 2, minTypos }: RunOptions = {},
    ): PlannedLine[] {
      const chosen = scenesFor(sections.length, linesPerSection, scenes);
      if (!chosen) return [];
      const { track, at } = chosen;
      const count = at.length;
      const lines = at.map(({ k, scene }, i) => {
        const section = Math.floor(i / linesPerSection);
        const { extra, pace } = sections[section]!;
        return bare(track, k, { section, scene, hot: extra > 0, pace });
      });
      const variety = createVariety(setup.words);
      const put = (i: number, force: boolean) =>
        plant(lines[i]!, track, sections[lines[i]!.section]!, variety, {
          force,
          reading: readingAt(track, at[i]!.k),
        });
      for (let i = 1; i < count; i++) lines[i] = put(i, false);
      // A section that drew too few typos gets more, on lines long enough to take one.
      sections.forEach((_, section) => {
        const mine = lines.flatMap((l, i) => (l.section === section && i > 0 ? [i] : []));
        const wanted = minTypos ?? fewestTypos(mine.length, 2);
        let have = mine.reduce((sum, i) => sum + lines[i]!.typos.length, 0);
        const open = mine.filter(
          (i) => !lines[i]!.typos.length && letters(lines[i]!.original) >= density.fewestToTopUp,
        );
        for (const i of shuffle(open, rng)) {
          if (have >= wanted) break;
          lines[i] = put(i, true);
          have += lines[i]!.typos.length;
        }
      });
      return lines;
    },

    /**
     * A page of `size` lines in a row from a random track, in one of its scenes, with typos near one rating (about
     * one per `lettersPerTypo` letters, from the fewest a page holds to four), one per line.
     * They keep their own ratings, whatever the reading: Hunt's clock is its pressure.
     */
    page({ rating }: Pick<Stage, "rating">, size = 7): PlannedLine[] {
      const track = trackFor(size);
      if (!track) return [];
      const count = Math.min(size, track.cues.length);
      const starts = [...Array(track.cues.length - count + 1).keys()];
      const spans = sceneSpans(track.cues, track.scenes);
      const inOne = starts.filter((from) => from + count - 1 <= spans[from]!.last);
      const from = pickFrom(inOne.length ? inOne : starts);
      const lines = Array.from({ length: count }, (_, i) => bare(track, from + i));
      const total = lines.reduce((sum, line) => sum + letters(line.original), 0);
      const want = clamp(Math.round(total / lettersPerTypo), fewestTypos(count, 2), 4);
      let have = 0;
      for (const i of shuffle([...lines.keys()], rng)) {
        if (have >= want) break;
        if (letters(lines[i]!.original) < density.fewestToTopUp) continue;
        lines[i] = plant(lines[i]!, track, { rating, crowd: 1, extra: 0 }, pages, { force: true });
        have += lines[i]!.typos.length;
      }
      return lines;
    },
  };
}
