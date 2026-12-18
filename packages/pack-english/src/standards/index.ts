/**
 * English subtitle standards. Each one says which spellings count as correct. With no
 * standard, every accepted spelling that sounds the same counts (color and colour alike).
 *
 * The lists come from SCOWL (see scripts/build-data.ts) and load only when a standard is
 * first used.
 */
import { API_VERSION, defineStandard, type Standard } from "@typo-hero/core";

const preferred = async (region: "us" | "gb") =>
  (await import("../../data/standards.json")).default[region];

export const americanSpelling: Standard = defineStandard({
  apiVersion: API_VERSION,
  id: "english-us",
  name: "American spelling",
  language: "english",
  about: "Color, realize, traveled: British spellings count as mistakes.",
  load: async () => ({ prefer: await preferred("us") }),
});

export const britishSpelling: Standard = defineStandard({
  apiVersion: API_VERSION,
  id: "english-gb",
  name: "British spelling",
  language: "english",
  about: "Colour, realise, travelled: American spellings count as mistakes.",
  load: async () => ({ prefer: await preferred("gb") }),
});

export const englishStandards = [americanSpelling, britishSpelling];
