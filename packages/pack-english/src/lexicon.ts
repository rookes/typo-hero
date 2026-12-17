/**
 * The English dictionary. Rules use it to ask "is this still a real word?" and "how common
 * is it?". The word list comes from SCOWL and loads only when a session is first built.
 */
import { createLexicon, type Lexicon } from "@typo-hero/core";

/**
 * How common a word is, from its SCOWL size level: words in level 10 are the commonest.
 * The numbers only need to put words in order.
 */
const FREQ_BY_LEVEL: Record<string, number> = {
  "10": 100,
  "20": 60,
  "35": 35,
  "40": 25,
  "50": 15,
  "55": 10,
  "60": 5,
};

/** Contractions are missing from SCOWL, but subtitles are full of them. */
// prettier-ignore
export const CONTRACTIONS = [
  "I'm", "I've", "I'll", "I'd", "you're", "you've", "you'll", "you'd", "he's", "he'll", "he'd",
  "she's", "she'll", "she'd", "it's", "it'll", "we're", "we've", "we'll", "we'd", "they're",
  "they've", "they'll", "they'd", "that's", "there's", "here's", "what's", "who's", "where's",
  "let's", "don't", "doesn't", "didn't", "can't", "couldn't", "won't", "wouldn't", "shouldn't",
  "isn't", "aren't", "wasn't", "weren't", "haven't", "hasn't", "hadn't", "mustn't", "ain't",
];

export async function loadEnglishLexicon(): Promise<Lexicon> {
  const { default: data } = await import("../data/words.json");
  const freq = new Map<string, number>();
  for (const [level, words] of Object.entries(data.levels as Record<string, string>)) {
    const count = FREQ_BY_LEVEL[level] ?? 1;
    for (const word of words.split(" ")) if (!freq.has(word)) freq.set(word, count);
  }
  for (const word of CONTRACTIONS) {
    freq.set(word, 60);
    freq.set(word.replace("'", "’"), 60);
  }
  return createLexicon({ words: [...freq.keys()].map((w) => [w, []] as const), freq });
}
