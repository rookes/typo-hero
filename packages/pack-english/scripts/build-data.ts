/**
 * Builds the English pack's data files. Run it with `npm run build:data -w @typo-hero/pack-english`.
 *
 * - data/words.json: the dictionary, from SCOWL. SCOWL sorts words into size levels: level
 *   10 holds the commonest words, and higher levels hold rarer ones. The pack uses the level
 *   as a rough measure of how common a word is. It takes every regional spelling and every
 *   kind of word: plain words with their possessives (dog's), words written with a capital
 *   (I, English, Monday), names, contractions (I'm) and abbreviations (TV). Levels above 60
 *   are left out (mostly rare and technical words).
 * - data/sounds.json: how each word sounds, from the CMU Pronouncing Dictionary. The
 *   language's sound measure (src/language/sound.ts) reads it.
 * - data/variants.json: groups of variant spellings, such as color and colour, from SCOWL's
 *   newer database. The sound measure says whether each group's forms sound the same
 *   ("same") or not ("different"). See DESIGN.md, Standards.
 * - data/standards.json: the forms American and British spelling prefer.
 *
 * Both SCOWL downloads come from fixed releases, are checked against known checksums, and
 * are kept in .cache/. Only their word lists are read; none of their code is run. The
 * newer database's own build needs Python and SQLite, so this script reads its main data
 * file (scowl-pre.txt) directly; the small adjustments the full build makes are skipped.
 */
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { classifySpeech, speechOf } from "@typo-hero/core";
import { dictionary as cmu } from "cmu-pronouncing-dictionary";
import { extract } from "tar";
import { createSoundMeasure, PHONEME_LETTERS, type SoundData } from "../src/language/sound";

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const dataDir = join(here, "../data");

const cacheDir = join(here, "../.cache");

/** A file from the web, downloaded once into .cache/ and checked against its checksum. */
async function download(url: string, name: string, sha256: string): Promise<string> {
  const file = join(cacheDir, name);
  if (!existsSync(file)) {
    console.log(`Downloading ${url}`);
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Download failed: ${response.status}`);
    mkdirSync(cacheDir, { recursive: true });
    writeFileSync(file, Buffer.from(await response.arrayBuffer()));
  }
  const sum = createHash("sha256").update(readFileSync(file)).digest("hex");
  if (sum !== sha256)
    throw new Error(`${file} has checksum ${sum}, expected ${sha256}. Delete it and retry.`);
  return file;
}

// SCOWL's word lists, with their size levels.
const SCOWL_LISTS_RELEASE = "2020.12.07";
const SCOWL_LISTS_URL = `https://downloads.sourceforge.net/project/wordlist/SCOWL/${SCOWL_LISTS_RELEASE}/scowl-${SCOWL_LISTS_RELEASE}.tar.gz`;
const SCOWL_LISTS_SHA256 = "5587667caa20c4891390c2d42dbb4d5c4c3f41bee77af1457ece3ba23fb859cc";

// SCOWL's newer database: groups of variant spellings.
const SCOWL_RELEASE = "rel-2026.02.25";
const SCOWL_URL = `https://raw.githubusercontent.com/en-wl/wordlist/${SCOWL_RELEASE}/data/scowl-pre.txt`;
const SCOWL_SHA256 = "c4f5cfaabce46bc6fe151c2aa29b121425aa045a14166ed6daaffe2cc872f0f3";

/** The word lists' folder, unpacked from SCOWL's release: only its lists and notices. */
async function scowlLists(): Promise<string> {
  const archive = await download(
    SCOWL_LISTS_URL,
    `scowl-${SCOWL_LISTS_RELEASE}.tar.gz`,
    SCOWL_LISTS_SHA256,
  );
  const root = join(cacheDir, `scowl-${SCOWL_LISTS_RELEASE}`);
  if (!existsSync(join(root, "Copyright")))
    await extract({
      file: archive,
      cwd: cacheDir,
      filter: (path) => /^scowl-[\d.]+\/(final\/[\w-]+\.\d+|Copyright)$/.test(path),
    });
  return root;
}

const scowl = readFileSync(
  await download(SCOWL_URL, `scowl-pre-${SCOWL_RELEASE}.txt`, SCOWL_SHA256),
  "utf8",
);
const lists = await scowlLists();

// ---- 1. The dictionary ----------------------------------------------------------------

const LEVELS = [10, 20, 35, 40, 50, 55, 60];
/** Every regional spelling, British with -ize (british_z) included. */
const REGIONS = ["english", "american", "british", "british_z", "canadian", "australian"];
/** Every kind of word SCOWL lists. */
const KINDS = ["words", "upper", "proper-names", "contractions", "abbreviations"];

/** Write a data file, and report its size as downloaded (raw and gzipped). */
function writeData(name: string, data: unknown) {
  const text = JSON.stringify(data) + "\n";
  writeFileSync(join(dataDir, name), text);
  const kb = (n: number) => `${Math.round(n / 1024)} KB`;
  console.log(`${name}: ${kb(text.length)}, ${kb(gzipSync(text).length)} gzipped.`);
}

const levelOf = new Map<string, number>();
for (const level of LEVELS)
  for (const kind of KINDS)
    for (const region of REGIONS) {
      const file = join(lists, "final", `${region}-${kind}.${level}`);
      if (!existsSync(file)) continue;
      // The lists are written in ISO-8859-1 (Latin-1).
      for (const word of readFileSync(file, "latin1").split(/\s+/))
        if (word && !levelOf.has(word)) levelOf.set(word, level);
    }
copyFileSync(join(lists, "Copyright"), join(dataDir, "SCOWL-LICENSE.txt"));

const levels: Record<string, string> = {};
for (const level of LEVELS)
  levels[level] = [...levelOf]
    .filter(([, l]) => l === level)
    .map(([w]) => w)
    .join(" ");

writeData("words.json", {
  about: `English words from SCOWL ${SCOWL_LISTS_RELEASE}, levels ${LEVELS.join(", ")}: every regional spelling, and every kind of word (${KINDS.join(", ")}). See SCOWL-LICENSE.txt. Built by scripts/build-data.ts.`,
  levels,
});
const capitals = [...levelOf.keys()].filter((w) => w !== w.toLowerCase()).length;
const apostrophes = [...levelOf.keys()].filter((w) => w.includes("'")).length;
console.log(
  `words.json: ${levelOf.size} words, ${capitals} with capitals and ${apostrophes} with apostrophes.`,
);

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
