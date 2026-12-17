/**
 * Builds the English pack's data files. Run it with `npm run build:data -w @typo-hero/pack-english`.
 *
 * - data/words.json: the dictionary, from SCOWL (the wordlist-english package). SCOWL sorts
 *   words into size levels: level 10 holds the commonest words, and higher levels hold rarer
 *   ones. The pack uses the level as a rough measure of how common a word is. Every regional
 *   spelling is included; levels above 60 are left out (mostly rare and technical words).
 *   Words with an apostrophe (I'm, don't, dog's) come from the CMU Pronouncing Dictionary.
 * - data/sounds.json: how each word sounds, from the CMU dictionary. The language's sound
 *   measure (src/language/sound.ts) reads it.
 * - data/variants.json: groups of variant spellings, such as color and colour, from SCOWL's
 *   newer database. The sound measure says whether each group's forms sound the same
 *   ("same") or not ("different"). See DESIGN.md, Standards.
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
import { gzipSync } from "node:zlib";
import { classifySpeech, speechOf } from "@typo-hero/core";
import { dictionary as cmu } from "cmu-pronouncing-dictionary";
import { createSoundMeasure, PHONEME_LETTERS, type SoundData } from "../src/language/sound";

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const dataDir = join(here, "../data");

// SCOWL's newer data: variant spellings, and how words are written (I'm, with a capital).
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

const scowl = await scowlText();

// ---- 1. The dictionary ----------------------------------------------------------------

const LEVELS = [10, 20, 35, 40, 50, 55, 60];
const REGIONS = ["english", "american", "british", "canadian", "australian"];

/** Write a data file, and report its size as downloaded (raw and gzipped). */
function writeData(name: string, data: unknown) {
  const text = JSON.stringify(data) + "\n";
  writeFileSync(join(dataDir, name), text);
  const kb = (n: number) => `${Math.round(n / 1024)} KB`;
  console.log(`${name}: ${kb(text.length)}, ${kb(gzipSync(text).length)} gzipped.`);
}

