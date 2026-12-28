// Language data loads with the first session, on phones too, so each file keeps to a budget.
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";

/** The most each data file may weigh once compressed for download, in KB. */
const BUDGETS: Record<string, number> = {
  "pack-cantonese/data/lexicon.json": 1200,
  // This one only loads when a player first looks a word up.
  "pack-cantonese/data/glossary.json": 1000,
  "pack-cantonese/data/sight.json": 150,
  "pack-cantonese/data/scripts.json": 30,
  "pack-cantonese/data/forms.json": 5,
  "pack-cantonese/data/collocations.json": 35,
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
