/**
 * Builds the Bulgarian pack's data files. Run it with
 * `npm run build:data -w @typo-hero/pack-bulgarian`.
 *
 * - data/words.json: the dictionary, from the Hunspell dictionary by the bgOffice project. A
 *   Hunspell dictionary lists stems, each with the groups of endings it takes, so the script
 *   writes out every form. The same groups say which forms are articles, so "учителя" is
 *   known to be the short form of "учителят", and "правят" is known to be a verb.
 * - data/counts.json: how often each word is used, from FrequencyWords' count of the
 *   OpenSubtitles subtitles, and the misspellings people really made in them.
 * - data/wiktionary.json: where each word's stress falls, and words that Hunspell lacks (ѝ,
 *   мамо, г-н), from Wiktionary as read by kaikki.org.
 * - data/glossary.json: what words mean, from Wiktionary too. It only loads when a player
 *   looks a word up.
 *
 * Each file holds one source's data, since their licenses differ: see data/NOTICE.md. Lists
 * in different files share the order of words.json. Downloads are checked against known
 * checksums and kept in .cache/. Wiktionary's changes every week, so it may need a new
 * checksum; everything else comes from a fixed commit.
 */
import { createHash } from "node:crypto";
import {
  createReadStream,
  createWriteStream,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { createSoundMeasure } from "../src/language/sound";
import { VOWELS } from "../src/language/letters";
import { FULL, SHORT, WE } from "../src/language/tags";

const here = dirname(fileURLToPath(import.meta.url));
const dataDir = join(here, "../data");
const cacheDir = join(here, "../.cache");

/** A file from the web, downloaded once into .cache/ and checked against its checksum. */
async function download(url: string, name: string, sha256: string): Promise<string> {
  const file = join(cacheDir, name);
  if (!existsSync(file)) {
    console.log(`Downloading ${url}`);
    const response = await fetch(url);
    if (!response.ok || !response.body) throw new Error(`Download failed: ${response.status}`);
    mkdirSync(cacheDir, { recursive: true });
    await pipeline(Readable.fromWeb(response.body), createWriteStream(`${file}.part`));
    renameSync(`${file}.part`, file);
  }
  const hash = createHash("sha256");
  await pipeline(createReadStream(file), hash);
  const sum = hash.digest("hex");
  if (sum !== sha256)
    throw new Error(`${file} has checksum ${sum}, expected ${sha256}. Delete it and retry.`);
  return file;
}

const HUNSPELL =
  "https://raw.githubusercontent.com/wooorm/dictionaries/836d7c2032167880e639a1fe522748733e528c2d/dictionaries/bg";
const affFile = await download(
  `${HUNSPELL}/index.aff`,
  "bg.aff",
  "cb6bfc56d6b1e70c812061086d7ec5ad6aaf6d35acd927a035f1cee0188ea477",
);
const dicFile = await download(
  `${HUNSPELL}/index.dic`,
  "bg.dic",
  "44408b1ee50301e8f9a133b0ec92565bb8be49818c444d91821876d447f58906",
);
const countsFile = await download(
  "https://raw.githubusercontent.com/hermitdave/FrequencyWords/cdd980291e6cd9ab0e5b3b78b0fe1d1f64385c23/content/2018/bg/bg_full.txt",
  "bg_full.txt",
  "8c3925e4d4ea9fdef59b7024d42353784a2e381f5ce645b965c6fdb513cac07a",
);
const kaikkiFile = await download(
  "https://kaikki.org/dictionary/Bulgarian/kaikki.org-dictionary-Bulgarian.jsonl",
  "bg-kaikki.jsonl",
  "eff1e84e80fb566ac1a350915ed24b0473b7cf39914efe50ecc3f13eac99cb5b",
);

/** Write a data file, and report its size as downloaded (raw and gzipped). */
function writeData(name: string, data: unknown) {
  const text = JSON.stringify(data) + "\n";
  writeFileSync(join(dataDir, name), text);
  const kb = (n: number) => `${Math.round(n / 1024)} KB`;
  console.log(`${name}: ${kb(Buffer.byteLength(text))}, ${kb(gzipSync(text).length)} gzipped.`);
}

/** Words written only in Bulgarian letters, with any hyphens inside. */
const BULGARIAN = /^[а-яѝ]+(-[а-яѝ]+)*$/i;
const isName = (word: string) => word !== word.toLowerCase();

// ---- 1. How often words are used ----------------------------------------------------------

/** The least a form must be seen to be kept: rarer ones are mostly slips. */
const FEWEST = 5;

const seen = new Map<string, number>();
for (const line of readFileSync(countsFile, "utf8").split("\n")) {
  const space = line.lastIndexOf(" ");
  const word = line.slice(0, space);
  if (space > 0 && BULGARIAN.test(word)) seen.set(word, Number(line.slice(space + 1)));
}
/** A count to two digits, which is as precise as it needs to be. */
const rounded = (n: number) => Number(n.toPrecision(2));

// ---- 2. The dictionary, with every form --------------------------------------------------

/** The groups of endings that nouns and adjectives take; the others are for verbs. */
const NOMINAL = "ACDEFGHIKLMNO";

/** Each group's endings: what to take off a stem, and what to put on. */
const endings = new Map<string, [off: string, on: string][]>();
for (const line of readFileSync(affFile, "utf8").split("\n")) {
  const [kind, flag, off, on, condition] = line.trim().split(/\s+/);
  if (kind !== "SFX" || !condition) continue;
  const list = endings.get(flag!) ?? [];
  list.push([off === "0" ? "" : off!, on === "0" ? "" : on!]);
  endings.set(flag!, list);
}

const hunspell = new Set<string>();
/** Stems with no groups of endings: the irregular words are listed one form at a time. */
const plain = new Set<string>();
/** Each full article with its short form. */
const articles = new Map<string, string>();
/**
 * Forms that are also something else, such as "кола": the short form of "кол", and a car. Each
 * has the forms of every other word it belongs to.
 */
const otherUses = new Map<string, ReadonlySet<string>[]>();
const addOtherUses = (forms: Iterable<string>, word: ReadonlySet<string>) => {
  for (const form of forms) otherUses.set(form, [...(otherUses.get(form) ?? []), word]);
};
/** The forms that share a stem with each full article. */
const family = new Map<string, ReadonlySet<string>>();
/** Forms in "-им" and "-ем" that mean "we", which people lengthen to "-име" and "-еме". */
const weForms = new Set<string>();

for (const entry of readFileSync(dicFile, "utf8").split("\n").slice(1)) {
  const [stem, flags = ""] = entry.trim().split("/");
  if (!stem) continue;
  hunspell.add(stem);
  if (!flags) plain.add(stem);
  const paradigm = new Set([stem]);
  const others = new Set(flags ? [stem] : []);
  for (const flag of flags) {
    const forms = new Set<string>();
    for (const [off, on] of endings.get(flag) ?? [])
      if (stem.endsWith(off)) forms.add(stem.slice(0, stem.length - off.length) + on);
    for (const form of forms) {
      hunspell.add(form);
      paradigm.add(form);
    }
    if (isName(stem)) continue;
    const nominal = NOMINAL.includes(flag);
    const pairs = new Set<string>();
    for (const form of forms) {
      const short = form.slice(0, -1).replace(/ъ$/, "а");
      // A verb's participles have articles too (търсеният, търсения), but "пият" is no
      // article of the verb "пия".
      const paired = forms.has(short) && short !== stem;
      if (/[ъя]т$/.test(form) && paired && (nominal || form.endsWith("ият"))) {
        articles.set(form, short);
        family.set(form, paradigm);
        pairs.add(form).add(short);
      }
      if (!nominal && /[ие]м$/.test(form) && forms.has(form.slice(0, -1) + "ш")) weForms.add(form);
    }
    for (const form of forms) if (!pairs.has(form)) others.add(form);
  }
  addOtherUses(others, paradigm);
}
// ---- 3. Wiktionary: stress, more words and meanings ---------------------------------------

interface WiktionaryEntry {
  word: string;
  pos: string;
  forms?: { form: string; tags?: string[] }[];
  senses?: { glosses?: string[]; tags?: string[]; form_of?: unknown; alt_of?: unknown }[];
}
const STRESS = "́";
/** Kinds of form that are not the word as it is written today. */
const NOT_TODAY = [
  "romanization",
  "table-tags",
  "inflection-template",
  "dialectal",
  "obsolete",
  "archaic",
  "nonstandard",
  "misspelling",
  "proscribed",
  "vulgar",
];
/** The kinds of word the glossary covers, as it marks them. */
const KINDS: Record<string, string> = {
  verb: "v.",
  noun: "n.",
  adj: "adj.",
  adv: "adv.",
  pron: "pron.",
  det: "det.",
  intj: "interj.",
  num: "num.",
  prep: "prep.",
  conj: "conj.",
  particle: "part.",
  phrase: "phr.",
};
/** What an entry for an article says: "definite object singular of град". */
const ARTICLE_ENTRY = /^(?=.*\bof\b).*\b(definite|count form)\b/;
const today = (tags: readonly string[] = []) => !tags.some((t) => NOT_TODAY.includes(t));

/** A marked form's plain spelling and where its stress falls, or null when it is not a word. */
function readStress(marked: string): { word: string; stress: number | null } | null {
  const letters = [...marked.normalize("NFD")];
  let word = "";
  let vowels = 0;
  let stress: number | null = null;
  for (const [i, ch] of letters.entries()) {
    if (ch === STRESS) stress = vowels - 1;
    else word += ch;
    if (VOWELS.includes(ch.toLowerCase()) && !(ch === "и" && letters[i + 1] === "̆")) vowels++;
  }
  word = word.normalize("NFC");
  return BULGARIAN.test(word) ? { word, stress } : null;
}

/** The stresses seen for each word: two mean that it is two words, or can be said both ways. */
const stresses = new Map<string, Set<number>>();
const wiktionary = new Set<string>();
const names = new Set<string>();
/** Verb forms that can stand after "не", so not participles, which join it: неработещ. */
const finite = new Set<string>();
interface Lemma {
  word: string;
  marked: string;
  kind: string;
  senses: string[];
  forms: Set<string>;
}
const lemmas: Lemma[] = [];

for await (const line of createInterface({ input: createReadStream(kaikkiFile) })) {
  const entry = JSON.parse(line) as WiktionaryEntry;
  if (entry.pos === "name") names.add(entry.word.toLowerCase());
  if (["name", "suffix", "prefix", "interfix", "character"].includes(entry.pos)) continue;
  if (!BULGARIAN.test(entry.word) || isName(entry.word)) continue;
  const senses = (entry.senses ?? []).filter((s) => today(s.tags) && s.glosses?.length);
  if (!senses.length) continue;
  wiktionary.add(entry.word);
  // Some articles have an entry of their own, which says nothing but what they are.
  const article = senses.every(({ glosses }) => ARTICLE_ENTRY.test(glosses!.join(" ")));
  const forms = new Set([entry.word]);
  const others = new Set<string>();
  let marked = entry.word;
  for (const { form, tags } of entry.forms ?? []) {
    if (!today(tags)) continue;
    const read = readStress(form);
    if (!read) continue;
    // An alternative form belongs to this entry, but it is not always a word to use.
    if (tags?.includes("alternative")) continue;
    if (tags?.includes("canonical")) {
      // Where a headword is given two stresses, the first is the usual one: вода́, not во́да.
      if (read.word !== entry.word || marked !== entry.word) continue;
      marked = form;
    }
    forms.add(read.word);
    if (entry.pos === "verb" && !tags?.some((t) => /participle|noun|canonical/.test(t)))
      finite.add(read.word);
    // A noun's short article looks like its form after a number: два стола.
    const articleLike = ["objective", "count-form", "subjective"].some((t) => tags?.includes(t));
    if (!article && !articleLike) others.add(read.word);
    if (read.stress !== null) {
      const list = stresses.get(read.word) ?? new Set();
      stresses.set(read.word, list.add(read.stress));
    }
  }
  addOtherUses(others, forms);
  const kind = KINDS[entry.pos];
  const own = senses.filter((s) => !s.form_of && !s.tags?.includes("form-of"));
  if (kind && own.length)
    lemmas.push({
      word: entry.word,
      marked,
      kind,
      senses: [...new Set(own.map((s) => s.glosses!.at(-1)!))],
      forms,
    });
}

// Irregular nouns, such as кон, коня, конят, are listed one form at a time. So are irregular
// verbs, whose "they" form may end in "-ят" too: познаят, beside познаеш.
const isVerb = (form: string) =>
  form.endsWith("ят") && ["еш", "иш"].some((you) => hunspell.has(form.slice(0, -2) + you));
// A word of its own is no article: лакът, an elbow, is not "лак" with one.
const ownWords = new Set(lemmas.map(({ word }) => word));
for (const form of plain) {
  if (isName(form) || !/[ъя]т$/.test(form) || ownWords.has(form)) continue;
  const short = form.slice(0, -1).replace(/ъ$/, "а");
  if (hunspell.has(short) && !isVerb(form)) articles.set(form, short);
}
// A form that is also something else tells a rule too little: "стоят" may be a verb.
for (const full of articles.keys())
  if (otherUses.has(full) || finite.has(full)) articles.delete(full);

// ---- 4. words.json and counts.json ---------------------------------------------------------

for (const word of hunspell) if (isName(word)) names.add(word.toLowerCase());
/** How often another word is seen, by its commonest form that is not one of the noun's own. */
function usedElsewhere(short: string, full: string, word: ReadonlySet<string>): number {
  if (word.has(full)) return Infinity;
  if (word.size === 1) return seen.get(short) ?? 0;
  const own = family.get(full);
  return Math.max(
    0,
    ...[...word].filter((w) => w !== short && !own?.has(w)).map((w) => seen.get(w) ?? 0),
  );
}
/** Another word this many times rarer than the article is not worth minding: влака, "kin". */
const RARE_TWIN = 10;
const shortForms = new Set(
  [...articles]
    .filter(([full, short]) => {
      const most = (seen.get(full) ?? 0) / RARE_TWIN;
      return (otherUses.get(short) ?? []).every((word) => usedElsewhere(short, full, word) < most);
    })
    .map(([, short]) => short),
);
/**
 * True for a word written without a capital, which Wiktionary may have where Hunspell does not.
 * A name beats a word that is only an article: "Германия" is the country, not germanium.
 */
const isPlainWord = (word: string) =>
  (hunspell.has(word) && !(names.has(word) && shortForms.has(word))) ||
  (wiktionary.has(word) && (!names.has(word) || word === "интернет"));
/** A name's count goes to the ordinary word written the same, when there is one. */
const countOf = (word: string) =>
  isName(word) && isPlainWord(word.toLowerCase()) ? 0 : (seen.get(word.toLowerCase()) ?? 0);
const words = [...hunspell]
  .filter((w) => BULGARIAN.test(w) && (isName(w) || isPlainWord(w)) && countOf(w) >= FEWEST)
  .sort();
/** Common words that only Wiktionary has. */
const FEWEST_EXTRA = 50;
const extra = [...wiktionary]
  .filter((w) => !hunspell.has(w) && isPlainWord(w) && countOf(w) >= FEWEST_EXTRA)
  .sort();
const known = new Set([...words, ...extra]);

const tagsOf = (word: string) =>
  (articles.has(word) ? FULL : 0) |
  (shortForms.has(word) ? SHORT : 0) |
  (weForms.has(word) ? WE : 0);

writeData("words.json", {
  about:
    "Bulgarian words from the Hunspell dictionary by the bgOffice project (MPL 1.1), and what kind of form each is: one digit a word, adding up the numbers in src/language/tags.ts. See NOTICE.md. Built by scripts/build-data.ts.",
  words: words.join(" "),
  tags: words.map((w) => tagsOf(w).toString(16)).join(""),
});
console.log(
  `words.json: ${words.length} words, ${articles.size} pairs of articles, ${words.filter((w) => tagsOf(w) & WE).length} forms for "we".`,
);

// ---- 5. Where the stress falls ---------------------------------------------------------------

const vowelsIn = (word: string) => [...word.toLowerCase()].filter((c) => VOWELS.includes(c)).length;
const stressOf = (word: string): number | null => {
  const list = stresses.get(word);
  return list?.size === 1 ? [...list][0]! : null;
};
/** One character a word: the number of its stressed vowel, or "-" when it is not known. */
const stressMark = (word: string) =>
  vowelsIn(word) < 2 ? "-" : (stressOf(word)?.toString(36) ?? "-");
writeData("wiktionary.json", {
  about:
    "From Wiktionary (CC BY-SA), read by kaikki.org: words the Hunspell dictionary lacks, and the number of each word's stressed vowel, from 0, or - when unknown, for the words of words.json and then these. See NOTICE.md. Built by scripts/build-data.ts.",
  words: extra.join(" "),
  stress: [...words, ...extra].map(stressMark).join(""),
});
const long = [...words, ...extra].filter((w) => vowelsIn(w) > 1);
console.log(
  `wiktionary.json: ${extra.length} more words; stress for ${long.filter((w) => stressOf(w) !== null).length} of ${long.length} words with two vowels or more.`,
);

// ---- 6. Misspellings -----------------------------------------------------------------------

/** The fewest times a misspelling is seen: fewer are mostly slips of the finger. */
const SLIP_AT_LEAST = 10;
/** The right word must be at least this common, and this many times commoner than the slip. */
const RIGHT_AT_LEAST = 200;
const RIGHT_TIMES = 20;
/** Short words look like too many names, so the right one must be an everyday word. */
const SHORT_WORD = 4;
const EVERYDAY = 20000;
/** The furthest a misspelling may sound from the right word, on the sound measure. */
const SOUNDS_LIKE = 0.08;
/** Letters that people double or leave single; any other doubled letter is a foreign name. */
const DOUBLED = /([^нтд])\1/;
/** Names and foreign words that only look like misspellings, found by reading the list. */
const NOT_SLIPS = new Set(readFileSync(join(here, "not-misspellings.txt"), "utf8").split(/\s+/));

const sound = createSoundMeasure({
  stressOf,
  words: () => [...known].filter((w) => !isName(w) && countOf(w) >= RIGHT_AT_LEAST),
});
const everyWord = new Set([...hunspell, ...wiktionary, ...names]);
const slips: [right: string, wrong: string, count: number][] = [];
for (const [wrong, count] of seen) {
  if (count < SLIP_AT_LEAST || everyWord.has(wrong) || NOT_SLIPS.has(wrong)) continue;
  if (wrong.length < SHORT_WORD || wrong.includes("-") || DOUBLED.test(wrong)) continue;
  // "не" is written apart from its verb: незнам for не знам.
  const verb = wrong.startsWith("не") ? wrong.slice(2) : "";
  if (verb.length > 1 && finite.has(verb) && countOf(verb) >= RIGHT_AT_LEAST) {
    slips.push([`не ${verb}`, wrong, count]);
    continue;
  }
  const form = sound.encode(wrong)!;
  const best = [...sound.near!(form, SOUNDS_LIKE)]
    .map((right) => ({ right, far: sound.compare(sound.encode(right)!, form) }))
    .filter(({ right, far }) => far <= SOUNDS_LIKE && countOf(right) >= RIGHT_TIMES * count)
    .filter(({ right }) => right.length > SHORT_WORD || countOf(right) >= EVERYDAY)
    .sort((a, b) => a.far - b.far || countOf(b.right) - countOf(a.right))[0];
  if (best && !best.right.includes("-")) slips.push([best.right, wrong, count]);
}
slips.sort((a, b) => b[2] - a[2]);
writeData("counts.json", {
  about:
    "How often each word appears in OpenSubtitles, from FrequencyWords (CC BY-SA 4.0), rounded to two digits: for the words of words.json, then those of wiktionary.json. misspellings has the wrong spellings found there, as right=wrong=count. See NOTICE.md. Built by scripts/build-data.ts.",
  counts: [...words, ...extra].map((w) => rounded(countOf(w))).join(" "),
  misspellings: slips.map(([right, wrong, n]) => `${right}=${wrong}=${rounded(n)}`),
});
console.log(`counts.json: ${slips.length} misspellings.`);

// ---- 7. The glossary ---------------------------------------------------------------------------

const lines: string[] = [];
for (const lemma of lemmas) {
  const forms = [...lemma.forms].filter((f) => known.has(f));
  if (!forms.length) continue;
  const others = forms.filter((f) => f !== lemma.word);
  const senses = lemma.senses.slice(0, 5).map((s) => s.replace(/\s+/g, " ").slice(0, 160));
  lines.push([lemma.marked, others.join(","), lemma.kind, ...senses].join("\t"));
}
writeData("glossary.json", {
  about:
    "What Bulgarian words mean, from Wiktionary (CC BY-SA), read by kaikki.org. See NOTICE.md. Built by scripts/build-data.ts.",
  source: "Wiktionary",
  words: lines.join("\n"),
});
console.log(`glossary.json: ${lines.length} entries.`);
