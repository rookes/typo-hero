/** Games planned by the real planner on changed settings, to see what players would get. */
import {
  createPlanter,
  type Difficulty,
  levelOf,
  type Level,
  sectionsOf,
  type TrackCues,
} from "@typo-hero/core";
import type { Tuning } from "./bench";
import type { Story } from "./story";

/** A segment of a Proof, or a stage of a Rush. */
export interface Part {
  /** A segment's own rating, or the mean of a stage's typos as they are met in play. */
  rating: number | null;
  level: Level | null;
  typos: number;
  lines: number;
}

export interface PlannedGame {
  parts: Part[];
}

const planterFor = ({ bench, cues, source, standard }: Story, tuning: Tuning, seed: number) => {
  const track: TrackCues = {
    id: source.id,
    cues,
    ...(source.scenes && { scenes: source.scenes }),
    ...(source.names && { names: source.names }),
    ...(source.hardToHear && { hardToHear: source.hardToHear }),
    ...(source.playWhole && { playWhole: source.playWhole }),
  };
  return createPlanter([track], bench.tuned(tuning), { standard, seed });
};

const partOf = (rating: number | null, typos: number, lines: number): Part => ({
  rating,
  level: rating === null ? null : levelOf(rating),
  typos,
  lines,
});

/** Plan some games of Proof, or of Rush at a difficulty. The same seed plans the same games. */
export async function planGames(
  story: Story,
  tuning: Tuning,
  { games, seed, rush }: { games: number; seed: number; rush: Difficulty | null },
): Promise<PlannedGame[]> {
  const planter = await planterFor(story, tuning, seed);
  const planned: PlannedGame[] = [];
  for (let i = 0; i < games; i++) {
    // Give the page a turn between games.
    await new Promise((resolve) => setTimeout(resolve));
    if (!rush) {
      const parts = planter.segments().map(({ rating, lines }) =>
        partOf(
          rating,
          lines.reduce((sum, line) => sum + line.typos.length, 0),
          lines.length,
        ),
      );
      planned.push({ parts });
      continue;
    }
    const lines = planter.run(sectionsOf(rush.stages, rush.pace));
    const parts = rush.stages.map((_, stage) => {
      const mine = lines.filter((line) => line.section === stage);
      const ratings = mine.flatMap((line) => line.typos.map((t) => t.difficulty));
      const mean = ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : null;
      return partOf(mean, ratings.length, mine.length);
    });
    planned.push({ parts });
  }
  return planned;
}
