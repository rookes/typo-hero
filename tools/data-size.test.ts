// Language data loads with the first session, on phones too, so each file keeps to a budget.
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";

/** The most each data file may weigh once compressed for download, in KB. */
const BUDGETS: Record<string, number> = {
  "pack-bulgarian/data/words.json": 550,
  "pack-bulgarian/data/counts.json": 220,
  "pack-bulgarian/data/wiktionary.json": 35,
  // Glossaries only load when a player first looks a word up.
  "pack-bulgarian/data/glossary.json": 700,
  "pack-cantonese/data/lexicon.json": 1200,
  "pack-cantonese/data/glossary.json": 1000,
  "pack-cantonese/data/sight.json": 150,
  "pack-cantonese/data/scripts.json": 30,
  "pack-cantonese/data/forms.json": 5,
  "pack-cantonese/data/collocations.json": 200,
  "pack-cantonese/data/standards.json": 10,
  "pack-cantonese/data/particles.json": 5,
};

describe("language data", () => {
  for (const [file, budget] of Object.entries(BUDGETS))
    it(`${file} stays under ${budget} KB compressed`, () => {
      const data = readFileSync(new URL(`../packages/${file}`, import.meta.url));
      expect(gzipSync(data).length / 1024).toBeLessThan(budget);
    });
});
