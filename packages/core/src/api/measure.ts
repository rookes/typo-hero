/**
 * Measures: ways to say how alike two texts are. A measure turns a text into its own form
 * (phonemes, a sound code, a number), then compares two forms. See DESIGN.md, Measures.
 */

/**
 * The common roles a measure can play. Game packs ask for a role when any measure of that
 * kind will do. Other role names are allowed.
 */
export type MeasureRole = "spelling" | "rarity" | "sound" | "sight" | "typing" | (string & {});

/** A way to say how alike two texts are. Create one with `defineMeasure`. */
export interface Measure<Form = unknown> {
  /** A unique id, such as "cmu-phonemes". */
  id: string;
  /** What kind of likeness it measures, such as "sound". */
  role: MeasureRole;
  /** One sentence for people reading the pack. */
  about: string;
  /** The measure's form of a text, or null when it cannot tell (an unknown word, say). */
  encode(text: string): Form | null;
  /** How far apart two forms are, from 0 (the same) to 1 (nothing alike). */
  compare(a: Form, b: Form): number;
  /**
   * Dictionary words whose forms may lie within `maxDistance` of `form`, for looking words
   * up in reverse. It may return extra words, since each is checked with `compare`. Without
   * it, a lookup checks every word in the dictionary. The core's `exactIndex` and
   * `oneEditIndex` build common kinds.
   */
  near?(form: Form, maxDistance: number): Iterable<string>;
}

/** A word found by `Measures.similar`, with its distance under each measure asked for. */
export interface SimilarWord {
  word: string;
  distances: Record<string, number>;
}

/** The measures a language has, with fallbacks. Rules reach it as `ctx.measures`. */
export interface Measures {
  /**
   * A measure by its id or role. When the language has none, the spelling measure stands in
   * and a warning is logged once.
   */
  get(name: string): Measure;
  /** True when the language has a measure with this id or role. */
  has(name: string): boolean;
  /**
   * How far apart two texts are, from 0 to 1. When the measure cannot encode one of them,
   * the spelling measure is used for this pair.
   */
  distance(name: string, a: string, b: string): number;
  /** A text's form under a measure, remembered for next time. */
  encode(name: string, text: string): unknown;
  /**
   * Dictionary words like `text` under every measure named in `by`, each within its own
   * distance, closest first: `similar("there", { sound: 0, rarity: 0.3 })`. Candidates come
   * from the first named measure that can look words up (`near`), and there are none when
   * it cannot encode `text`. Without such a measure, every word is checked and a warning is
   * logged once.
   */
  similar(text: string, by: Readonly<Record<string, number>>, limit?: number): SimilarWord[];
  /** Every measure, built-in ones included. */
  list(): readonly Measure[];
}
