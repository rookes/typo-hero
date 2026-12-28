/**
 * The spot test: some of each level's typos, one line at a time, against a clock, to see
 * whether the ones rated harder really take longer to find.
 */
import {
  applyEdit,
  type Change,
  chars,
  type Cue,
  type Edit,
  isHit,
  levelOf,
  type Level,
  type Rng,
  shuffle,
  tapAt,
  weightedPick,
  type WordFinder,
} from "@typo-hero/core";
import type { ReadLine, Statistics } from "./statistics";

export interface Spot {
  original: string;
  shown: string;
  edit: Edit;
}

/** What the person thought of a typo beside its rating. */
export type Opinion = "easier" | "harder" | null;

export interface Answer {
  spot: Spot;
  /** Seconds until it was found, or null when it was not. */
  seconds: number | null;
  wrong: number;
  opinion: Opinion;
}

export const PER_LEVEL = 4;

const pairOf = ({ start, end, replacement }: Change, cue: Cue) =>
  `${chars(cue.text).slice(start, end).join("")}>${replacement}`;

/**
 * Up to four typos of each level, in any order, each in a line of its own and none of them
 * twice. Those a game would plant most are the likeliest. A level with none is left out.
 */
export function pickSpots(lines: readonly ReadLine[], { typos }: Statistics, rng: Rng): Spot[] {
  const usedLines = new Set<string>();
  const usedPairs = new Set<string>();
  const spots: Spot[] = [];
  // From the hardest down, since the hardest are the fewest and should get their lines first.
  for (const level of [5, 4, 3, 2, 1] as Level[]) {
    let open = typos.filter((t) => t.chance > 0 && levelOf(t.edit.difficulty) === level);
    for (let i = 0; i < PER_LEVEL; i++) {
      open = open.filter(
        (t) =>
          !usedLines.has(lines[t.line]!.cue.text) &&
          !usedPairs.has(pairOf(t.edit, lines[t.line]!.cue)),
      );
      const found = weightedPick(open, (t) => t.chance, rng);
      if (!found) break;
      const { cue } = lines[found.line]!;
      usedLines.add(cue.text);
      usedPairs.add(pairOf(found.edit, cue));
      spots.push({
        original: cue.text,
        shown: applyEdit(cue.text, found.edit),
        edit: found.edit,
      });
    }
  }
  return shuffle(spots, rng);
}

/** Whether a tap on a character finds the typo: on the change itself, or on the word it is in. */
export function finds({ edit, shown }: Spot, index: number, words: WordFinder): boolean {
  if (isHit(edit, shown, index)) return true;
  const word = tapAt(shown, index, words);
  if (!word || word.gap) return false;
  const length = chars(edit.replacement).length;
  return word.from < edit.start + length && edit.start < word.to;
}

export interface Group {
  name: string;
  tries: number;
  found: number;
  /** The middle time of those found, in seconds, or null when none was. */
  median: number | null;
  /** Their mean rating. */
  rating: number;
}

const median = (list: readonly number[]): number | null => {
  if (!list.length) return null;
  const sorted = [...list].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
};

/** Answers grouped by something, such as their kind, in order of their mean rating. */
export function groupsOf(answers: readonly Answer[], by: (answer: Answer) => string): Group[] {
  const groups = new Map<string, Answer[]>();
  for (const answer of answers) {
    const name = by(answer);
    const group = groups.get(name);
    if (group) group.push(answer);
    else groups.set(name, [answer]);
  }
  return [...groups]
    .map(([name, group]) => {
      const times = group.flatMap((a) => (a.seconds === null ? [] : [a.seconds]));
      return {
        name,
        tries: group.length,
        found: times.length,
        median: median(times),
        rating: group.reduce((sum, a) => sum + a.spot.edit.difficulty, 0) / group.length,
      };
    })
    .sort((a, b) => a.rating - b.rating);
}

/** The answers as a table to paste into a spreadsheet. */
export function tableOf(answers: readonly Answer[]): string {
  const cell = (value: string | number) => String(value).replace(/[\t\n]+/g, " / ");
  const rows = answers.map(({ spot: { original, shown, edit }, seconds, wrong, opinion }) => [
    original,
    shown,
    edit.kind,
    edit.rule,
    edit.difficulty,
    seconds === null ? "" : Math.round(seconds * 100) / 100,
    wrong,
    opinion ?? "",
  ]);
  const head = ["line", "typo", "kind", "rule", "rating", "seconds", "wrong", "opinion"];
  return [head, ...rows].map((row) => row.map(cell).join("\t")).join("\n");
}
