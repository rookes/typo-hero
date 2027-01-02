/**
 * The Cantonese sight measure: how alike two texts look. It is an edit distance over
 * characters where a lookalike character (己 for 已, 末 for 未) costs less than another one.
 * The cost is a share of the longer text, but never of more than two characters, the length
 * of most words: one wrong character stands out as much in a long word as in a short one.
 *
 * The lookalikes (data/sight.json) are characters that share a large part in the same place (喎 and
 * 禍 share 咼, but 計 and 信 have 言 on different sides), read from a table of how characters are
 * built, plus the few close pairs with no part in common (貴 and 責) or with much the same shape at
 * a glance (鍾 and 鐘), found by drawing characters in a font and comparing the ink, then the shapes
 * once blurred. Where people have judged a pair, that decides. A character and its Simplified form
 * (來 and 来) cost what data/forms.json says. See scripts/build-data.ts and DESIGN.md, Cantonese
 * measures.
 */
import { chars, defineMeasure, editDistance, type Lexicon, type Measure } from "@typo-hero/core";

/** How lookalikes are found and what changes cost. */
export const SIGHT = {
  /** The size of the square each character is drawn in, in pixels. */
  size: 64,
  /** The pixels of ink one character has and the other lacks that make them unlike. */
  fullDifference: 360,
  /**
   * The share of each character's strokes that a part they have in common must make for
   * them to look alike. 喎 and 禍 share 咼, which is 75% and 64% of them; 喎 and 㖞 share
   * only 口.
   */
  sharedPart: 0.65,
  /**
   * The same for a part of only three strokes, which says less: 可 and 叫 both have a 口, but 天 is
   * nearly all 大.
   */
  smallPart: 0.7,
  /**
   * How far that part may be from its place in the other character, as a share of the square: 言 in
   * 計 and in 信 is half of it apart.
   */
  partMoved: 0.3,
  /**
   * Below this share of the strokes, the rest of the two characters must not spoil the likeness: their
   * strokes must run alike too. 執 has all of 幸 in its left half, but nobody mixes them up.
   */
  mostlyShared: 0.76,
  /**
   * How unlike their strokes may run, from 0 to 1. A blur sees only where the ink is, so 正 and 王 are
   * both a stack of bars to it. This compares which way the strokes run in each part of the square.
   */
  keepEdges: 0.3,
  /** The cheapest a shared part makes a change: even a part that is all of one is a change. */
  leastCost: 0.1,
  /**
   * The highest ink cost, from 0 to 1, at which two common characters with no shared part
   * still look alike (貴 and 責 cost 0.08).
   */
  keep: 0.2,
  /** The same for a rare character, which only a near copy of a common one (市 and 巿) matches. */
  keepRare: 0.1,
  /** How much characters are blurred, in pixels, to compare their shapes (鍾 and 鐘). */
  shapeBlur: 2,
  /** How unlike those shapes must be, from 0 to 1, to look nothing alike. */
  fullShapeDifference: 0.4,
  /** The highest cost at which two shapes still look alike. */
  keepShape: 0.4,
  /**
   * How unlike the strokes of two such shapes may run: 鐘 and 鍾 are 0.03 apart, 正 and 王 0.14. Two
   * that share a good part in the same place, such as 離 and 雞, may be further apart.
   */
  keepShapeEdges: 0.08,
  keepSharedEdges: 0.25,
  /** The share of the strokes that such a part must make: 通 and 過 share 辶, which is too little. */
  goodPart: 0.4,
  /**
   * The highest ink cost at which two characters that share only a radical look alike. 飲 and 飽 are
   * as alike as any two with 食 on the left: it says what they are about, and the rest tells them apart.
   */
  keepRadical: 0.5,
  /** What a pair costs that people have judged alike, or only somewhat alike (scripts/judged.ts). */
  judgedAlike: 0.4,
  judgedSomewhat: 0.8,
  /** How much characters are blurred, in pixels, before finding which way their strokes run. */
  edgeBlur: 1,
  /** The cells along a side of the square, and the directions, that strokes are sorted into. */
  edgeCells: 8,
  edgeDirections: 8,
  /** The most lookalikes kept for each character, among characters people use. */
  mostLookalikes: 12,
  /** And among rare characters that an input method still offers. */
  mostRare: 2,
  /**
   * For a character and its Simplified form, how much each is blurred before the two are
   * compared, in pixels, as an eye passing over a line sees shapes and not strokes.
   */
  blur: 3,
  /** How unlike the blurred shapes must be, from 0 to 1, to look nothing alike. */
  fullBlurDifference: 0.625,
  /**
   * The most that a character and its Simplified form cost when one has the other's two halves the
   * other way round: 夠 and 够. Nothing is missing from either, so the eye passes over it.
   */
  turned: 0.15,
  /** A character typed twice, or one of a pair left out. */
  doubled: 0.5,
  /** Two neighbouring characters swapped. */
  swap: 0.5,
  /** A letter written in the other case. */
  case: 0.3,
  /** The most characters a change is shared across: longer texts count as this long. */
  span: 2,
};

