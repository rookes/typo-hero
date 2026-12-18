// A small pack for tests: simple typos that work in any language.
import { API_VERSION, defineGamePack, defineLanguage, R } from "../../src/index";

/** A language with no dictionary: only the built-in measures and word splitter. */
export const anyLanguage = defineLanguage({
  apiVersion: API_VERSION,
  id: "any",
  name: "Any language",
  code: "und",
});

export const generic = defineGamePack({
  apiVersion: API_VERSION,
  id: "generic",
  name: "Generic",
  language: anyLanguage,
  kinds: [
    { id: "swap", label: "Wrong letter" },
    { id: "omit", label: "Dropped letter" },
    { id: "double", label: "Doubled letter" },
    { id: "transpose", label: "Swapped letters" },
  ],
  rules: [
    {
      id: "swap",
      kind: "swap",
      about: "Replaces a letter with a random one from the subtitles.",
      where: R.eachChar({ is: { letter: true } }),
      change: R.randomFromCorpus(),
      difficulty: 1.5,
    },
    {
      id: "omit",
      kind: "omit",
      about: "Drops a letter.",
      where: R.eachChar({ is: { letter: true } }),
      change: R.drop(),
      difficulty: 2,
      examples: { hello: ["helo", "ello"] },
      never: ["…!?"],
    },
    {
      id: "double",
      kind: "double",
      about: "Types a letter twice.",
      where: R.eachChar({ is: { letter: true } }),
      change: R.double(),
      difficulty: 1.5,
      examples: { cat: ["ccat", "caat", "catt"] },
    },
    {
      id: "transpose",
      kind: "transpose",
      about: "Swaps two neighboring letters.",
      where: R.eachChar({ is: { letter: true } }),
      change: R.transpose(),
      difficulty: 2,
      examples: { form: ["from", "fomr"] },
      never: { book: ["book"] },
    },
  ],
});
