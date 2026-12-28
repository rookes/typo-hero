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
  /** What the story's words add to each typo in Rush and Clips, as this tuned pack has it. */
  levelBy: (pack: GamePack) => number;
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
  // Reading a whole story takes a moment, so it is done again only when these change.
  const levels = new Map<string, number>();
  return {
    bench,
    setup,
    cues,
    ctx: prepareTrack({ ...setup, pack: bench.reading }, cues, source.names),
    levelBy(tuned) {
      const key = JSON.stringify([tuned.reading, tuned.material]);
      let level = levels.get(key);
      if (level === undefined)
        levels.set(key, (level = readingLevel({ ...setup, pack: tuned }, cues)));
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
