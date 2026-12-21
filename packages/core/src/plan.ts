/**
 * Planting typos for the modes that play one stretch of lines: Rush and the daily climb
 * (a run of lines that climbs through the levels) and Hunt (pages of lines).
 *
 * Unlike a session's clips, a line here may hold several typos (see `extraTypos`).
 */
import type { Edit, GamePack } from "./api/game-pack";
import type { Level } from "./api/session";
import type { Standard } from "./api/standard";
import {
  candidates,
  fitScript,
  mixFor,
  pick,
  plantTypo,
  prepareTrack,
  type TrackContext,
  withLoad,
} from "./engine";
import { loadPack } from "./load";
import { apart } from "./marks";
import type { Warn } from "./measures";
import { createRandom, newSeed } from "./random";
import { createReader, NORMAL, type Pacing } from "./reading";
import { fewestTypos, shuffle, type TrackCues } from "./session";
import type { Cue } from "./subtitles";
import { chars, clamp, isLetter } from "./text";

/** A line to play, with the level it plays at and its typos (none, one or several). */
export interface PlannedLine {
  /** The id of its track, and its position in the track's subtitles. */
  track: string;
  index: number;
  start: number;
  end: number;
  original: string;
  level: Level;
  /** How fast its stretch plays, and the seconds to pause after it (see `GamePack.reading`). */
  rate: number;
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
  /**
   * For each level, easiest first, the chance that a line with a typo gets another, and then
   * a third. Default: from Cherry, 0.25, and 0.4 at Plum.
   */
  extraTypos?: readonly number[];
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
  /** The level to start at. The run climbs one level every `linesPerLevel` lines. */
  level: Level;
  /** The last level. Default 5 (Plum). */
  top?: Level;
  /** Default 8. */
  linesPerLevel?: number;
  /**
   * The fewest typos each level holds, where its lines allow. Default: 3 for a level of at
   * least 7 lines (see `fewestTypos`), and 2 for a shorter one.
   */
  minTypos?: number;
}

