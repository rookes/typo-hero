/**
 * The English dictionary. Rules use it to ask "is this still a real word?", "how common is
 * it?" and "is this another accepted spelling?". The data comes from SCOWL (see
 * scripts/build-data.ts), with words written as they should be: "I" and "English" with a
 * capital. It loads only when a session is first built.
 */
import { createLexicon, type Lexicon, type VariantGroup } from "@typo-hero/core";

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

export async function loadEnglishLexicon(): Promise<Lexicon> {
  const [{ default: data }, { default: variantData }] = await Promise.all([
    import("../../data/words.json"),
    import("../../data/variants.json"),
  ]);
  const freq = new Map<string, number>();
  for (const [level, words] of Object.entries(data.levels as Record<string, string>)) {
    const count = FREQ_BY_LEVEL[level] ?? 1;
    for (const word of words.split(" ")) if (!freq.has(word)) freq.set(word, count);
  }
  // Variant spellings, such as color and colour. "same" groups sound the same.
  const variants: VariantGroup[] = [];
  for (const speech of ["same", "different"] as const)
    for (const group of variantData[speech]) variants.push({ forms: group.split(" "), speech });
  return createLexicon({
    words: [...freq.keys()].map((w) => [w, []] as const),
    freq,
    variants,
    // Straight and curly apostrophes are two ways to write the same thing: don't and don’t.
    characterVariants: ["'’"],
  });
}
