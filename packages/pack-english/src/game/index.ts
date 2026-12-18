/**
 * The English game pack: which mistakes to plant in English subtitles, and how hard each
 * one is to spot. It builds on the English language layer.
 *
 * This is the reference pack: docs/write-a-language-pack.md walks through it. A game pack
 * is one object made with `defineGamePack`, which checks it and explains any mistake.
 */
import { API_VERSION, defineGamePack, R } from "@typo-hero/core";
import { englishLanguage } from "../language";
import { capitalRules } from "./rules/capitals";
import { soundAlikeRules } from "./rules/sound-alike";
import { spellingRules } from "./rules/spelling";
import { wordRules } from "./rules/words";

export const english = defineGamePack({
  apiVersion: API_VERSION,
  id: "english",
  name: "English",
  language: englishLanguage,
  // The groups players see and can turn off. Every rule belongs to one.
  kinds: [
    { id: "spelling", label: "Spelling slips" },
    { id: "sound-alike", label: "Sound-alikes" },
    { id: "dropped", label: "Dropped words" },
    { id: "added", label: "Repeated words" },
    { id: "capitals", label: "Missing capitals" },
  ],
  // What each level holds, for the setup screen.
  levelNotes: [
    "Clear slips, like swapped or doubled letters.",
    "Slips in short, common words.",
    "Slips that still look like words.",
    "Sound-alikes and missing words.",
    "Typos that read almost right.",
  ],
  // The measures the rules use: the language must have a sound measure.
  needs: ["sound"],
  // When two rules make the same change, the earlier one wins.
  rules: [...soundAlikeRules, ...wordRules, ...capitalRules, ...spellingRules],
  // Difficulty parts shared by every rule: a typo is harder to find in a long line, or in
  // one that flashes by faster than usual.
  adjust: [R.part("long line", (_edit, line) => (line.spoken >= 45 ? 0.5 : 0)), R.fastLine()],
});
