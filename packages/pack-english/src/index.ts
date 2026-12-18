/**
 * The English language pack.
 *
 * This is the reference pack: docs/write-a-language-pack.md walks through it. A pack is one
 * object made with `definePack`, which checks it and explains any mistake.
 */
import { API_VERSION, definePack, R } from "@typo-hero/core";
import { loadEnglishLexicon } from "./lexicon";
import { soundAlikeRules } from "./rules/sound-alike";
import { spellingRules } from "./rules/spelling";
import { wordRules } from "./rules/words";

export const english = definePack({
  apiVersion: API_VERSION,
  id: "english",
  name: "English",
  language: "en",
  // The groups players see and can turn off. Every rule belongs to one.
  kinds: [
    { id: "spelling", label: "Spelling slips" },
    { id: "sound-alike", label: "Sound-alikes" },
    { id: "dropped", label: "Dropped words" },
    { id: "added", label: "Repeated words" },
  ],
  // When two rules make the same change, the earlier one wins.
  rules: [...soundAlikeRules, ...wordRules, ...spellingRules],
  loadLexicon: loadEnglishLexicon,
  // Difficulty parts shared by every rule: a typo is harder to find in a long line.
  adjust: [R.part("long line", (_edit, line) => (line.spoken >= 45 ? 0.5 : 0))],
});

export default english;