/** The chance of a second or third typo in a line, by level. */
export const EXTRA_TYPOS = [0, 0, 0, 0.25, 0.4] as const;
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
  const { extraTypos = EXTRA_TYPOS, kinds = null } = options;
  const lettersPerTypo = options.lettersPerTypo ?? density.lettersPerTypo;
  const reader = createReader(pack.reading, setup.words);

  /** A line of a track, with no typos yet, played as `pacing` says. */
  const bare = (track: TrackCues, k: number, level: Level, pacing = NORMAL): PlannedLine => {
    const cue = track.cues[k]!;
    return {
      track: track.id,
      index: k,
      start: cue.start,
      end: cue.end,
      original: cue.text,
      level,
      rate: pacing.rate,
      pause: reader.pauseAfter(cue, pacing),
      typos: [],
    };
  };

  /**
   * Plant typos in one line: one at the line's chance, or for sure with `force`, then maybe
   * more at the level's chance, unless `single`. `pacing` is how its stretch plays, which
   * sets the line's reading load; Hunt has none, its clock being the pressure.
   */
  function plantLine(
    track: TrackCues,
    k: number,
    level: Level,
    { force = false, single = false, pacing = null as Pacing | null } = {},
  ): PlannedLine {
    const cue = track.cues[k]!;
    const line = bare(track, k, level, pacing ?? NORMAL);
    const n = letters(cue.text);
    const roll = rng();
    if (n < density.fewestLetters || (!force && roll >= Math.min(MOST_LIKELY, n / lettersPerTypo)))
      return line;
    const ctx = contexts.get(track)!;
    const load = pacing ? reader.loadAt(track.cues, k, pacing) : 0;
    const first = plantTypo(cue, ctx, { kinds, target: level, load, rng });
    if (!first) return line;
    line.typos.push(first);
    if (!single) addExtras(line, cue, ctx, extraTypos[level - 1] ?? 0, n, load);
    return line;
  }

  /** More typos in a line that has one, each at least a whole word from the others. */
  function addExtras(
    line: PlannedLine,
    cue: Cue,
    ctx: TrackContext,
    chance: number,
    n: number,
    load: number,
  ) {
    while (
      line.typos.length < 3 &&
      chance > 0 &&
      n >= density.lettersPerExtraTypo * (line.typos.length + 1) &&
      rng() < chance
    ) {
      const clear = (e: Edit) =>
        line.typos.every((t) => e.end + 1 < t.start || e.start > t.end + 1);
      let list = candidates(cue, ctx, rng).filter(clear);
      let added = false;
      for (let tries = 0; tries < 4 && list.length && !added; tries++) {
        const found = pick(list, {
          kinds,
          mix: mixFor(pack, line.level),
          target: line.level,
          load,
          rng,
        });
        if (!found) break;
        const edit = withLoad(found, load);
        const typos = [...line.typos, edit].sort((a, b) => a.start - b.start);
        if (
          apart(
            line.original,
            typos.map((e) => ({ edit: e, on: true })),
            setup.words,
          )
        ) {
          line.typos = typos;
          added = true;
        } else list = list.filter((e) => e !== found);
      }
      if (!added) break;
    }
  }

  /** A random track with at least `count` lines, or else the longest. */
  function trackFor(count: number): TrackCues | null {
    const long = usable.filter((t) => t.cues.length >= count);
    if (long.length) return long[Math.floor(rng() * long.length)]!;
    return usable.reduce<TrackCues | null>(
      (a, t) => (!a || t.cues.length > a.cues.length ? t : a),
      null,
    );
  }

  return {
    seed,
    plantLine,
    /** The words of a line as the player taps them, in the pack's language. */
    words: setup.words,

    /**
     * A run of lines from one track that climbs from `level` to `top`, `linesPerLevel` lines
     * at each. The first line is a warm-up with no typo. A short track gives a shorter run.
     */
    run({ level, top = 5, linesPerLevel = 8, minTypos }: RunOptions): PlannedLine[] {
      const levels: Level[] = [];
      for (let lv = level; lv <= top; lv++)
        for (let i = 0; i < linesPerLevel; i++) levels.push(lv as Level);
      const track = trackFor(levels.length);
      if (!track) return [];
      const count = Math.min(levels.length, track.cues.length);
      const from = Math.floor(rng() * (track.cues.length - count + 1));
      // Each level's lines play one way, paced for that level.
      const pacing = new Map<Level, Pacing>();
      for (let lv = level; lv <= top; lv++) {
        const at = levels.flatMap((l, i) => (l === lv && i < count ? [track.cues[from + i]!] : []));
        pacing.set(lv as Level, reader.pace(at, lv as Level));
      }
      const lines = levels
        .slice(0, count)
        .map((lv, i) =>
          i === 0
            ? bare(track, from, lv, pacing.get(lv))
            : plantLine(track, from + i, lv, { pacing: pacing.get(lv)! }),
        );
      // A level that drew too few typos gets more, on lines long enough to take one.
      for (let lv = level; lv <= top; lv++) {
        const at = lines.flatMap((l, i) => (l.level === lv && i > 0 ? [i] : []));
        const wanted = minTypos ?? fewestTypos(at.length, 2);
        let have = at.reduce((sum, i) => sum + lines[i]!.typos.length, 0);
        const open = at.filter(
          (i) => !lines[i]!.typos.length && letters(lines[i]!.original) >= density.fewestToTopUp,
        );
        for (const i of shuffle(open, rng)) {
          if (have >= wanted) break;
          const again = plantLine(track, from + i, lv as Level, {
            force: true,
            pacing: pacing.get(lv as Level)!,
          });
          if (again.typos.length) {
            lines[i] = again;
            have += again.typos.length;
          }
        }
      }
      return lines;
    },

    /**
     * A page of `size` lines in a row from a random track, at one level, with typos (about
     * one per `lettersPerTypo` letters, from the fewest a page holds to four), one per line.
     */
    page(level: Level, size = 7): PlannedLine[] {
      const track = trackFor(size);
      if (!track) return [];
      const count = Math.min(size, track.cues.length);
      const from = Math.floor(rng() * (track.cues.length - count + 1));
      const ks = Array.from({ length: count }, (_, i) => from + i);
      const total = ks.reduce((sum, k) => sum + letters(track.cues[k]!.text), 0);
      const want = clamp(Math.round(total / lettersPerTypo), fewestTypos(count, 2), 4);
      const lines = ks.map((k) => bare(track, k, level));
      let have = 0;
      for (const i of shuffle(
        lines.map((_, i) => i),
        rng,
      )) {
        if (have >= want) break;
        if (letters(lines[i]!.original) < density.fewestToTopUp) continue;
        const planted = plantLine(track, ks[i]!, level, { force: true, single: true });
        if (planted.typos.length) {
          lines[i] = planted;
          have++;
        }
      }
      return lines;
    },
  };
}