/** The sight data, as scripts/build-data.ts writes it. */
export interface SightData {
  size: number;
  /**
   * One character a line: the character, then each lookalike followed by its cost in hundredths.
   * A pair is listed once, under either character.
   */
  lookalikes: string;
}

/** True when `list[i]` repeats a neighbour. */
const doubled = (list: readonly string[], i: number) =>
  list[i - 1] === list[i] || list[i + 1] === list[i];

export function createSightMeasure(
  data: SightData,
  lexicon: Lexicon,
  forms: readonly (readonly [ch: string, form: string, unlike: number])[] = [],
): Measure<string[]> {
  const alike = new Map<string, Map<string, number>>();
  const add = (ch: string, other: string, cost: number) => {
    const costs = alike.get(ch);
    if (costs) costs.set(other, cost);
    else alike.set(ch, new Map([[other, cost]]));
  };
  for (const line of data.lookalikes.split("\n")) {
    const [ch, list] = line.split("\t") as [string, string];
    for (const item of list.split(" ")) {
      const [other] = chars(item) as [string];
      const cost = Number(item.slice(other.length)) / 100;
      add(ch, other, cost);
      add(other, ch, cost);
    }
  }
  // Kept apart from the lookalikes: a Simplified form is never offered as one of them.
  const formCosts = new Map<string, number>();
  for (const [ch, form, unlike] of forms)
    for (const pair of [ch + form, form + ch]) formCosts.set(pair, unlike);
  const change = (from: string, to: string) => {
    const listed = alike.get(from)?.get(to) ?? formCosts.get(from + to);
    if (listed !== undefined) return listed;
    return from.toLowerCase() === to.toLowerCase() ? SIGHT.case : 1;
  };
  const span = (a: readonly string[], b: readonly string[]) =>
    Math.min(SIGHT.span, Math.max(a.length, b.length));

  return defineMeasure<string[]>({
    id: "cantonese-sight",
    role: "sight",
    about: "How alike two texts look, where lookalike characters, doubles and swaps count less.",
    encode: (text) => chars(text),
    compare: (a, b) =>
      a.length || b.length
        ? Math.min(
            1,
            editDistance(a, b, {
              change,
              add: (_ch, j, list) => (doubled(list, j) ? SIGHT.doubled : 1),
              remove: (_ch, i, list) => (doubled(list, i) ? SIGHT.doubled : 1),
              swap: () => SIGHT.swap,
            }) / span(a, b),
          )
        : 0,
    // Words one lookalike away: the only near matches that stay under a full change.
    *near(form, maxDistance) {
      const text = form.join("");
      if (lexicon.has(text)) yield text;
      const most = maxDistance * span(form, form);
      for (let i = 0; i < form.length; i++)
        for (const [other, cost] of alike.get(form[i]!) ?? []) {
          if (cost > most) continue;
          const word = [...form.slice(0, i), other, ...form.slice(i + 1)].join("");
          if (lexicon.has(word)) yield word;
        }
    },
  });
}