const levelOf = new Map<string, number>();
for (const level of LEVELS) {
  for (const region of REGIONS) {
    const words: string[] = require(`wordlist-english/${region}-words-${level}.json`);
    for (const word of words) if (!levelOf.has(word)) levelOf.set(word, level);
  }
}
// Words with an apostrophe (I'm, don't, dog's) are missing from this list, but subtitles are
// full of them. The CMU dictionary has them. Each joins at the level of the word it is built
// on ("do" for don't, "can" for can't, "dog" for dog's) or its own size in SCOWL's newer
// data (ain't), which uses the same scale, whichever is commoner. It is written as the newer data
// writes it, where that differs only in capitals (I'm).
const writtenAs = new Map<string, { forms: Set<string>; size: number }>();
for (const [, size, form] of scowl.matchAll(/^(\d+)[^:\n]*: (\p{L}+'\p{L}+) </gmu)) {
  const key = form!.toLowerCase();
  const found = writtenAs.get(key) ?? { forms: new Set<string>(), size: Infinity };
  found.forms.add(form!);
  found.size = Math.min(found.size, Number(size));
  writtenAs.set(key, found);
}
let withApostrophes = 0;
for (const key of Object.keys(cmu)) {
  // An apostrophe at either end cannot be told from a quote mark ('bout, dogs').
  if (!key.includes("'") || key.includes("(") || /^'|'$/.test(key)) continue;
  const scowlForm = writtenAs.get(key);
  const stems = [key.replace(/n't$/, ""), key.slice(0, key.indexOf("'"))];
  const fromStem = stems.map((stem) => levelOf.get(stem)).find((l) => l !== undefined);
  const fromScowl = scowlForm && LEVELS.find((l) => l >= scowlForm.size);
  const level = Math.min(fromStem ?? Infinity, fromScowl ?? Infinity);
  if (level === Infinity) continue;
  const forms = scowlForm?.forms;
  const word = !forms || forms.has(key) || forms.size > 1 ? key : [...forms][0]!;
  if (!levelOf.has(word)) {
    levelOf.set(word, level);
    withApostrophes++;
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
writeData("words.json", {
  about: `English words from SCOWL (wordlist-english ${wordlistVersion}), levels ${LEVELS.join(", ")}, every regional spelling, with words that have an apostrophe from the CMU Pronouncing Dictionary. See SCOWL-LICENSE.txt and CMUDICT-LICENSE.txt. Built by scripts/build-data.ts.`,
  levels,
});
console.log(`words.json: ${levelOf.size} words, ${withApostrophes} of them with apostrophes.`);

// ---- 2. How the words sound --------------------------------------------------------------

/** A CMU entry's phonemes, without stress marks or the notes some entries end with. */
const phonemesOf = (entry: string) =>
  entry
    .replace(/\s*#.*$/, "")
    .replace(/\d/g, "")
    .split(" ");

/**
 * A word's pronunciations from the CMU dictionary. Weak forms, with no stressed vowel (the
 * as "thee", for as "fur"), are left out: they are how a word sounds inside a phrase, not
 * the word itself.
 */
function pronunciations(word: string): string[][] {
  const key = word.toLowerCase();
  const entries: string[] = [];
  for (let n = 1; cmu[n === 1 ? key : `${key}(${n})`]; n++)
    entries.push(cmu[n === 1 ? key : `${key}(${n})`]!);
  const stressed = entries.filter((e) => /[12]/.test(e));
  return (stressed.length ? stressed : entries).map(phonemesOf);
}

const phonemes = [...new Set(Object.values(cmu).flatMap(phonemesOf))].sort();
if (phonemes.length > PHONEME_LETTERS.length) throw new Error("Too many phonemes.");
const letterOf = new Map(phonemes.map((p, i) => [p, PHONEME_LETTERS[i]!]));
const soundGroups = new Map<string, string[]>();
for (const word of levelOf.keys())
  for (const code of new Set(
    pronunciations(word).map((p) => p.map((x) => letterOf.get(x)).join("")),
  )) {
    const list = soundGroups.get(code);
    if (list) list.push(word);
    else soundGroups.set(code, [word]);
  }
const soundData: SoundData = {
  phonemes,
  sounds: Object.fromEntries([...soundGroups].map(([code, words]) => [code, words.join(" ")])),
};
const cmuVersion = JSON.parse(
  readFileSync(require.resolve("cmu-pronouncing-dictionary/package.json"), "utf8"),
).version;
writeData("sounds.json", {
  about: `How the words in words.json sound: each pronunciation, one letter per phoneme (see phonemes), with the words that have it. From the CMU Pronouncing Dictionary (cmu-pronouncing-dictionary ${cmuVersion}); see CMUDICT-LICENSE.txt. Built by scripts/build-data.ts.`,
  ...soundData,
});
const sound = createSoundMeasure(soundData, (t) => t.replace(/’/g, "'"));
const heard = [...levelOf.keys()].filter((w) => sound.encode(w)).length;
console.log(`sounds.json: ${soundGroups.size} pronunciations, for ${heard} of the words.`);

// ---- 3. Variant groups from SCOWL's newer database ---------------------------------------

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

/** One slot of variant spellings, with the SCOWL group (block) it came from. */
const found: { block: number; slot: Slot }[] = [];

scowl.split(/\n\s*\n/).forEach((block, b) => {
  const lines = block
    .split("\n")
    .filter((l) => l && !l.startsWith("#"))
    .map(parseLine)
    .filter((l): l is Line => l !== null);
  for (const slot of slotsOf(lines)) {
    const kept = slot.filter(
      (f) => levelOf.has(f.word) && f.spellings.some((s) => ACCEPTED.has(s.level)),
    );
    if (new Set(kept.map((f) => f.word)).size > 1) found.push({ block: b, slot: kept });
  }
});

// Whether each slot's forms sound the same, by the sound measure. Where it cannot tell, the
// core learns from the slots it can (colour and color sound the same, so the "u" is silent).
const formsOf = (slot: Slot) => [...new Set(slot.map((f) => f.word))];
const speech = classifySpeech(
  found.map(({ slot }) => formsOf(slot)),
  sound,
);
// Still unknown: take the answer of the slot's SCOWL group (colorful follows color), and
// failing that keep the forms apart, which is the safe choice.
const byBlock = new Map<number, ("same" | "different" | null)[]>();
found.forEach(({ block }, i) => byBlock.set(block, [...(byBlock.get(block) ?? []), speech[i]!]));
const groupAnswer = (block: number) => {
  const known = byBlock.get(block)!;
  return known.includes("different") ? "different" : known.includes("same") ? "same" : null;
};

const groups = new Map<string, { forms: string[]; speech: "same" | "different" }>();
const prefer: Record<"us" | "gb", Set<string>> = { us: new Set(), gb: new Set() };
const how = { measured: 0, learned: 0, group: 0, apart: 0 };
const measuredSpeech = found.map(({ slot }) => speechOf(formsOf(slot), sound));
found.forEach(({ block, slot }, i) => {
  const forms = formsOf(slot);
  let answer = speech[i] ?? groupAnswer(block);
  if (measuredSpeech[i]) how.measured++;
  else if (speech[i]) how.learned++;
  else if (answer) how.group++;
  else how.apart++;
  answer ??= "different";
  const key = [...forms].sort().join(" ");
  const old = groups.get(key);
  if (!old || (old.speech === "same" && answer === "different"))
    groups.set(key, { forms, speech: answer });
  // The forms each standard prefers, when it prefers only some of the slot.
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

const list = [...groups.values()];
const byClass = (speech: string) =>
  list.filter((g) => g.speech === speech).map((g) => g.forms.join(" "));
writeData("variants.json", {
  about: `Groups of variant spellings from SCOWL (${SCOWL_RELEASE}), limited to the words in words.json. "same" groups sound the same and "different" groups do not, by the sound measure (sounds.json) and what the core learns from it. Built by scripts/build-data.ts.`,
  same: byClass("same"),
  different: byClass("different"),
});
writeData("standards.json", {
  about: `The spellings American (us) and British (gb) English prefer, where a variant group has a choice. From SCOWL (${SCOWL_RELEASE}). Built by scripts/build-data.ts.`,
  us: [...prefer.us].sort(),
  gb: [...prefer.gb].sort(),
});
console.log(
  `variants.json: ${list.length} groups (${byClass("same").length} sound the same, ${byClass("different").length} do not). By slot: ${how.measured} measured, ${how.learned} learned from other groups, ${how.group} from their SCOWL group, ${how.apart} unknown and kept apart.`,
);
console.log(
  `standards.json: ${prefer.us.size} American and ${prefer.gb.size} British preferences.`,
);
