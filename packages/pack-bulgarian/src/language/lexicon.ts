/**
 * The Bulgarian dictionary. Rules use it to ask "is this still a real word?", "how common is
 * it?", "which form is this?" and "how do people misspell it?". Each data file holds one
 * source's facts, and their lists share one order: the words of words.json, then those of
 * wiktionary.json (see scripts/build-data.ts). It loads only when a session is first built.
 */
import { createLexicon, type Lexicon, type VariantGroup } from "@typo-hero/core";
import { TAGS } from "./tags";

/** The dictionary, with what only the sound measure needs. */
export interface BulgarianFacts {
  lexicon: Lexicon;
  /** The number of a word's stressed vowel, from 0, or null when unknown. */
  stressOf(word: string): number | null;
}

/** The files, as scripts/build-data.ts writes them. */
export interface LexiconData {
  words: { words: string; tags: string };
  wiktionary: { words: string; stress: string };
  counts: { counts: string; misspellings: readonly string[] };
}

/** Numbers have a short form, right in writing too, and the long one is read aloud as it. */
const NUMBER_FORMS: readonly (readonly string[])[] = [
  "единадесет единайсет",
  "дванадесет дванайсет",
  "тринадесет тринайсет",
  "четиринадесет четиринайсет",
  "петнадесет петнайсет",
  "шестнадесет шестнайсет",
  "седемнадесет седемнайсет",
  "осемнадесет осемнайсет",
  "деветнадесет деветнайсет",
  "двадесет двайсет",
  "тридесет трийсет",
  "четиридесет четиресет",
  "шестдесет шейсет",
].map((forms) => forms.split(" "));

/** Words with more than one accepted form: numbers, and titles that may be written short. */
const VARIANTS: readonly VariantGroup[] = [
  ...NUMBER_FORMS,
  ...["г-н господин", "г-жа госпожа", "г-ца госпожица", "д-р доктор"].map((f) => f.split(" ")),
].map((forms) => ({ forms, speech: "same" }));

export function createBulgarianFacts(data: LexiconData): BulgarianFacts {
  const words = `${data.words.words} ${data.wiktionary.words}`.split(" ");
  // A few variant forms, such as д-р, are in neither list.
  const more = VARIANTS.flatMap(({ forms }) => forms).filter((form) => !words.includes(form));
  const counts = data.counts.counts.split(" ");
  const place = new Map(words.map((word, i) => [word, i]));
  const tagged: Record<string, string[]> = {};
  for (const tag of Object.keys(TAGS)) tagged[tag] = [];
  for (let i = 0; i < data.words.tags.length; i++) {
    const sum = parseInt(data.words.tags[i]!, 16);
    if (sum) for (const [tag, n] of Object.entries(TAGS)) if (sum & n) tagged[tag]!.push(words[i]!);
  }
  return {
    lexicon: createLexicon({
      words: [...words, ...more].map((word) => [word, []] as const),
      freq: new Map(words.map((word, i) => [word, Number(counts[i])])),
      variants: VARIANTS,
      tags: tagged,
      misspellings: data.counts.misspellings.map((line) => {
        const [right, wrong, count] = line.split("=") as [string, string, string];
        return [right, wrong, Number(count)] as const;
      }),
    }),
    stressOf(word) {
      const mark = data.wiktionary.stress[place.get(word) ?? -1] ?? "-";
      return mark === "-" ? null : parseInt(mark, 36);
    },
  };
}

let facts: Promise<BulgarianFacts> | null = null;

/** Loads the data once, for the dictionary and the sound measure alike. */
export function loadBulgarianFacts(): Promise<BulgarianFacts> {
  facts ??= Promise.all([
    import("../../data/words.json"),
    import("../../data/wiktionary.json"),
    import("../../data/counts.json"),
  ]).then(([words, wiktionary, counts]) =>
    createBulgarianFacts({
      words: words.default,
      wiktionary: wiktionary.default,
      counts: counts.default,
    }),
  );
  return facts;
}
