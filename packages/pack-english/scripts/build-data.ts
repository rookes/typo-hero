/**
 * Builds the English pack's data files. Run it with `npm run build:data -w @typo-hero/pack-english`.
 *
 * - data/words.json: the dictionary, from SCOWL (the wordlist-english package). SCOWL sorts
 *   words into size levels: level 10 holds the commonest words, and higher levels hold rarer
 *   ones. The pack uses the level as a rough measure of how common a word is. Every regional
 *   spelling is included; levels above 60 are left out (mostly rare and technical words).
 * - data/variants.json: groups of variant spellings, such as color and colour, from SCOWL's
 *   newer database. The CMU Pronouncing Dictionary says whether each group's forms sound the
 *   same ("same") or not ("different"). See DESIGN.md, Standards.
 * - data/standards.json: the forms American and British spelling prefer.
 *
 * SCOWL's newer data is downloaded once, from a fixed release, and checked against a known
 * checksum. Its own build step needs Python and SQLite, so this script reads its main data
 * file (scowl-pre.txt) directly; the small adjustments the full build makes are skipped.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { dictionary as cmu } from "cmu-pronouncing-dictionary";

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const dataDir = join(here, "../data");

// ---- 1. The dictionary ----------------------------------------------------------------

const LEVELS = [10, 20, 35, 40, 50, 55, 60];
const REGIONS = ["english", "american", "british", "canadian", "australian"];

const levelOf = new Map<string, number>();
for (const level of LEVELS) {
  for (const region of REGIONS) {
    const words: string[] = require(`wordlist-english/${region}-words-${level}.json`);
    for (const word of words) if (!levelOf.has(word)) levelOf.set(word, level);
  }
}
const levels: Record<string, string> = {};
for (const level of LEVELS)
  levels[level] = [...levelOf]
    .filter(([, l]) => l === level)
    .map(([w]) => w)
    .join(" ");

const wordlistVersion = JSON.parse(
  readFileSync(require.resolve("wordlist-english/package.json"), "utf8"),
).version;
writeFileSync(
  join(dataDir, "words.json"),
  JSON.stringify({
    about: `English words from SCOWL (wordlist-english ${wordlistVersion}), levels ${LEVELS.join(", ")}, every regional spelling. See SCOWL-LICENSE.txt. Built by scripts/build-data.ts.`,
    levels,
  }) + "\n",
);
console.log(`words.json: ${levelOf.size} words.`);

// ---- 2. Variant groups from SCOWL's newer database ---------------------------------------

const SCOWL_RELEASE = "rel-2026.02.25";
const SCOWL_URL = `https://raw.githubusercontent.com/en-wl/wordlist/${SCOWL_RELEASE}/data/scowl-pre.txt`;
const SCOWL_SHA256 = "c4f5cfaabce46bc6fe151c2aa29b121425aa045a14166ed6daaffe2cc872f0f3";

async function scowlText(): Promise<string> {
  const cacheDir = join(here, "../.cache");
  const file = join(cacheDir, `scowl-pre-${SCOWL_RELEASE}.txt`);
  if (!existsSync(file)) {
    console.log(`Downloading ${SCOWL_URL}`);
    const response = await fetch(SCOWL_URL);
    if (!response.ok) throw new Error(`Download failed: ${response.status}`);
    mkdirSync(cacheDir, { recursive: true });
    writeFileSync(file, Buffer.from(await response.arrayBuffer()));
  }
  const bytes = readFileSync(file);
  const sum = createHash("sha256").update(bytes).digest("hex");
  if (sum !== SCOWL_SHA256)
    throw new Error(`${file} has checksum ${sum}, expected ${SCOWL_SHA256}. Delete it and retry.`);
  return bytes.toString("utf8");
}

/** A spelling code (A American, B British, …) with its variant level ("" when preferred). */
type Spelling = { code: string; level: string };
type Form = { word: string; spellings: Spelling[] };

/** Variant levels that still mark an accepted spelling. Archaic, uncommon and invalid do not. */
const ACCEPTED = new Set(["", ".", "=", "?", "v", "~", "V"]);
/** Levels that mark a form a region prefers, or one of several equal forms. */
const PREFERRED = new Set(["", ".", "=", "?"]);
const VARIANT_INFO = /^(?:[ABZCD_][.=?v~V\-@x]?)(?: (?:[ABZCD_][.=?v~V\-@x]?|\{\d+\}))*$/;

const parseSpellings = (info: string): Spelling[] =>
  info
    .split(" ")
    .filter((t) => !t.startsWith("{"))
    .map((t) => ({ code: t[0]!, level: t.slice(1) }));

