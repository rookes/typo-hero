/**
 * Building a session: random clips from a set of tracks, with typos planted in some lines.
 */
import type { GamePack } from "./api/game-pack";
import type { Session, SessionClip } from "./api/session";
import type { Standard } from "./api/standard";
import { type Difficulty, stageAt } from "./difficulty";
import { applyEdit } from "./edits";
import { fitScript, plantTypo, prepareTrack } from "./engine";
import { loadPack } from "./load";
import { readingLevel } from "./material";
import type { Warn } from "./measures";
import { createRandom, newSeed, type Rng } from "./random";
import { createReader } from "./reading";
import { sceneSpans, type Span } from "./scenes";
import type { Cue } from "./subtitles";
import { createVariety } from "./variety";

/** A track's id and its subtitle lines, ready for the builder. */
export interface TrackCues {
  id: string;
  cues: readonly Cue[];
  /** Where its scenes start, if it lists them (see `Track.scenes`). */
  scenes?: readonly { start: number }[];
  /** The names in it, if it lists them (see `Track.names`). */
  names?: readonly string[];
  /** How hard its speech is to make out, from 0 to 1 (see `Track.hardToHear`). */
  hardToHear?: number;
  /** True to play every line of it in a game of Proof (see `Track.playWhole`). */
  playWhole?: boolean;
}

export interface SessionOptions {
  /** The clips climb through its stages, and are played at its pace. */
  difficulty: Difficulty;
  /** How many clips to play. Default 5. */
  clips?: number;
  /** Clip lengths are drawn between these, in seconds. Default 20 to 60. */
  minSeconds?: number;
  maxSeconds?: number;
  /** The share of lines that get a typo. Default 0.25. */
  typoRate?: number;
  /**
   * The fewest typos a clip may hold, where its lines allow. Default: 3 for a clip of at
   * least 7 lines (see `fewestTypos`), and 1 for a shorter one.
   */
  minTypos?: number;
  /** Only these kinds of typo; all of the pack's kinds when left out. */
  kinds?: readonly string[] | null;
  /** Repeat an earlier session exactly. */
  seed?: number;
  /** The standard to play by. With none, only forms that sound the same count as the same. */
  standard?: Standard | null;
  /** Where to report problems that do not stop play. Default: the console. */
  warn?: Warn;
}

/** A stretch of at least this many lines holds at least `MIN_TYPOS` typos. */
export const FULL_STRETCH = 7;
export const MIN_TYPOS = 3;

/**
 * The fewest typos a stretch of `lines` lines holds: `MIN_TYPOS` once it has `FULL_STRETCH`
 * lines to put them in, otherwise `fewer`.
 */
export const fewestTypos = (lines: number, fewer: number) =>
  lines >= FULL_STRETCH ? MIN_TYPOS : fewer;

/**
 * A run of whole lines lasting about `seconds`, starting at a random line. It stays inside
 * that line's scene, so it is shorter where the scene is.
 */
export function pickClip(
  cues: readonly Cue[],
  seconds: number,
  rng: Rng,
  spans: readonly Span[] = sceneSpans(cues),
): { from: number; to: number } {
  const first = Math.floor(rng() * cues.length);
  const scene = spans[first]!;
  const span = (a: number, b: number) => cues[b]!.end - cues[a]!.start;
  let last = first;
  while (last < scene.last && span(first, last) < seconds) last++;
  // Near the end of the scene, grow the clip backwards instead.
  let start = first;
  while (start > scene.first && span(start, last) < seconds) start--;
  return { from: start, to: last };
}

/** The items in a random order (Fisher–Yates). */
export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

interface Chosen {
  track: TrackCues;
  from: number;
  to: number;
}
const overlaps = (a: Chosen, b: Chosen) => a.track === b.track && a.from <= b.to && b.from <= a.to;

/**
 * Build a session. Each line keeps its original text, the text to show, and its planted
 * typo (or null). The same seed and options always give the same session.
 */
