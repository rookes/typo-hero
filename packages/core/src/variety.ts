/**
 * Keeping a run varied: what has been planted lately, so that the same typo does not come
 * back, no one word is changed over and over, and each kind of typo gets its share.
 *
 * Without it, a name said in every other line would be misspelled the same way each time,
 * and a kind that only a few lines have a typo for would hardly be seen.
 */
import type { Edit, KindMix } from "./api/game-pack";
import { applyEdit } from "./edits";
import type { WordFinder } from "./marks";
import { chars, clamp } from "./text";

/** How many typos back to look. A run holds about 25, and Hunt has no end. */
const MEMORY = 40;
/** How likely a change is to be planted again: only when there is hardly anything else. */
const AGAIN = 0.0001;
/** How likely each earlier change to a word leaves it to be changed again. */
const SAME_WORD = 0.2;
/** The most typos a kind counts as ahead of or behind its share, so chance still has a say. */
const MOST_AHEAD = 3;

type Place = Pick<Edit, "start" | "end" | "replacement">;

interface Planted {
  kind: string;
  /** The words it touched, and what they became. */
  was: string;
  now: string;
}

/** How likely each choice in one line should be, given what was planted before it. */
export interface LineVariety {
  /** A multiplier for an edit's chance: 1 for something new, near 0 for a repeat. */
  edit(edit: Place): number;
  /** The same change was planted lately. */
  repeats(edit: Place): boolean;
  /** A multiplier for a kind's share of the mix, above 1 for one that has had too few. */
  kind(id: string, mix: KindMix): number;
}

export type Variety = ReturnType<typeof createVariety>;

/** Start with nothing planted. `words` finds the words of a line, as the language does. */
export function createVariety(words: WordFinder) {
  const planted: Planted[] = [];

  /** The words of a line, found once for all its edits. */
  function changeIn(text: string) {
    const all = words(text);
    const c = chars(text);
    return (edit: Place): Omit<Planted, "kind"> => {
      const touched = all.filter((w) => w.from < edit.end && w.to > edit.start);
      // Text added between words touches none: it is known by what was added.
      const from = Math.min(edit.start, ...touched.map((w) => w.from));
      const to = Math.max(edit.end, ...touched.map((w) => w.to));
      const was = c.slice(from, to).join("");
      const at = { start: edit.start - from, end: edit.end - from };
      return { was, now: applyEdit(was, { ...at, replacement: edit.replacement }) };
    };
  }

  return {
    /** A line about to get a typo. */
    on(text: string): LineVariety {
      const changeOf = changeIn(text);
      const repeats = (edit: Place) => {
        const { was, now } = changeOf(edit);
        return planted.some((p) => p.was === was && p.now === now);
      };
      return {
        repeats,
        edit(edit) {
          if (repeats(edit)) return AGAIN;
          const { was } = changeOf(edit);
          return was ? SAME_WORD ** planted.filter((p) => p.was === was).length : 1;
        },
        kind(id, mix) {
          const total = Object.values(mix).reduce((sum, share) => sum + share, 0);
          if (!(total > 0)) return 1;
          const had = planted.filter((p) => p.kind === id).length;
          const ahead = had - (planted.length * (mix[id] ?? 0)) / total;
          return Math.exp(-clamp(ahead, -MOST_AHEAD, MOST_AHEAD));
        },
      };
    },

    /** Remember a typo planted in a line. */
    add(text: string, edit: Pick<Edit, "kind"> & Place) {
      planted.push({ kind: edit.kind, ...changeIn(text)(edit) });
      if (planted.length > MEMORY) planted.shift();
    },
  };
}
