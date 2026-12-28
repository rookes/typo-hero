/**
 * What the lab works on: a pack with its language loaded, a house style, and a story for the
 * numbers that depend on one (how common a word is in it, how fast its lines go by).
 */
import {
  fitScript,
  loadPack,
  parseSubtitles,
  prepareTrack,
  readingLevel,
  type Cue,
  type GamePack,
  type PackSetup,
  type Standard,
  type TrackContext,
} from "@typo-hero/core";
import type { Source } from "@typo-hero/ui";
import { createBench, type Bench } from "./bench";

export interface Story {
  bench: Bench;
  /** The pack as it is, loaded with the chosen style. */
  setup: PackSetup;
  /** The story's lines, in a script the style accepts. */
  cues: readonly Cue[];
  /** What rules see of the story, with every factor reading (see `Bench.reading`). */
  ctx: TrackContext;
  /** What the story's words add to each typo in Rush and Clips, at this `levelShare`. */
  levelAt: (share: number) => number;
  source: Source;
  standard: Standard | null;
}

export async function openStory(
  pack: GamePack,
  standard: Standard | null,
  source: Source,
): Promise<Story> {
  const setup = await loadPack(pack, { standard });
  const cues = fitScript(setup, await parseSubtitles(await source.subtitles(), source.format));
  if (!cues.length) throw new Error("No subtitle lines were found in that file.");
  const bench = createBench(pack, setup.measures.list());
  const { reading } = pack;
  // Reading a whole story takes a moment, so each share is worked out once.
  const levels = new Map<number, number>();
  return {
    bench,
    setup,
    cues,
    ctx: prepareTrack({ ...setup, pack: bench.reading }, cues, source.names),
    levelAt(share) {
      let level = levels.get(share);
      if (level === undefined) {
        const shared = { ...pack, ...(reading && { reading: { ...reading, levelShare: share } }) };
        levels.set(share, (level = readingLevel({ ...setup, pack: shared }, cues)));
      }
      return level;
    },
    source,
    standard,
  };
}

/** A line break inside one subtitle, as people type it in the lab. */
export const BREAK = "|";
export const toText = (typed: string) => typed.replace(/\s*\|\s*/g, "\n").trim();
export const toTyped = (text: string) => text.replace(/\s*\n\s*/g, ` ${BREAK} `);
