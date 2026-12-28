/**
 * Putting a segment right once its marks are locked in: which characters of each line give way
 * to which, and how the line is split up to draw that.
 */
import {
  chars,
  isSpace,
  type ProofLine,
  type ProofScore,
  type Range,
  type WordFinder,
} from "@typo-hero/core";
import { runsOf } from "./words";

/** Characters of a line that give way to the right ones: none for text that was dropped. */
export interface Swap extends Range {
  /** Its place among the line's swaps. */
  number: number;
  was: string;
  now: string;
  /** Whether the player caught it, in whole or in part. */
  look: "caught" | "found" | "missed";
  /** Where it comes in the reveal, in milliseconds. */
  delay: number;
}

/** A swap on a segment's text, and the typo it puts right. */
export interface SegmentSwap extends Omit<Swap, "number" | "delay"> {
  /** The typo's number, and where all that its answer replaces begins. */
  typo: number;
  start: number;
}

/**
 * What changes on a segment. Only the characters that differ do: "recieve" keeps all but two of
 * its own.
 */
export function segmentSwaps(score: Pick<ProofScore, "text" | "original" | "typos">) {
  const text = chars(score.text);
  const right = chars(score.original);
  /** How much further on the right text is by here. */
  let shift = 0;
  return score.typos.flatMap(({ replaced, edit, outcome: look }, typo): SegmentSwap[] => {
    const at = replaced.from + shift;
    const now = right.slice(at, at + edit.end - edit.start);
    const was = text.slice(replaced.from, replaced.to);
    shift += now.length - was.length;
    return differences(was, now).map((part) => {
      const from = replaced.from + part.at;
      return {
        from,
        to: from + part.was.length,
        was: part.was.join(""),
        now: part.now.join(""),
        look,
        typo,
        start: replaced.from,
      };
    });
  });
}

/** What changes on one line of a segment. `step` is the time between typos (see `revealStep`). */
export function swapsOn({ from, shown }: ProofLine, score: ProofScore, step: number): Swap[] {
  const length = chars(shown).length;
  return segmentSwaps(score)
    .filter(({ start }) => start >= from && start <= from + length)
    .map((swap, number) => ({
      number,
      from: swap.from - from,
      to: swap.to - from,
      was: swap.was,
      now: swap.now,
      look: swap.look,
      delay: swap.typo * step,
    }));
}

/** The stretches where two texts differ, once what they start and end with alike is set aside. */
function differences(was: string[], now: string[]) {
  let start = 0;
  while (start < was.length && start < now.length && was[start] === now[start]) start++;
  let end = 0;
  while (end < Math.min(was.length, now.length) - start && was.at(-1 - end) === now.at(-1 - end))
    end++;
  const [a, b] = [was.slice(start, was.length - end), now.slice(start, now.length - end)];
  if (a.length !== b.length) return [{ at: start, was: a, now: b }];
  const parts: { at: number; was: string[]; now: string[] }[] = [];
  a.forEach((ch, i) => {
    if (ch === b[i]) return;
    const last = parts.at(-1);
    if (last && last.at + last.was.length === start + i) {
      last.was.push(ch);
      last.now.push(b[i]!);
    } else parts.push({ at: start + i, was: [ch], now: [b[i]!] });
  });
  return parts;
}

/** Characters drawn together: a word, or what is between two. */
export interface SwapGroup {
  word: boolean;
  /** Something in it changes. */
  swaps: boolean;
  /** Its characters, by their places in the line, and its swaps. */
  pieces: (number | Swap)[];
}

/** A line split into words, with each swap inside the word it belongs to. */
export function swapGroups(text: string, swaps: readonly Swap[], words: WordFinder): SwapGroup[] {
  type Open = Range & { word: boolean; swaps: Swap[] };
  let groups: Open[] = runsOf(text, [], words).map(({ from, to, word }) => ({
    from,
    to,
    word,
    swaps: [],
  }));
  for (const swap of swaps) {
    const { from, to } = swap;
    if (from < to) {
      // One that spans several words makes them one.
      const over = groups.filter((g) => g.from < to && from < g.to);
      const whole: Open = {
        from: over[0]!.from,
        to: over.at(-1)!.to,
        word: over.some((g) => g.word) || !!swap.now.trim(),
        swaps: [...over.flatMap((g) => g.swaps), swap],
      };
      groups = [
        ...groups.slice(0, groups.indexOf(over[0]!)),
        whole,
        ...groups.slice(groups.indexOf(over.at(-1)!) + 1),
      ];
      continue;
    }
    // Dropped text goes back in its word: around it, or else the one that it would touch.
    const now = chars(swap.now);
    const home =
      groups.find((g) => g.from < from && from < g.to) ??
      (isSpace(now[0]) ? undefined : groups.find((g) => g.word && g.to === from)) ??
      (isSpace(now.at(-1)) ? undefined : groups.find((g) => g.word && g.from === from));
    if (home) home.swaps.push(swap);
    else {
      const at = groups.findIndex((g) => g.from >= from);
      groups.splice(at < 0 ? groups.length : at, 0, {
        from,
        to,
        word: !!swap.now.trim(),
        swaps: [swap],
      });
    }
  }
  return groups.map(({ from, to, word, swaps }) => {
    const pieces: SwapGroup["pieces"] = [];
    for (let i = from; i <= to;) {
      pieces.push(...swaps.filter((s) => s.from === s.to && s.from === i));
      if (i === to) break;
      const swap = swaps.find((s) => s.from === i && s.to > i);
      pieces.push(swap ?? i);
      i = swap?.to ?? i + 1;
    }
    return { word, swaps: swaps.length > 0, pieces };
  });
}