export async function buildSession(
  tracks: readonly TrackCues[],
  pack: GamePack,
  options: SessionOptions,
): Promise<Session> {
  const { difficulty, clips = 5, typoRate = 0.25, kinds = null } = options;
  const minSeconds = options.minSeconds ?? 20;
  const maxSeconds = Math.max(minSeconds, options.maxSeconds ?? 60);
  const seed = options.seed ?? newSeed();
  const rng = createRandom(seed);
  const standard = options.standard ?? null;
  const session: Session = {
    seed,
    difficulty: difficulty.id,
    pack: pack.id,
    standard: standard?.id ?? null,
    clips: [],
  };
  if (!tracks.some((t) => t.cues.length > 0)) return session;

  const setup = await loadPack(pack, { standard, ...(options.warn && { warn: options.warn }) });
  // Lines in a script the standard refuses play in the dictionary's script.
  const usable = tracks
    .filter((t) => t.cues.length > 0)
    .map((t) => ({ ...t, cues: fitScript(setup, t.cues) }));
  const contexts = new Map(usable.map((t) => [t, prepareTrack(setup, t.cues, t.names)]));
  const spans = new Map(usable.map((t) => [t, sceneSpans(t.cues, t.scenes)]));
  const reader = createReader(pack.reading, setup.words);

  const chosen: Chosen[] = [];
  for (let i = 0; i < clips; i++) {
    // Try a few times to avoid repeating a stretch already chosen.
    let clip: Chosen | null = null;
    for (let attempt = 0; attempt < 10; attempt++) {
      const track = usable[Math.floor(rng() * usable.length)]!;
      const seconds = minSeconds + rng() * (maxSeconds - minSeconds);
      clip = { track, ...pickClip(track.cues, seconds, rng, spans.get(track)) };
      if (!chosen.some((c) => overlaps(c, clip!))) break;
    }
    chosen.push(clip!);
  }

  const variety = createVariety(setup.words);
  const levels = new Map<TrackCues, number>();
  session.clips = chosen.map(({ track, from, to }, i): SessionClip => {
    const ctx = contexts.get(track)!;
    const cues = track.cues.slice(from, to + 1);
    // The clips share out the difficulty's stages; a game of one clip plays the middle one.
    const { rating } = stageAt(difficulty.stages, clips > 1 ? i / (clips - 1) : 0.5);
    if (pack.reading && !levels.has(track)) levels.set(track, readingLevel(setup, track.cues));
    const level = levels.get(track);
    const plant = (cue: Cue, k: number) => {
      const edit = plantTypo(cue, ctx, {
        kinds,
        target: rating,
        reading: level === undefined ? null : { speed: reader.loadAt(track.cues, from + k), level },
        variety: variety.on(cue.text),
        rng,
      });
      if (edit) variety.add(cue.text, edit);
      return edit;
    };
    const edits = cues.map((cue, k) => (rng() < typoRate ? plant(cue, k) : null));
    // Top up a clip that drew too few typos, on lines picked at random.
    const empty = shuffle(
      cues.flatMap((_, k) => (edits[k] ? [] : [k])),
      rng,
    );
    const minTypos = options.minTypos ?? fewestTypos(cues.length, 1);
    let count = edits.filter(Boolean).length;
    for (const k of empty) {
      if (count >= minTypos) break;
      edits[k] = plant(cues[k]!, k);
      if (edits[k]) count++;
    }
    const lines = cues.map((cue, k) => {
      const edit = edits[k] ?? null;
      return {
        index: from + k,
        start: cue.start,
        end: cue.end,
        original: cue.text,
        shown: edit ? applyEdit(cue.text, edit) : cue.text,
        edit,
        pause: reader.pauseAfter(cue, difficulty.pace),
      };
    });
    return {
      track: track.id,
      start: lines[0]!.start,
      end: lines[lines.length - 1]!.end,
      lines,
    };
  });
  return session;
}
