/**
 * Builds data/words.json, the English pack's word list, from SCOWL (through the
 * wordlist-english package). Run it with `npm run build:words -w @typo-hero/pack-english`.
 *
 * SCOWL sorts words into size levels: level 10 holds the commonest words, and higher levels
 * hold rarer ones. The pack uses the level as a rough measure of how common a word is.
 * Levels above 60 are left out; they are mostly rare and technical words.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const LEVELS = [10, 20, 35, 40, 50, 55, 60];
const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));

const levels: Record<string, string> = {};
let total = 0;
for (const level of LEVELS) {
  const words: string[] = require(`wordlist-english/english-words-${level}.json`);
  levels[level] = words.join(" ");
  total += words.length;
}

const version = JSON.parse(
  readFileSync(require.resolve("wordlist-english/package.json"), "utf8"),
).version;
const out = {
  about: `English words from SCOWL (wordlist-english ${version}), levels ${LEVELS.join(", ")}. See SCOWL-LICENSE.txt. Built by scripts/build-words.ts.`,
  levels,
};
writeFileSync(join(here, "../data/words.json"), JSON.stringify(out) + "\n");
console.log(`Wrote ${total} words.`);
