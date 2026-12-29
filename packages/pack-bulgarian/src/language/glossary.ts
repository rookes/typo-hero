/**
 * The dictionary players look words up in: what a word means, and where its stress falls.
 * Entries come from Wiktionary (data/glossary.json, built by scripts/build-data.ts). It is
 * large, so this file is only loaded once a player first looks a word up.
 */
import type { Gloss, Glossary, GlossReading, Lexicon } from "@typo-hero/core";
import data from "../../data/glossary.json";
import { VOWELS } from "./letters";
import { segmentBulgarian } from "./segment";

/** The glossary file, as scripts/build-data.ts writes it. */
export interface GlossaryData {
  /** Whose dictionary it is. */
  source: string;
  /**
   * One entry a line, in fields between tabs: the headword with its stress marked, its other
   * forms with commas between them, what kind of word it is, and then each meaning.
   */
  words: string;
}

const STRESS = "́";
/** A marked headword as it is written: учи́тел as учител. The accent of ѝ is its own. */
const plain = (marked: string) => marked.normalize("NFD").replaceAll(STRESS, "").normalize("NFC");

/** A word with a mark on its stressed vowel, counted from 0; short words need none. */
function markStress(word: string, stress: number | null): string | null {
  const isVowel = (ch: string) => VOWELS.includes(ch.toLowerCase());
  if (stress === null || [...word].filter(isVowel).length < 2) return null;
  let vowel = 0;
  return [...word].map((ch) => (isVowel(ch) && vowel++ === stress ? ch + STRESS : ch)).join("");
}

export function createBulgarianGlossary(
  data: GlossaryData,
  lexicon: Lexicon,
  stressOf: (word: string) => number | null,
): Glossary {
  // Entries by each of their forms. A word's own entry comes before those it is a form of.
  const own = new Map<string, string[]>();
  const formOf = new Map<string, string[]>();
  const add = (to: Map<string, string[]>, word: string, line: string) => {
    const list = to.get(word);
    if (list) list.push(line);
    else to.set(word, [line]);
  };
  for (const line of data.words.split("\n")) {
    const [marked, forms] = line.split("\t") as [string, string];
    add(own, plain(marked), line);
    if (forms) for (const form of forms.split(",")) add(formOf, form, line);
  }
  const entriesOf = (word: string) => [...(own.get(word) ?? []), ...(formOf.get(word) ?? [])];

  return {
    source: data.source,
    lookUp(text, at): Gloss | null {
      const word = segmentBulgarian(text, lexicon).find(
        ({ start, end }) => start <= at && at < end,
      );
      if (!word || !/\p{L}/u.test(word.text)) return null;
      const lower = word.text.toLowerCase();
      const readings = entriesOf(lower).map((line): GlossReading => {
        const [marked, , kind, ...senses] = line.split("\t") as [string, string, string];
        return { reading: marked, senses: senses.map((text) => ({ kind, text })) };
      });
      // The word's own entries know its stress when they all agree, as in вода́.
      const marked = new Set(own.get(lower)?.map((line) => line.split("\t")[0]!));
      const [only] = marked.size === 1 ? marked : [];
      const said =
        markStress(word.text, stressOf(lower)) ??
        (only?.normalize("NFD").includes(STRESS) ? only : null);
      // A form of another word shows which one: правиш, from пра́вя.
      const from = !own.has(lower) && readings[0] ? readings[0].reading : null;
      const reading = from ? `${said ?? word.text} (${from})` : said;
      return { ...word, reading, readings };
    },
  };
}

/** The dictionary, with its data. */
export const bulgarianGlossary = (
  lexicon: Lexicon,
  stressOf: (word: string) => number | null,
): Glossary => createBulgarianGlossary(data, lexicon, stressOf);
