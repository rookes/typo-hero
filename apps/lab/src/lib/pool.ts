/** Every typo a whole story can get, found once and then counted again as settings change. */
import type { Chance, ReadLine } from "./statistics";
import { readCues } from "./statistics";
import type { Story } from "./story";

/** Lines read before the page gets a turn, so it stays responsive meanwhile. */
const SLICE = 2;

/** Longer stories are cut here: counting them again would be too slow to follow a slider. */
export const MOST_LINES = 600;

/**
 * Find every typo in a story, a few lines at a time. `progress` hears how much is done, from 0 to
 * 1, and stops the work by returning false; the result is then null.
 */
export async function readStory(
  story: Story,
  progress: (done: number) => boolean = () => true,
): Promise<ReadLine[] | null> {
  const lines: ReadLine[] = [];
  const cues = story.cues.slice(0, MOST_LINES);
  for (let from = 0; from < cues.length; from += SLICE) {
    if (!progress(from / cues.length)) return null;
    lines.push(...readCues(story.ctx, cues.slice(from, from + SLICE)));
    await new Promise((resolve) => setTimeout(resolve));
  }
  return progress(1) ? lines : null;
}

/** The typos rated from `from` to `to`, both included. */
export interface Bar {
  from: number;
  to: number;
  possible: number;
  chance: number;
}

/**
 * Ratings are in tenths, and a bar holds two of them. The first holds only 1, so that every
 * level (which starts at a half, such as 1.5) starts with a bar of its own.
 */
const FIRST = 9;
const BARS = 21;

export const barOf = (rating: number): number => Math.floor((Math.round(rating * 10) - FIRST) / 2);

/** How ratings spread from 1 to 5: how many typos are in each bar, and how likely they are. */
export function spreadOf(typos: readonly Chance[]): Bar[] {
  const bars = Array.from({ length: BARS }, (_, i): Bar => {
    const from = FIRST + 2 * i;
    return { from: Math.max(10, from) / 10, to: (from + 1) / 10, possible: 0, chance: 0 };
  });
  for (const { edit, chance } of typos) {
    const bar = bars[barOf(edit.difficulty)]!;
    bar.possible++;
    bar.chance += chance;
  }
  return bars;
}
