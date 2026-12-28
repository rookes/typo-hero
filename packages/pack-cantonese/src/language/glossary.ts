/**
 * The dictionary players look words up in: how a word is read where it stands, and what it means.
 * Meanings come from words.hk (data/glossary.json, built by scripts/build-data.ts). Readings come
 * from the to-jyutping library, which goes by the whole line: 行 is haang4 in 行街 and hong4 in
 * 銀行. Both are large, so this file is only loaded once a player first looks a word up.
 */
import {
  chars,
  type Gloss,
  type Glossary,
  type GlossReading,
  isHan,
  type Lexicon,
  likeliestWords,
} from "@typo-hero/core";
import { getJyutpingList } from "to-jyutping";
import data from "../../data/glossary.json";
import { LONGEST_WORD } from "./lexicon";

/** The glossary file, as scripts/build-data.ts writes it. */
export interface GlossaryData {
  /** Whose dictionary it is. */
  source: string;
  /**
   * One entry a line, in fields between tabs: the word's forms, then for each reading "=" and its
   * syllables, followed by its meanings as "v.|to walk". Commas divide forms, and readings that
   * mean the same.
   */
  words: string;
}

/** Reads a text aloud: a syllable or more for each character, or null for one with none. */
export type ReadAloud = (text: string) => readonly (string | null)[];

export function createCantoneseGlossary(
  data: GlossaryData,
  lexicon: Lexicon,
  read: ReadAloud,
): Glossary {
  const entries = new Map<string, string>();
  for (const line of data.words.split("\n")) {
    const tab = line.indexOf("\t");
    for (const form of line.slice(0, tab).split(",")) entries.set(form, line.slice(tab + 1));
  }
  // Forms such as 説 and 說 are one word. Particles are not: 啦 and 喇 only share a sound group.
  const plain = (word: string) =>
    chars(word)
      .map((ch) => (lexicon.hasTag(ch, "particle") ? ch : lexicon.fold(ch)))
      .join("");
  const folded = new Map<string, string>();
  for (const [form, entry] of entries) {
    const key = plain(form);
    if (!entries.has(key) && !folded.has(key)) folded.set(key, entry);
  }
  const entryOf = (word: string) =>
    entries.get(word) ?? entries.get(plain(word)) ?? folded.get(plain(word));

  const counts = lexicon.frequencies();
  const split = likeliestWords(
    { has: (word) => entryOf(word) !== undefined, count: (word) => counts.get(word) ?? 0 },
    LONGEST_WORD,
  );

  return {
    source: data.source,
    lookUp(text, at): Gloss | null {
      const word = split(text).find(({ start, end }) => start <= at && at < end);
      if (!word) return null;
      const entry = entryOf(word.text);
      const isChinese = isHan(chars(word.text)[0]);
      if (!entry && !isChinese) return null;
      const said = isChinese ? read(text).slice(word.start, word.end) : [];
      const heard = said.length && said.every(Boolean) ? said.join(" ") : null;
      const list = entry ? readEntry(entry) : [];
      // The library knows the line, but words.hk knows the word: it has the last say.
      const here = list.findIndex(({ forms }) => heard !== null && forms.includes(heard));
      const first = list[Math.max(0, here)];
      const reading = here < 0 ? (first?.forms[0] ?? heard) : heard;
      const readings: GlossReading[] = (
        first ? [first, ...list.filter((r) => r !== first)] : []
      ).map(({ forms, senses }) => ({ reading: forms.join(" / "), senses }));
      return { ...word, reading, readings };
    },
  };
}

function readEntry(entry: string) {
  const list: { forms: string[]; senses: { kind: string; text: string }[] }[] = [];
  for (const field of entry.split("\t")) {
    if (field.startsWith("=")) list.push({ forms: field.slice(1).split(","), senses: [] });
    else {
      const bar = field.indexOf("|");
      list.at(-1)!.senses.push({ kind: field.slice(0, bar), text: field.slice(bar + 1) });
    }
  }
  return list;
}

/** The dictionary, with its data. */
export const cantoneseGlossary = (lexicon: Lexicon): Glossary =>
  createCantoneseGlossary(data, lexicon, (text) =>
    getJyutpingList(text).map(([, reading]) => reading),
  );