/** A word with SCOWL's notes stripped, or null for a placeholder or a rare form. */
function cleanWord(raw: string): string | null {
  const word = raw.trim();
  if (word === "-" || /[@!~-]$/.test(word) || /^[-@!]/.test(word)) return null;
  const plain = word.replace(/[*†]+$/, "");
  return /^[\p{L}'’]+$/u.test(plain) ? plain : null;
}

/** Split on ", " outside brackets. */
function splitEntries(text: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "(") depth++;
    else if (text[i] === ")") depth--;
    else if (depth === 0 && text.startsWith(", ", i)) {
      out.push(text.slice(start, i));
      start = i + 2;
    }
  }
  out.push(text.slice(start));
  return out;
}

interface Line {
  info: string | null;
  lemma: string | null;
  entries: string[];
}

function parseLine(raw: string): Line | null {
  const text = raw.replace(/\s#.*$/, "");
  const first = text.indexOf(": ");
  if (first < 0) return null;
  let rest = text.slice(first + 2);
  let info: string | null = null;
  const second = rest.indexOf(": ");
  const head = second < 0 ? rest : rest.slice(0, second);
  if (head === "+") return null; // an override line, used only by SCOWL's own build
  if (VARIANT_INFO.test(head)) {
    info = head;
    rest = second < 0 ? "" : rest.slice(second + 2);
  }
  const split = rest.indexOf(": ");
  const lemmaInfo = split < 0 ? rest : rest.slice(0, split);
  const entries = split < 0 ? [] : splitEntries(rest.slice(split + 2));
  const lemma = lemmaInfo.replace(/\s*[<{(].*$/, "");
  return { info, lemma: lemma.includes(" ") ? null : lemma, entries };
}

/** The forms in one slot of a group: the same word in each spelling. */
type Slot = Form[];

/** Every slot of variant spellings in a SCOWL group (one sense of a word). */
function slotsOf(lines: Line[]): Slot[] {
  const slots: Slot[] = [];
  // Lines with the same variant info line up: the k-th "A" line matches the k-th "B" line,
  // and their entries match one by one.
  const byInfo = new Map<string, Line[]>();
  for (const line of lines) {
    if (!line.info) continue;
    const list = byInfo.get(line.info);
    if (list) list.push(line);
    else byInfo.set(line.info, [line]);
  }
  const columns = [...byInfo];
  if (columns.length > 1) {
    const rows = Math.min(...columns.map(([, l]) => l.length));
    for (let k = 0; k < rows; k++) {
      const width = Math.max(...columns.map(([, l]) => l[k]!.entries.length));
      for (let i = -1; i < width; i++) {
        const slot: Slot = [];
        for (const [info, list] of columns) {
          const line = list[k]!;
          const raw = i < 0 ? line.lemma : line.entries[i];
          if (raw && !raw.startsWith("(")) {
            const word = cleanWord(raw);
            if (word) slot.push({ word, spellings: parseSpellings(info) });
          }
        }
        slots.push(slot);
      }
    }
  }
  // Alternatives written inline: "(A B= Z: learned | B Zv: learnt)".
  for (const line of lines) {
    for (const entry of line.entries) {
      if (!entry.startsWith("(")) continue;
      const slot: Slot = [];
      for (const option of entry.slice(1, -1).split(" | ")) {
        const at = option.indexOf(": ");
        if (at < 0) continue; // no spelling info: a different form, not a variant spelling
        const word = cleanWord(option.slice(at + 2));
        if (word) slot.push({ word, spellings: parseSpellings(option.slice(0, at)) });
      }
      slots.push(slot);
    }
  }
  return slots;
}

/** A word's pronunciations from the CMU dictionary, without stress marks. */
function sounds(word: string): Set<string> {
  const out = new Set<string>();
  const key = word.toLowerCase().replace(/’/g, "'");
  for (let n = 1; n <= 4; n++) {
    const entry = cmu[n === 1 ? key : `${key}(${n})`];
    if (entry) out.add(entry.replace(/\d/g, ""));
  }
  return out;
}

/**
 * Spelling differences between regions that are not heard: colour/color, realise/realize,
 * theatre/theater, travelled/traveled, anaemia/anemia, catalogue/catalog, defence/defense,
 * ageing/aging, programme/program, sulphur/sulfur, omelette/omelet. Used only for forms SCOWL already lists as variants of
 * each other, when the CMU dictionary lacks one of them. They can show that forms sound the
 * same, never that they differ.
 */
const SILENT: [RegExp, string][] = [
  [/our/g, "or"],
  [/is(?=e|ed|es|ing|er|ers|ation|ations|able|m|ms|t|ts)/g, "iz"],
  [/ys(?=e|ed|es|ing|er|ers)/g, "yz"],
  [/([^aeiou])re(?=s?$|d$)/g, "$1er"],
  [/ll/g, "l"],
  [/ae/g, "e"],
  [/oe/g, "e"],
  [/ogue(?=s?$)/g, "og"],
  [/ence(?=s?$)/g, "ense"],
  [/dgement/g, "dgment"],
  [/eing$/g, "ing"],
  [/mme(?=s?$)/g, "m"],
  [/ulph/g, "ulf"],
  [/ette(?=s?$)/g, "et"],
];
const silentKey = (word: string) =>
  SILENT.reduce((w, [pattern, to]) => w.replace(pattern, to), word.toLowerCase());

/** "same" or "different" when the CMU dictionary knows every form, else null. */
function speechOf(words: string[]): "same" | "different" | null {
  const all = words.map(sounds);
  if (all.some((s) => !s.size)) return null;
  const [first, ...others] = all;
  return others.every((s) => [...s].some((p) => first!.has(p))) ? "same" : "different";
}

const groups = new Map<string, { forms: string[]; speech: "same" | "different" }>();
const prefer: Record<"us" | "gb", Set<string>> = { us: new Set(), gb: new Set() };
let guessed = 0;

const text = await scowlText();
for (const block of text.split(/\n\s*\n/)) {
  const lines = block
    .split("\n")
    .filter((l) => l && !l.startsWith("#"))
    .map(parseLine)
    .filter((l): l is Line => l !== null);
  if (!lines.length) continue;
  const slots = slotsOf(lines)
    .map((slot) =>
      slot.filter((f) => levelOf.has(f.word) && f.spellings.some((s) => ACCEPTED.has(s.level))),
    )
    .filter((slot) => new Set(slot.map((f) => f.word)).size > 1);
  if (!slots.length) continue;
  // A slot the CMU dictionary cannot settle takes its group's answer: if "color" and
  // "colour" sound the same, so do "colorful" and "colourful".
  const known = slots.map((slot) => speechOf([...new Set(slot.map((f) => f.word))]));
  const fallback = known.includes("different")
    ? "different"
    : known.includes("same")
      ? "same"
      : null;
  slots.forEach((slot, i) => {
    const forms = [...new Set(slot.map((f) => f.word))];
    const silent = new Set(forms.map(silentKey)).size === 1 ? "same" : null;
    let speech = known[i] ?? silent ?? fallback;
    if (!speech) {
      speech = "different"; // unsure: keep them apart, which is the safe choice
      guessed++;
    }
    const key = [...forms].sort().join(" ");
    const old = groups.get(key);
    if (!old || (old.speech === "same" && speech === "different"))
      groups.set(key, { forms, speech });
    // The forms each standard prefers, when it prefers only some of the group.
    for (const [region, code] of [
      ["us", "A"],
      ["gb", "B"],
    ] as const) {
      const chosen = slot
        .filter((f) => f.spellings.some((s) => s.code === code && PREFERRED.has(s.level)))
        .map((f) => f.word);
      if (chosen.length && chosen.length < forms.length)
        for (const w of chosen) prefer[region].add(w);
    }
  });
}

const list = [...groups.values()];
const byClass = (speech: string) =>
  list.filter((g) => g.speech === speech).map((g) => g.forms.join(" "));
writeFileSync(
  join(dataDir, "variants.json"),
  JSON.stringify({
    about: `Groups of variant spellings from SCOWL (${SCOWL_RELEASE}), limited to the words in words.json. "same" groups sound the same and "different" groups do not, by the CMU Pronouncing Dictionary. Built by scripts/build-data.ts.`,
    same: byClass("same"),
    different: byClass("different"),
  }) + "\n",
);
writeFileSync(
  join(dataDir, "standards.json"),
  JSON.stringify({
    about: `The spellings American (us) and British (gb) English prefer, where a variant group has a choice. From SCOWL (${SCOWL_RELEASE}). Built by scripts/build-data.ts.`,
    us: [...prefer.us].sort(),
    gb: [...prefer.gb].sort(),
  }) + "\n",
);
console.log(
  `variants.json: ${list.length} groups (${byClass("same").length} sound the same, ${byClass("different").length} do not; ${guessed} unknown to the CMU dictionary, kept apart).`,
);
console.log(
  `standards.json: ${prefer.us.size} American and ${prefer.gb.size} British preferences.`,
);
