/**
 * Builds the Cantonese pack's data files. Run it with
 * `npm run build:data -w @typo-hero/pack-cantonese`.
 *
 * - data/lexicon.json: the dictionary. Words and readings come from words.hk, the authority
 *   for Cantonese, and from rime-cantonese, which adds the words of standard written
 *   Chinese. Unihan gives readings for characters neither has. How common each word is
 *   comes from counting the best of the human-made CantoCaptions subtitles: the episodes that
 *   cantocaptions-dataset grades "strict" (see countCorpus). It also holds parts of speech, variant
 *   forms and the groups of characters that are only different ways to write the same thing, all
 *   from words.hk. --only-variants finds the forms again and leaves the rest as it is.
 * - data/scripts.json: the characters that tell Simplified from Traditional writing, from
 *   Unihan.
 * - data/sight.json: each character's lookalikes: characters that share a large part, from
 *   cjk-decomp's table of how characters are built, and close pairs with no part in common
 *   or with the same shape at a glance, found by drawing every character in the Chiron Hei HK
 *   font and comparing the ink. What people have judged (see scripts/judged.ts) comes first. Made
 *   with the dictionary; --only-sight writes just this.
 * - data/standards.json: the CantoCaptions standard, read from the project's conventions
 *   (see scripts/conventions.ts). Its grid of sentence-final particles also joins the
 *   dictionary: particles that differ only in tone, such as 啦 and 喇, count as one
 *   character unless a standard tells them apart.
 * - data/particles.json: that grid with its readings, the compounds made of it, and how
 *   common each ending is in the subtitles, for the standard's particle chart.
 *   --only-particles writes just this file.
 *
 * - data/forms.json: the Simplified form of each everyday character that has one, with how
 *   unlike the two look: both are drawn, blurred and compared. --only-forms writes just this.
 * - data/collocations.json: the pairs of words that often stand side by side in the
 *   subtitles, and how strongly. --only-collocations writes just this. Both are made with the
 *   dictionary, from data/lexicon.json.
 * - data/glossary.json: what each word means in English, from words.hk, for players to look up.
 *   --only-glossary writes just this.
 *
 * The downloads come from fixed releases, are checked against known checksums, and are
 * kept in .cache/. words.hk and the CantoCaptions subtitles are read from local copies,
 * given with --wordshk, --subtitles, --manifest, --grades, --readme and --rules (defaults: the
 * sibling folders cantocaptions-proofread, CantoCaptions and cantocaptions-dataset next to this
 * repo). `cantocaptions-dataset stdcheck` writes the grades.
 * --skip-sight keeps data/sight.json, which takes a few minutes to build.
 * See data/NOTICE.md for each source's terms.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { gzipSync } from "node:zlib";
import { createCanvas, GlobalFonts } from "@napi-rs/canvas";
import {
  chars,
  createLexicon,
  findEndings,
  isHan,
  isLetter,
  longestMatch,
  parseSubtitles,
  respellLine,
  type ParticleChart,
} from "@typo-hero/core";
import { parse as parseCsv } from "csv-parse/sync";
import { unzipSync } from "fflate";
import { type Conventions, readConventions } from "./conventions";
import { JUDGED } from "./judged";
import { BORROWED, MIXUPS } from "../src/game/data";
import { WRITTEN } from "../src/game/written";
import { cantoneseLanguage } from "../src/language/index";
import { splitSyllable } from "../src/language/jyutping";
import { createCantoneseLexicon, type LexiconData, LONGEST_WORD } from "../src/language/lexicon";
import { fetchOpenCC, type FormData, readForms } from "../src/language/scripts";
import { SIGHT } from "../src/language/sight";

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, "../../..");
const dataDir = join(here, "../data");
const cacheDir = join(here, "../.cache");

const { values: args } = parseArgs({
  options: {
    wordshk: {
      type: "string",
      default: join(repo, "../cantocaptions-proofread/dictionaries/words.hk-ordered.csv"),
    },
    subtitles: { type: "string", default: join(repo, "../CantoCaptions/Subtitles") },
    manifest: {
      type: "string",
      default: join(repo, "../cantocaptions-dataset/data/manifest.json"),
    },
    grades: {
      type: "string",
      default: join(repo, "../cantocaptions-dataset/data/std/episodes.json"),
    },
    readme: { type: "string", default: join(repo, "../CantoCaptions/README.md") },
    rules: {
      type: "string",
      default: join(repo, "../cantocaptions-dataset/rules/standardization.toml"),
    },
    // Keep data/sight.json as it is: finding lookalikes takes a few minutes.
    "skip-sight": { type: "boolean", default: false },
    // Write only data/particles.json, which needs no dictionaries.
    "only-particles": { type: "boolean", default: false },
    // Write only data/sight.json, from the dictionary as it is.
    "only-sight": { type: "boolean", default: false },
    // Write only data/forms.json, or only data/collocations.json, from the dictionary as it is.
    "only-forms": { type: "boolean", default: false },
    "only-collocations": { type: "boolean", default: false },
    // Write only the accepted forms of words into data/lexicon.json.
    "only-variants": { type: "boolean", default: false },
    // Write only data/glossary.json, from words.hk, the subtitles and the dictionary as it is.
    "only-glossary": { type: "boolean", default: false },
  },
});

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

// rime-cantonese: Jyutping for characters and for the words of standard written Chinese.
const RIME_COMMIT = "259f0e48bba840c3a2e0d117539e96937f3d89bc";
const RIME_FILES = {
  "jyut6ping3.chars.dict.yaml": "9b053a594c80eae76545bcdd83239884a49b1ba48b89ca0ab9e8daac79f33013",
  "jyut6ping3.words.dict.yaml": "54d174ad2bb997e4a678b7b076b84e4dc5914481b32467cdea3b43e88b7d5474",
  "jyut6ping3.lettered.dict.yaml":
    "61ba23bb0e5f6add9f9f4a2f8efa539c351dc4f086a3134283cf83688040d839",
};
const rimeFile = (name: keyof typeof RIME_FILES) =>
  download(
    `https://raw.githubusercontent.com/rime/rime-cantonese/${RIME_COMMIT}/${name}`,
    name,
    RIME_FILES[name],
  );

// Unihan: readings for rare characters, and Simplified and Traditional forms.
const UNIHAN_URL = "https://www.unicode.org/Public/18.0.0/ucd/Unihan.zip";
const UNIHAN_SHA256 = "4c93ea9c1f636451729a840978f1667a53886af37ba854fdcce109721c63d43e";

// Chiron Hei HK, the font CantoCaptions recommends for subtitles, to draw characters with.
const FONT_COMMIT = "ddb5fd115d7c059fefd53927f0c67f16945f30dd";
const FONT_URL = `https://raw.githubusercontent.com/chiron-fonts/chiron-hei-hk/${FONT_COMMIT}/STATIC_TTF/ChironHeiHK-R.ttf`;
const FONT_SHA256 = "e6e2788c4dcb9c9a4d0f936d3b30d8dc2622eed04e2ed1a2db4534c982bfb0bb";

// cjk-decomp: how each character is built from parts. Offered under several licenses, among them
// Apache 2.0 and MIT.
const DECOMP_COMMIT = "c29b391fd6267e7a3541387e03a3dd60b1cd34d1";
const DECOMP_URL = `https://raw.githubusercontent.com/amake/cjk-decomp/${DECOMP_COMMIT}/cjk-decomp.txt`;
const DECOMP_SHA256 = "5accf5661dd509d4bc5966afaeb7f763231a39f23b00acda89d6c040740b8ab6";

/** A word the segmenter can find: Chinese characters only, or letters and digits only. */
const usable = (term: string) =>
  chars(term).length <= LONGEST_WORD &&
  (/^\p{Script=Han}+$/u.test(term) || /^[A-Za-z0-9]+$/.test(term));

/** A reading written the usual way: tone changes ("loe1*2") as the tone said ("loe2"). */
function cleanReading(raw: string): string | null {
  const syllables = raw
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .map((s) => s.replace(/^([a-z]+)[1-6]\*([1-6])$/, "$1$2"));
  return syllables.length && syllables.every((s) => splitSyllable(s)) ? syllables.join(" ") : null;
}

const sum = (numbers: Iterable<number>) => [...numbers].reduce((total, n) => total + n, 0);

/** Adds an item to the list kept under a key. */
function push<K, V>(map: Map<K, V[]>, key: K, value: V) {
  const list = map.get(key);
  if (list) {
    if (!list.includes(value)) list.push(value);
  } else map.set(key, [value]);
}

// ---- words.hk -------------------------------------------------------------------------

/** Parts of speech and labels from words.hk, as the tags rules ask for. */
const TAGS: Record<string, string> = {
  名詞: "noun",
  動詞: "verb",
  形容詞: "adjective",
  副詞: "adverb",
  量詞: "measure",
  代詞: "pronoun",
  助詞: "particle",
  連詞: "conjunction",
  介詞: "preposition",
  數詞: "number",
  感嘆詞: "interjection",
  擬聲詞: "onomatopoeia",
  語素: "morpheme",
  專名: "name",
  詞綴: "affix",
  區別詞: "attributive",
  語句: "phrase",
  粗俗: "vulgar",
  俚語: "slang",
  非標準: "nonstandard",
  書面語: "written",
  外來語: "loanword",
  舊式: "dated",
};

interface Entry {
  term: string;
  alts: string[];
  /** Every way words.hk writes it, apart from those it calls non-standard (好野 for 好嘢). */
  forms: Set<string>;
  readings: string[];
  tags: Set<string>;
}

function readWordsHk(file: string): Entry[] {
  const rows = parseCsv(readFileSync(file), { columns: true, relax_quotes: true }) as Record<
    string,
    string
  >[];
  const byId = new Map<string, Entry>();
  let skipped = 0;
  for (const row of rows) {
    const labels = (row.Labels_Yue ?? "").split("、");
    // Entries for common miswritings are not words to accept.
    if (labels.includes("錯字")) continue;
    // Each form of a word has rows of its own, under the same number.
    const form = labels.includes("非標準") ? [] : [row.Term!.trim()];
    let entry = byId.get(row.ID!);
    if (!entry) {
      const readings = [row.Reading, ...(row.Alt_Reading ?? "").split(/[,，;]/)]
        .map((r) => (r ? cleanReading(r) : null))
        .filter((r): r is string => !!r);
      if (!readings.length && row.Reading) skipped++;
      entry = {
        term: row.Term!.trim(),
        alts: (row.Altterm ?? "")
          .split(/[,，]/)
          .map((a) => a.trim())
          .filter(Boolean),
        readings: [...new Set(readings)],
        forms: new Set(),
        tags: new Set(),
      };
      byId.set(row.ID!, entry);
    }
    for (const term of form) entry.forms.add(term);
    // The part of speech is also written in the explanation, sometimes more plainly.
    const told = /\(pos:([^)]*)\)/.exec(row.Explanation ?? "")?.[1] ?? "";
    for (const label of [...(row.POS_Yue ?? "").split("、"), ...told.split("、"), ...labels])
      if (TAGS[label]) entry.tags.add(TAGS[label]);
  }
  console.log(`words.hk: ${byId.size} entries (${skipped} readings not in Jyutping)`);
  return [...byId.values()];
}

// ---- Accepted forms -------------------------------------------------------------------

/**
 * The fewest longer words that must be written both ways for two characters to be one word by
 * themselves too, as 櫈 and 凳 are. Other characters have uses of their own (支 and 枝).
 */
const MIN_WORDS_BOTH_WAYS = 10;

const isPhrase = (form: string) => chars(form).length > 1;

/** Typos that are planted on purpose, which no dictionary makes right: 晒 as 曬, 嚟 as 來, 仲 as 重. */
const PLANTED = new Set(
  [...MIXUPS, ...BORROWED, ...WRITTEN, ["仲", "重"]].map((pair) => pair.join("")),
);

/**
 * The words that words.hk writes in several ways, each as good as another (盡快 and 儘快), so that
 * none is a typo for another. Each character must be one that can be read as the word is said, or the
 * forms are two words (入邊 and 入面). The conventions come before words.hk.
 */
function acceptedForms(
  entries: Entry[],
  { choices, tellsApart }: Conventions,
  readingsOf: (ch: string) => readonly string[],
): string[][] {
  const toneless = (reading: string) => reading.replace(/\d$/, "");
  const mayBeRead = (ch: string, syllable: string) =>
    readingsOf(ch).some((reading) => toneless(reading) === syllable);
  const phrases = [...choices.values()].flatMap((others) => [...others]).filter(isPhrase);
  /** Where two forms of a length differ: the place and both characters. */
  const differ = (a: string, b: string): [number, string, string][] => {
    const other = chars(b);
    return chars(a).flatMap((ch, i): [number, string, string][] =>
      ch === other[i] ? [] : [[i, ch, other[i]!]],
    );
  };
  const isOneWord = (a: string, b: string, readings: string[][]) =>
    chars(a).length === chars(b).length &&
    readings.some((said) =>
      differ(a, b).every(
        ([i, x, y]) =>
          !tellsApart(x, y) &&
          !PLANTED.has(x + y) &&
          !PLANTED.has(y + x) &&
          [x, y].every((ch) => mayBeRead(ch, said[i] ?? "")),
      ),
    );

  const groups: string[][] = [];
  const bothWays = new Map<string, Set<string>>();
  for (const { forms, readings } of entries) {
    const said = readings.map((reading) => reading.split(" ").map(toneless));
    const found: string[][] = [];
    for (const form of forms) {
      if (!usable(form) || phrases.some((phrase) => form.includes(phrase))) continue;
      const group = found.find((group) => group.every((other) => isOneWord(form, other, said)));
      if (group) group.push(form);
      else found.push([form]);
    }
    for (const group of found.filter((group) => group.length > 1)) {
      groups.push(group);
      for (const a of group)
        for (const b of group) {
          const pairs = differ(a, b);
          if (chars(a).length === 1 || pairs.length !== 1) continue;
          const pair = pairs[0]!.slice(1).join("");
          bothWays.set(pair, (bothWays.get(pair) ?? new Set()).add(a));
        }
    }
  }
  const isCommon = (group: string[]) =>
    chars(group[0]!).length > 1 ||
    group.every((a) =>
      group.every((b) => a === b || (bothWays.get(a + b)?.size ?? 0) >= MIN_WORDS_BOTH_WAYS),
    );
  const kept = new Map(groups.filter(isCommon).map((group) => [[...group].sort().join(), group]));
  console.log(`Words written in several ways: ${kept.size}`);
  return [...kept.values()];
}

/** Add the accepted forms to the dictionary as it is, with any word it lacks. */
function writeAcceptedForms() {
  const data = builtData();
  const known = new Map(
    data.chars.split("\n").map((line) => {
      const [ch, , , ...readings] = line.split("\t");
      return [ch!, readings];
    }),
  );
  const forms = acceptedForms(
    readWordsHk(args.wordshk),
    readConventions(args.readme, args.rules),
    (ch) => known.get(ch) ?? [],
  );
  const words = new Set(data.words.split("\n").map((line) => line.split("\t")[0]!));
  const lacking = [...new Set(forms.flat())].filter((f) => chars(f).length > 1 && !words.has(f));
  const listed = new Set(data.variants);
  writeData("lexicon.json", {
    ...data,
    words: [data.words, ...lacking.map((word) => `${word}\t`)].join("\n"),
    variants: [...listed, ...forms.map((f) => f.join("\n")).filter((f) => !listed.has(f))],
  });
}

// ---- The glossary ----------------------------------------------------------------------

/**
 * An entry that words.hk has not reviewed yet is only taken for a word this common in the
 * subtitles, since players will look those up. They hold everyday words, such as 邊個.
 */
const MIN_UNREVIEWED_COUNT = 5;
/** The most meanings kept for one reading. The game shows fewer. */
const MOST_SENSES = 5;

/** What words.hk says each word means in English, for players to look up: data/glossary.json. */
function writeGlossary(times: (word: string) => number) {
  /** Each word's readings, and the meanings of each. */
  const words = new Map<string, Map<string, string[]>>();
  const rows = parseCsv(readFileSync(args.wordshk), {
    columns: true,
    relax_quotes: true,
    bom: true,
  }) as Record<string, string>[];
  for (const row of rows) {
    const text = (row.Definition_Eng ?? "").replace(/\s+/g, " ").trim();
    // Some rows only point to the word's other readings.
    if (!text || text.startsWith("Other Readings") || (row.Labels_Yue ?? "").includes("錯字"))
      continue;
    const readings = [row.Reading, ...(row.Alt_Reading ?? "").split(/[,，;]/)]
      .map((r) => (r ? cleanReading(r) : null))
      .filter((r): r is string => !!r);
    if (!readings.length) continue;
    const key = [...new Set(readings)].join(",");
    for (const term of [row.Term!, ...(row.Altterm ?? "").split(/[,，]/)].map((t) => t.trim())) {
      if (!usable(term)) continue;
      if (row.isReviewed !== "True" && times(term) < MIN_UNREVIEWED_COUNT) continue;
      let byReading = words.get(term);
      if (!byReading) words.set(term, (byReading = new Map()));
      push(byReading, key, `${row.POS_Eng_abbr ?? ""}|${text}`);
    }
  }
  // Forms of one word mean the same, so they share a line.
  const terms = new Map<string, string[]>();
  for (const [term, byReading] of words) {
    const meanings = [...byReading].map(([key, senses]) =>
      [`=${key}`, ...senses.slice(0, MOST_SENSES)].join("\t"),
    );
    push(terms, meanings.join("\t"), term);
  }
  console.log(`Glossary: ${words.size} words`);
  writeData("glossary.json", {
    source: "words.hk",
    words: [...terms].map(([meanings, list]) => `${list.join(",")}\t${meanings}`).join("\n"),
  });
}

// ---- rime-cantonese -------------------------------------------------------------------

/** A rime dictionary's entries: term, reading and weight (a percentage, or 100). */
function readRime(file: string): [string, string, number][] {
  const text = readFileSync(file, "utf8");
  const body = text.slice(text.indexOf("\n...") + 4);
  const out: [string, string, number][] = [];
  for (const line of body.split("\n")) {
    if (!line || line.startsWith("#")) continue;
    const [term, raw, weight] = line.split("\t");
    const reading = raw ? cleanReading(raw) : null;
    if (term && reading) out.push([term, reading, weight ? parseFloat(weight) : 100]);
  }
  return out;
}

// ---- Unihan ---------------------------------------------------------------------------

interface Unihan {
  cantonese: Map<string, string[]>;
  simplified: Map<string, string[]>;
  traditional: Map<string, string[]>;
  /** Characters Unihan gives as the same character in another shape, or with the same meaning. */
  variants: Map<string, string[]>;
  /** How many strokes each character has. */
  strokes: Map<string, number>;
  /** The characters that are radicals, the parts a dictionary sorts others by, such as 言 and 門. */
  radicals: Set<string>;
}

function readUnihan(zip: string): Unihan {
  const files = unzipSync(readFileSync(zip), {
    filter: (f) => /Unihan_(Readings|Variants|IRGSources)\.txt$/.test(f.name),
  });
  const out: Unihan = {
    cantonese: new Map(),
    simplified: new Map(),
    traditional: new Map(),
    variants: new Map(),
    strokes: new Map(),
    radicals: new Set(),
  };
  const fields: Record<string, Map<string, string[]>> = {
    kCantonese: out.cantonese,
    kSimplifiedVariant: out.simplified,
    kTraditionalVariant: out.traditional,
    kZVariant: out.variants,
    kSemanticVariant: out.variants,
  };
  const point = (cp: string) => String.fromCodePoint(parseInt(cp.slice(2), 16));
  for (const data of Object.values(files)) {
    for (const line of new TextDecoder().decode(data).split("\n")) {
      const [cp, field, value] = line.split("\t");
      if (field === "kTotalStrokes" && cp && value) {
        out.strokes.set(point(cp), parseInt(value, 10));
        continue;
      }
      // A radical with nothing added to it: "149.0" is 言 itself.
      if (field === "kRSUnicode" && cp && value?.split(" ").some((v) => v.endsWith(".0")))
        out.radicals.add(point(cp));
      const map = field && fields[field];
      if (!map || !cp || !value) continue;
      const values = value.split(" ");
      const list = field === "kCantonese" ? values : values.map((v) => point(v.split("<")[0]!));
      map.set(point(cp), [...(map.get(point(cp)) ?? []), ...list]);
    }
  }
  return out;
}

// ---- The corpus -----------------------------------------------------------------------

/** The grade cantocaptions-dataset gives an episode that follows the house style throughout. */
const CURATED = "strict";

/** A line of subtitles, and the show it is from. */
interface Said {
  text: string;
  show: string;
}

/**
 * The lines of the CantoCaptions subtitles, once per episode: `curated` from the episodes
 * graded strict, and `other` from the rest.
 */
async function corpusLines(): Promise<{ curated: Said[]; other: Said[] }> {
  if (![args.manifest, args.subtitles, args.grades].every((path) => existsSync(path)))
    throw new Error(
      "The CantoCaptions corpus was not found. Give --subtitles, --manifest and --grades (see the top of this file).",
    );
  const { records } = JSON.parse(readFileSync(args.manifest, "utf8")) as {
    records: {
      episode_id: string;
      show_slug: string;
      srt_path: string;
      sync_variant_key: string;
    }[];
  };
  const grades = JSON.parse(readFileSync(args.grades, "utf8")) as Record<string, { tier: string }>;
  const isCurated = (r: { episode_id: string }) => grades[r.episode_id]?.tier === CURATED;
  const seen = new Set<string>();
  const curated: Said[] = [];
  const other: Said[] = [];
  let episodes = 0;
  // Curated releases first, so an episode that has one is counted from it.
  for (const record of [...records].sort((a, b) => +isCurated(b) - +isCurated(a))) {
    // An episode can have several releases with near-identical text: count it once.
    if (seen.has(record.sync_variant_key)) continue;
    seen.add(record.sync_variant_key);
    const file = join(args.subtitles, record.srt_path);
    if (!existsSync(file)) continue;
    if (isCurated(record)) episodes++;
    const lines = isCurated(record) ? curated : other;
    for (const cue of await parseSubtitles(readFileSync(file, "utf8"), "srt"))
      for (const text of cue.text.split("\n")) lines.push({ text, show: record.show_slug });
  }
  if (!curated.length) throw new Error(`No episode in ${args.grades} is graded "${CURATED}".`);
  console.log(
    `Corpus: ${episodes} curated episodes of ${seen.size}, ${curated.length} lines (${other.length} others)`,
  );
  return { curated, other };
}

/** How often each character, and each of these words of two characters or more, is in some lines. */
function countLines(lines: readonly Said[], words: ReadonlySet<string>) {
  const lexicon = createLexicon({ words: [...words].map((word) => [word, []] as const) });
  const segment = longestMatch(lexicon, LONGEST_WORD);
  /** How often each show says each character and each longer word. */
  const byShow = new Map<string, Map<string, number>>();
  /** How many characters each show has in all. */
  const sizes = new Map<string, number>();
  const add = (word: string, show: string) => {
    let counts = byShow.get(word);
    if (!counts) byShow.set(word, (counts = new Map()));
    counts.set(show, (counts.get(show) ?? 0) + 1);
  };
  for (const { text, show } of lines) {
    const own = chars(text).filter(isHan);
    sizes.set(show, (sizes.get(show) ?? 0) + own.length);
    for (const ch of own) add(ch, show);
    for (const word of segment(text))
      if (chars(word.text).length > 1 && words.has(word.text)) add(word.text, show);
  }
  const total = sum(sizes.values());
  /**
   * How often a word is said, where one show counts for no more than `MOST_IN_ONE_SHOW` times what
   * the others would say in as many lines. A word that a single show says still counts as one.
   */
  const fairly = (counts: ReadonlyMap<string, number>) => {
    const all = sum(counts.values());
    const fair = [...counts].map(([show, count]) => {
      const size = sizes.get(show)!;
      const byOthers = ((all - count) * size) / Math.max(1, total - size);
      return Math.min(count, MOST_IN_ONE_SHOW * byOthers);
    });
    return Math.max(1, Math.round(sum(fair)));
  };
  return {
    total,
    counts: new Map([...byShow].map(([word, counts]) => [word, fairly(counts)])),
    /** The plain count, whatever the show. */
    times: (word: string) => sum(byShow.get(word)?.values() ?? []),
    words: byShow.keys(),
  };
}

/**
 * How much more often than the others one show may say a word before the rest is left out. The name
 * of a monster that one show says a thousand times is no everyday word. Chosen on the shows that
 * are in no curated episode: how often they say a word is foretold better this way (0.87 for
 * characters and 0.80 for words, where 1 is perfect) than by plain counts (0.81 and 0.67).
 */
const MOST_IN_ONE_SHOW = 2;

/**
 * How common each character and word is, counted in the curated episodes. Those never hold
 * the forms the house style rejects (俾, 宜家), though readers see them every day, so these
 * are counted in the other episodes and scaled to the same amount of text.
 */
function countCorpus(
  lines: { curated: Said[]; other: Said[] },
  words: ReadonlySet<string>,
  rejected: ReadonlySet<string>,
) {
  const curated = countLines(lines.curated, words);
  const others = countLines(lines.other, words);
  const counts = curated.counts;
  for (const form of rejected) {
    const scaled = Math.round(
      ((others.counts.get(form) ?? 0) * curated.total) / Math.max(1, others.total),
    );
    if (scaled > (counts.get(form) ?? 0)) counts.set(form, scaled);
  }
  // Every character that appears anywhere is one the dictionary should know.
  for (const word of others.words)
    if (chars(word).length === 1 && !counts.has(word)) counts.set(word, 0);
  return {
    counts,
    /** How often the curated episodes say a word, whatever the show. */
    times: curated.times,
    /** How often a word appears in every episode, whatever its grade: what people write. */
    anywhere: (word: string) => curated.times(word) + others.times(word),
  };
}

/** The fewest times an ending must appear to be counted, which leaves out slips. */
const MIN_ENDING_COUNT = 2;

/** How often each ending closes a clause, commonest first. */
function countEndings(lines: readonly Said[], chart: ParticleChart): Record<string, number> {
  const counts = new Map<string, number>();
  const breaks = cantoneseLanguage.clauseBreaks;
  for (const line of lines)
    for (const { text } of findEndings(respellLine(line.text, chart, breaks), chart, breaks))
      counts.set(text, (counts.get(text) ?? 0) + 1);
  return Object.fromEntries(
    [...counts].filter(([, n]) => n >= MIN_ENDING_COUNT).sort((a, b) => b[1] - a[1]),
  );
}

// ---- Lookalike characters -------------------------------------------------------------

/** How many bits there are set in a number. */
function popcount(x: number) {
  x -= (x >>> 1) & 0x55555555;
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
}

interface Glyph {
  ink: Uint32Array;
  near: Uint32Array;
  count: number;
}

/**
 * Characters drawn in a small square, to compare how they look. Two characters are compared
 * by the ink of each that the other lacks, allowing a pixel of shift. The cost counts that
 * ink in pixels, not as a share, so two dense characters do not look alike only because
 * both are mostly ink.
 */
async function glyphs() {
  GlobalFonts.registerFromPath(
    await download(FONT_URL, "ChironHeiHK-R.ttf", FONT_SHA256),
    "Chiron",
  );
  const n = SIGHT.size;
  const words = Math.ceil((n * n) / 32);
  const canvas = createCanvas(n, n);
  const ctx = canvas.getContext("2d");
  ctx.font = `${n * 0.9}px Chiron`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  const drawn = new Map<string, Glyph>();
  const set = (bits: Uint32Array, i: number) => (bits[i >> 5]! |= 1 << (i & 31));
  /** A character's pixels, four numbers each, black on white. */
  function pixelsOf(ch: string) {
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, n, n);
    ctx.fillStyle = "#000";
    ctx.fillText(ch, n / 2, n / 2);
    return ctx.getImageData(0, 0, n, n).data;
  }
  function draw(ch: string): Glyph {
    let glyph = drawn.get(ch);
    if (glyph) return glyph;
    const pixels = pixelsOf(ch);
    glyph = { ink: new Uint32Array(words), near: new Uint32Array(words), count: 0 };
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        if (pixels[(y * n + x) * 4]! >= 128) continue;
        glyph.count++;
        set(glyph.ink, y * n + x);
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const yy = y + dy;
            const xx = x + dx;
            if (yy >= 0 && yy < n && xx >= 0 && xx < n) set(glyph.near, yy * n + xx);
          }
      }
    drawn.set(ch, glyph);
    return glyph;
  }
  /** The pixels of ink one glyph has and the other lacks. */
  function unlike(a: Glyph, b: Glyph) {
    let covered = 0;
    for (let w = 0; w < words; w++)
      covered += popcount(a.ink[w]! & b.near[w]!) + popcount(b.ink[w]! & a.near[w]!);
    return a.count + b.count - covered;
  }
  // A blur in one direction and then the other is a blur all round.
  const smear = (from: Float64Array, blur: number, dx: number, dy: number) => {
    const reach = Math.ceil(blur * 3);
    const weights = Array.from({ length: 2 * reach + 1 }, (_, i) =>
      Math.exp(-((i - reach) ** 2) / (2 * blur ** 2)),
    );
    // Done for every pixel of thousands of characters, so plain loops: they are much faster.
    const out = new Float64Array(from.length);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        let total = 0;
        for (let i = 0; i < weights.length; i++) {
          const xx = x + dx * (i - reach);
          const yy = y + dy * (i - reach);
          if (xx >= 0 && yy >= 0 && xx < n && yy < n) total += weights[i]! * from[yy * n + xx]!;
        }
        out[y * n + x] = total;
      }
    return out;
  };
  /** A character blurred, as how far each pixel is from its average. */
  function blurred(ch: string, blur: number = SIGHT.blur) {
    const pixels = pixelsOf(ch);
    const ink = Float64Array.from({ length: n * n }, (_, i) => 1 - pixels[i * 4]! / 255);
    const soft = smear(smear(ink, blur, 1, 0), blur, 0, 1);
    const average = soft.reduce((sum, v) => sum + v, 0) / soft.length;
    return soft.map((v) => v - average);
  }
  const soft = new Map<string, Float32Array>();
  /** A character blurred as an eye passing over a line sees it, scaled to a length of 1. */
  const softly = (ch: string) => {
    let own = soft.get(ch);
    if (!own) {
      const whole = blurred(ch);
      const length = Math.sqrt(whole.reduce((sum, v) => sum + v * v, 0));
      soft.set(ch, (own = Float32Array.from(whole, (v) => v / length)));
    }
    return own;
  };

  const edges = new Map<string, Float64Array>();
  /**
   * Which way a character's strokes run in each part of the square, scaled to a length of 1: a
   * histogram of oriented gradients, as used to find shapes in pictures. Each pixel counts towards
   * the nearest cells and directions, so a stroke a little out of place still matches.
   */
  const edgesOf = (ch: string) => {
    const known = edges.get(ch);
    if (known) return known;
    const ink = blurred(ch, SIGHT.edgeBlur);
    const { edgeCells: cells, edgeDirections: ways } = SIGHT;
    const out = new Float64Array(cells * cells * ways);
    /** The two cells, or directions, a place falls between, and how much of it each gets. */
    const between = (at: number) => {
      const low = Math.floor(at);
      return [
        [low, 1 - (at - low)],
        [low + 1, at - low],
      ] as const;
    };
    for (let y = 1; y < n - 1; y++)
      for (let x = 1; x < n - 1; x++) {
        const across = ink[y * n + x + 1]! - ink[y * n + x - 1]!;
        const down = ink[(y + 1) * n + x]! - ink[(y - 1) * n + x]!;
        const strength = Math.hypot(across, down);
        if (!strength) continue;
        const angle = (Math.atan2(down, across) + Math.PI) % Math.PI;
        for (const [column, a] of between(((x + 0.5) * cells) / n - 0.5))
          for (const [row, b] of between(((y + 0.5) * cells) / n - 0.5)) {
            if (column < 0 || row < 0 || column >= cells || row >= cells) continue;
            for (const [way, c] of between((angle / Math.PI) * ways))
              out[(row * cells + column) * ways + (way % ways)]! += strength * a * b * c;
          }
      }
    const length = Math.hypot(...out);
    const scaled = out.map((v) => v / length);
    edges.set(ch, scaled);
    return scaled;
  };

  const cost = (pixels: number) =>
    Math.min(1, Math.round((100 * pixels) / SIGHT.fullDifference) / 100);
  return {
    /** How unlike the strokes of two characters run, from 0 to 1. */
    edges(a: string, b: string) {
      const [x, y] = [edgesOf(a), edgesOf(b)];
      let match = 0;
      for (let i = 0; i < x.length; i++) match += x[i]! * y[i]!;
      return 1 - match;
    },
    /** How unlike two characters look, from 0 to 1. */
    cost: (a: string, b: string) => cost(unlike(draw(a), draw(b))),
    /** How unlike two characters look at a glance, from 0 to 1: how little their blurs match. */
    glance(a: string, b: string) {
      const [x, y] = [softly(a), softly(b)];
      // Asked of very many pairs, so a plain loop: it is ten times as fast.
      let match = 0;
      for (let i = 0; i < x.length; i++) match += x[i]! * y[i]!;
      return Math.min(1, (1 - match) / SIGHT.fullBlurDifference);
    },
    /**
     * The characters in `among` with much the same shape: 鍾 and 鐘 differ in many strokes, but
     * hardly in shape. A blurred square needs few pixels, so each is compared at half the size.
     */
    shapedAlike(among: Iterable<string>): Map<string, [string, number][]> {
      const half = n / 2;
      const all = [...among]
        .filter((ch) => draw(ch).count)
        .map((ch) => {
          const soft = blurred(ch, SIGHT.shapeBlur);
          const small = new Float32Array(half * half);
          soft.forEach((v, at) => (small[(at >> 7) * half + ((at % n) >> 1)]! += v));
          const length = Math.hypot(...small);
          return { ch, shape: small.map((v) => v / length) };
        });
      const found = new Map<string, [string, number][]>();
      for (let i = 0; i < all.length; i++)
        for (let j = i + 1; j < all.length; j++) {
          const [a, b] = [all[i]!, all[j]!];
          let match = 0;
          for (let at = 0; at < a.shape.length; at++) match += a.shape[at]! * b.shape[at]!;
          const unlike = (1 - match) / SIGHT.fullShapeDifference;
          if (unlike > SIGHT.keepShape) continue;
          push(found, a.ch, [b.ch, unlike]);
          push(found, b.ch, [a.ch, unlike]);
        }
      return found;
    },
    /**
     * The characters in `among` that look like each of `from`, up to `SIGHT.keep`, with their cost.
     * Glyphs are compared in order of how much ink they have, since two glyphs whose ink
     * differs by more than the limit cannot look alike.
     */
    lookalikes(
      from: ReadonlySet<string>,
      among: Iterable<string>,
    ): Map<string, [string, number][]> {
      const all = [...new Set([...from, ...among])]
        .map((ch) => ({ ch, glyph: draw(ch) }))
        .filter((g) => g.glyph.count)
        .sort((a, b) => a.glyph.count - b.glyph.count);
      const most = SIGHT.keep * SIGHT.fullDifference;
      const found = new Map<string, [string, number][]>();
      all.forEach((a, i) => {
        for (let j = i + 1; j < all.length; j++) {
          const b = all[j]!;
          if (b.glyph.count - a.glyph.count > most) break;
          if (!from.has(a.ch) && !from.has(b.ch)) continue;
          const pixels = unlike(a.glyph, b.glyph);
          if (pixels > most) continue;
          push(found, a.ch, [b.ch, cost(pixels)]);
          push(found, b.ch, [a.ch, cost(pixels)]);
        }
      });
      return found;
    },
  };
}

/** Where the middle of a part is in its character, across and down from 0 to 1, and its size. */
interface Place {
  x: number;
  y: number;
  w: number;
  h: number;
  /** It goes round the other parts, as 門 does in 間. */
  round?: boolean;
}
const WHOLE: Place = { x: 0.5, y: 0.5, w: 1, h: 1 };

/**
 * Where each of a character's parts stands, by how the table says they are put together: side by
 * side (a), one above another (d), or one round another (s), which leaves the inner one two thirds
 * of the square, away from the sides the outer one takes. In any other way, each fills the square.
 */
function placesOf(how: string, count: number): Place[] {
  const all = Array.from({ length: count }, () => WHOLE);
  if (/^[ad]([/]|$)/.test(how))
    return all.map((_, i) => {
      const [middle, size] = [(i + 0.5) / count, 1 / count];
      return how[0] === "a" ? { ...WHOLE, x: middle, w: size } : { ...WHOLE, y: middle, h: size };
    });
  const [, sides] = /^s([tblr]*)([/]|$)/.exec(how) ?? [];
  if (sides === undefined) return all;
  const away = (low: string, high: string) =>
    0.5 + (Number(sides.includes(low)) - Number(sides.includes(high))) / 6;
  const inner = { x: away("l", "r"), y: away("t", "b"), w: 2 / 3, h: 2 / 3 };
  return all.map((place, i) => (i ? inner : { ...place, round: true }));
}

/**
 * How characters are built from parts, to find those that share a large part: 喎 (口 and
 * 咼) and 禍 (礻 and 咼), or 啊 (口 and 阿) and 阿 itself. A part counts by its strokes, and
 * two characters look alike when a part they share makes up a good share of both. It must stand in
 * about the same place: 言 is on the left of 計 and the right of 信, which look nothing alike.
 */
function shapes({ strokes, radicals }: Pick<Unihan, "strokes" | "radicals">) {
  const built = new Map<string, string[]>();
  const places = new Map<string, Place[]>();
  for (const line of readFileSync(join(cacheDir, "cjk-decomp.txt"), "utf8").split("\n")) {
    const m = /^([^:]+):([^(]+)\((.*)\)$/.exec(line);
    if (!m) continue;
    const parts = m[3]!.split(",").filter(Boolean);
    built.set(m[1]!, parts);
    places.set(m[1]!, placesOf(m[2]!, parts.length));
  }
  // Strokes of a part with none given (a radical form, say): those of its own parts.
  const weights = new Map<string, number>();
  const weight = (part: string, path = new Set<string>()): number => {
    const known = strokes.get(part) ?? weights.get(part);
    if (known) return known;
    if (path.has(part)) return 1;
    path.add(part);
    const own = built.get(part);
    const total = own?.length ? own.reduce((sum, p) => sum + weight(p, path), 0) : 1;
    weights.set(part, total);
    return total;
  };
  /** A character and every part inside it, however deep, with each place it stands in. */
  const insides = new Map<string, Map<string, Place[]>>();
  const within = (part: string, path = new Set<string>()): Map<string, Place[]> => {
    const known = insides.get(part);
    if (known) return known;
    const out = new Map([[part, [WHOLE]]]);
    if (!path.has(part)) {
      path.add(part);
      (built.get(part) ?? []).forEach((p, i) => {
        const { x, y, w, h, round } = places.get(part)![i]!;
        for (const [q, own] of within(p, path)) {
          // The table has odd entries: 礻, of 4 strokes, is built from a part of 9.
          if (weight(q) > weight(p)) continue;
          for (const at of own)
            push(out, q, {
              ...{ x: x + (at.x - 0.5) * w, y: y + (at.y - 0.5) * h },
              ...{ w: w * at.w, h: h * at.h, round: round && q === p },
            });
        }
      });
    }
    insides.set(part, out);
    return out;
  };
  const inOnePlace = (own: readonly Place[], other: readonly Place[]) =>
    own.some((a) =>
      other.some((b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) <= SIGHT.partMoved),
    );
  /** 陪 and 部, or 杏 and 呆: the same parts the other way round, which are easy to mix up. */
  const isTurned = (a: string, b: string) => {
    const [own, other] = [built.get(a) ?? [], built.get(b) ?? []];
    return own.length === 2 && own[0] === other[1] && own[1] === other[0];
  };
  /**
   * A part smaller than the character it is in, or the character itself. The table has odd
   * entries (之 is built from 𪜋, which is built from 主), where a "part" is as big as the
   * whole: those say nothing about looks.
   */
  const inside = (part: string, whole: string) => part === whole || weight(part) < weight(whole);
  /**
   * The largest part that two characters share, and the share of the less-covered one that it makes
   * up: 0 when they share none.
   */
  const shared = (a: string, b: string) => {
    const inB = within(b);
    const turned = isTurned(a, b);
    let best = { part: "", share: 0 };
    for (const [part, own] of within(a)) {
      const other = inB.get(part);
      if (!other || !inside(part, a) || !inside(part, b)) continue;
      if (!turned && !inOnePlace(own, other)) continue;
      const w = weight(part);
      const covers = Math.min(1, w / weight(a), w / weight(b));
      if (covers > best.share && (w > 3 || covers >= SIGHT.smallPart))
        best = { part, share: covers };
    }
    return best;
  };
  const share = (a: string, b: string) => shared(a, b).share;
  /**
   * Whether the largest part they share is a radical that says what they are about: on the left, at
   * the bottom, or round the rest. On the right or at the top, a part more often gives the sound,
   * and with it a family of characters that are mixed up (抄 and 炒).
   */
  const shareOnlyRadical = (a: string, b: string) => {
    const { part } = shared(a, b);
    if (!radicals.has(part) || part === a || part === b) return false;
    return [a, b].every((ch) =>
      within(ch)
        .get(part)!
        .some((at) => at.round || at.x < 0.5 || at.y > 0.5),
    );
  };
  return {
    isTurned,
    share,
    shareOnlyRadical,
    /**
     * The characters in `among` that look like each of `from`, with their cost. `edges` says how
     * unlike their strokes run, which counts where they share only some of them.
     */
    lookalikes(
      from: Iterable<string>,
      among: Iterable<string>,
      edges: (a: string, b: string) => number,
    ): Map<string, [string, number][]> {
      const all = [...new Set([...from, ...among])];
      // Characters by the larger parts they hold, so each is compared only with those it can match.
      const holding = new Map<string, string[]>();
      for (const ch of all)
        for (const part of within(ch).keys()) if (weight(part) >= 3) push(holding, part, ch);
      const found = new Map<string, [string, number][]>();
      for (const a of from) {
        const seen = new Set<string>();
        for (const part of within(a).keys()) {
          if (weight(part) / weight(a) < SIGHT.sharedPart) continue;
          for (const b of holding.get(part) ?? []) {
            if (b === a || seen.has(b)) continue;
            seen.add(b);
            const s = share(a, b);
            if (s < SIGHT.sharedPart) continue;
            const alike =
              s >= SIGHT.mostlyShared || isTurned(a, b) || edges(a, b) <= SIGHT.keepEdges;
            if (alike)
              push(found, a, [
                b,
                Math.round(100 * (SIGHT.leastCost + (1 - SIGHT.leastCost) * (1 - s))) / 100,
              ] as [string, number]);
          }
        }
      }
      return found;
    },
  };
}

/**
 * Each character's lookalikes from several finders, the cheapest cost for each pair, cheapest
 * first and the commoner first among equals. Rare characters only take a few places, so they
 * do not crowd out common ones.
 */
function choose(
  finds: Map<string, [string, number][]>[],
  sources: ReadonlySet<string>,
  count: ReadonlyMap<string, number>,
): Map<string, [string, number][]> {
  const out = new Map<string, [string, number][]>();
  for (const ch of sources) {
    const cheapest = new Map<string, number>();
    for (const found of finds)
      for (const [other, cost] of found.get(ch) ?? [])
        cheapest.set(other, Math.min(cost, cheapest.get(other) ?? 1));
    const list = [...cheapest].sort(
      (x, y) => x[1] - y[1] || (count.get(y[0]) ?? 0) - (count.get(x[0]) ?? 0),
    );
    const common = list.filter(([o]) => sources.has(o)).slice(0, SIGHT.mostLookalikes);
    const rare = list.filter(([o]) => !sources.has(o)).slice(0, SIGHT.mostRare);
    const kept = [...common, ...rare].sort((x, y) => x[1] - y[1]);
    if (kept.length) out.set(ch, kept);
  }
  return out;
}

/** Lets people's judgements decide: which pairs are alike at all, and that the alike ones look it. */
function addJudged(sight: Map<string, [string, number][]>) {
  const judge = (pairs: readonly string[], costOf: (found: number) => number | null) => {
    for (const pair of pairs)
      for (const [ch, other] of [chars(pair), chars(pair).reverse()] as [string, string][]) {
        const list = sight.get(ch) ?? [];
        const cost = costOf(list.find(([found]) => found === other)?.[1] ?? 1);
        const rest = list.filter(([found]) => found !== other);
        sight.set(ch, cost === null ? rest : [...rest, [other, cost]]);
      }
  };
  judge([...JUDGED.alike, ...JUDGED.wellKnown], (found) => Math.min(found, SIGHT.judgedAlike));
  judge(JUDGED.somewhat, () => SIGHT.judgedSomewhat);
  judge(JUDGED.unlike, () => null);
}

/**
 * Lookalikes for the characters people use, among those an input method offers: those that share
 * a large part, the close pairs of common characters that share none, and those with much the
 * same shape at a glance.
 */
async function writeSight(glyph: Awaited<ReturnType<typeof glyphs>>) {
  const data = builtData();
  const rows = data.chars.split("\n").map((line) => line.split("\t"));
  // A character that is only another form of a word (葯 for 藥) counts too.
  const others = data.variants.flatMap((group) => group.split("\n"));
  const seen = new Set([
    ...rows.flatMap(([ch, , word]) => (word ? [ch!] : [])),
    ...[
      ...others.filter((form) => chars(form).length === 1),
      ...data.characterVariants.flatMap(chars),
    ],
  ]);
  const count = new Map(rows.map(([ch, n]) => [ch!, Number(n)]));
  const typed = readRime(await rimeFile("jyut6ping3.chars.dict.yaml"))
    .map(([ch]) => ch)
    .filter((ch) => chars(ch).length === 1);
  const unihan = readUnihan(await download(UNIHAN_URL, "Unihan.zip", UNIHAN_SHA256));
  await download(DECOMP_URL, "cjk-decomp.txt", DECOMP_SHA256);

  const ink = glyph.lookalikes(seen, typed);
  for (const [ch, list] of ink)
    ink.set(
      ch,
      list.filter(([other, cost]) => seen.has(other) || cost <= SIGHT.keepRare),
    );
  // Characters that are only different ways to write one character (説 and 說, from words.hk)
  // look the same. The particles that share a group only by sound (啦 and 喇) do not.
  const { particles } = JSON.parse(readFileSync(join(dataDir, "particles.json"), "utf8")) as {
    particles: { text: string }[];
  };
  const bySound = new Set(particles.map((p) => p.text));
  const sameChar = new Map<string, [string, number][]>();
  for (const group of data.characterVariants) {
    if (LOOSE_PAIRS.includes(group) || chars(group).every((ch) => bySound.has(ch))) continue;
    for (const a of chars(group))
      for (const b of chars(group)) if (a !== b) push(sameChar, a, [b, SIGHT.leastCost]);
  }
  // A Simplified form is no lookalike: data/forms.json says how alike the two are.
  const forms = readForms(
    JSON.parse(readFileSync(join(dataDir, "forms.json"), "utf8")) as FormData,
  );
  const formPairs = new Set(forms.flatMap(([ch, form]) => [ch + form, form + ch]));
  const built = shapes(unihan);
  const shaped = glyph.shapedAlike(seen);
  const runsAlike = (a: string, b: string) => {
    const edges = glyph.edges(a, b);
    return (
      edges <= SIGHT.keepShapeEdges ||
      (edges <= SIGHT.keepSharedEdges && built.share(a, b) >= SIGHT.goodPart)
    );
  };
  for (const [ch, list] of shaped)
    shaped.set(
      ch,
      list.filter(([other]) => !formPairs.has(ch + other) && runsAlike(ch, other)),
    );
  const parts = built.lookalikes(seen, typed, glyph.edges);
  for (const found of [parts, shaped])
    for (const [ch, list] of found)
      found.set(
        ch,
        list.filter(
          ([other]) =>
            !built.shareOnlyRadical(ch, other) || glyph.cost(ch, other) <= SIGHT.keepRadical,
        ),
      );
  const sight = choose([parts, ink, shaped, sameChar], seen, count);
  addJudged(sight);
  // Each pair is written once, under the character that comes first.
  const written = new Set<string>();
  const lines = [...sight].flatMap(([ch, list]) => {
    const own = list.filter(([other]) => !written.has(other + ch));
    for (const [other] of own) written.add(ch + other);
    return own.length ? [ch + "\t" + own.map(([o, c]) => o + Math.round(c * 100)).join(" ")] : [];
  });
  writeData("sight.json", { size: SIGHT.size, lookalikes: lines.join("\n") });
}

// ---- Simplified forms -----------------------------------------------------------------

/** The characters of GB 2312, the everyday set of Simplified Chinese. */
function everydaySimplified(): Set<string> {
  const decode = new TextDecoder("gbk");
  const out = new Set<string>();
  for (let row = 0xb0; row <= 0xf7; row++)
    for (let cell = 0xa1; cell <= 0xfe; cell++) {
      const ch = decode.decode(new Uint8Array([row, cell]));
      if (chars(ch).length === 1 && isHan(ch)) out.add(ch);
    }
  return out;
}

/** The dictionary as last built, for data made from it. */
const builtData = () =>
  JSON.parse(readFileSync(join(dataDir, "lexicon.json"), "utf8")) as LexiconData;
const builtLexicon = () => createCantoneseLexicon(builtData());

/**
 * The Simplified form of each everyday character that has one, by OpenCC, commonest first.
 * OpenCC also simplifies characters nobody writes that way (嗰 as 𠮶), so only forms in the
 * everyday set count, and two ways to write one character (床 and 牀) are left to standards.
 *
 * The two are as unlike as they look at a glance, or as the part they share leaves them, whichever
 * is less: 够 is 夠 with its halves the other way round, and 系 is most of 係.
 */
async function writeForms(glyph: Awaited<ReturnType<typeof glyphs>>) {
  const lexicon = builtLexicon();
  const [{ ConverterBuilder }, preset] = await fetchOpenCC();
  const simplify = ConverterBuilder(preset)({ from: "hk", to: "cn" });
  const everyday = everydaySimplified();
  const forms = [...lexicon.frequencies()]
    .filter(([ch, count]) => chars(ch).length === 1 && isHan(ch) && count >= MIN_FORM_COUNT)
    .sort((a, b) => b[1] - a[1])
    .map(([ch]) => [ch, simplify(ch)] as const)
    .filter(([ch, form]) => everyday.has(form) && lexicon.fold(form) !== lexicon.fold(ch));
  const unihan = readUnihan(await download(UNIHAN_URL, "Unihan.zip", UNIHAN_SHA256));
  await download(DECOMP_URL, "cjk-decomp.txt", DECOMP_SHA256);
  const { isTurned, lookalikes } = shapes(unihan);
  const sharing = lookalikes(
    forms.map(([ch]) => ch),
    forms.map(([, form]) => form),
    glyph.edges,
  );
  const unlike = (ch: string, form: string) => {
    const shared = (sharing.get(ch) ?? []).find(([other]) => other === form)?.[1] ?? 1;
    return Math.min(glyph.glance(ch, form), shared, isTurned(ch, form) ? SIGHT.turned : 1);
  };
  writeData("forms.json", {
    forms: forms.map(([ch, form]) => ch + form + Math.round(100 * unlike(ch, form))).join("\n"),
  });
}

// ---- Words that go together -----------------------------------------------------------

/** The phrases of a line, each a run of words with no punctuation inside. */
function phrasesOf(line: string, segment: (line: string) => { text: string; start: number }[]) {
  const phrases: string[][] = [[]];
  for (const { text } of segment(line))
    if (!chars(text).some(isLetter)) phrases.push([]);
    else phrases.at(-1)!.push(text);
  return phrases.filter((words) => words.length);
}

/** Two words side by side: how often, how often as `whole` words, and in which shows. */
interface WordPair {
  first: string;
  next: string;
  count: number;
  whole: number;
  in: Set<string>;
}

/** Stands for the start of a phrase, as a first word, and for its end, as a next one. */
const EDGE = "";
/** Stands for any word too rare to count on its own, such as a name, and any in another script. */
const RARE = "*";

/**
 * What people say beside what: how often each word is said, which words stand side by side, and
 * which are used alike, so that a lexicon can tell how naturally a line reads
 * (`Lexicon.collocation`). Phrase edges count as words, since some words seldom start or end one, and so do all the rare words together.
 * A word of two or three characters also counts as a pair of the words it splits into (唔係 as 唔
 * and 係), since leaving one out leaves a word. Counts only: no line can be read back from them.
 */
function writeCollocations({ curated }: { curated: Said[] }) {
  const lexicon = builtLexicon();
  const segment = longestMatch(lexicon, LONGEST_WORD);
  const pairs = new Map<string, WordPair>();
  const said = new Map<string, { first: number; next: number; whole: number; in: Set<string> }>();
  const of = (word: string) => {
    let own = said.get(word);
    if (!own) said.set(word, (own = { first: 0, next: 0, whole: 0, in: new Set() }));
    return own;
  };
  const count = (first: string, next: string, show: string, whole = true) => {
    const key = `${first} ${next}`;
    let pair = pairs.get(key);
    if (!pair) pairs.set(key, (pair = { first, next, count: 0, whole: 0, in: new Set() }));
    pair.count++;
    pair.in.add(show);
    of(first).first++;
    of(next).next++;
    if (!whole) return;
    pair.whole++;
    of(next).whole++;
    of(next).in.add(show);
  };
  const phrases = curated.flatMap(({ text, show }) =>
    phrasesOf(text, segment).map((phrase) => ({ phrase, show })),
  );
  const times = new Map<string, number>();
  for (const { phrase } of phrases)
    for (const word of phrase) times.set(word, (times.get(word) ?? 0) + 1);
  const isCommon = (word: string) => chars(word).every(isHan) && times.get(word)! >= MIN_SAID;
  for (const { phrase, show } of phrases) {
    const words = [EDGE, ...phrase.map((word) => (isCommon(word) ? word : RARE)), EDGE];
    for (let i = 1; i < words.length; i++) count(words[i - 1]!, words[i]!, show);
    for (const word of phrase) {
      const c = chars(word);
      if (c.length !== 2 && c.length !== 3) continue;
      for (let i = 1; i < c.length; i++) {
        const [first, next] = [c.slice(0, i).join(""), c.slice(i).join("")];
        if (lexicon.has(first) && lexicon.has(next)) count(first, next, show, false);
      }
    }
  }

  // Words said often enough to know how they are used, commonest first.
  const words = [...said]
    .filter(([, own]) => own.next >= MIN_SAID)
    .sort((a, b) => b[1].next - a[1].next);
  const known = new Set(words.map(([word]) => word));
  const all = [...pairs.values()].filter((p) => known.has(p.first) && known.has(p.next));
  const kept = all
    .filter((p) => p.count >= MIN_PAIR_COUNT && p.in.size >= MIN_PAIR_SHOWS)
    .sort((a, b) => b.count - a.count);
  const byFirst = new Map<string, string[]>();
  for (const { first, next, count } of kept) push(byFirst, first, next + roughly(count));

  const everywhere = new Set(curated.map((line) => line.show)).size;
  const small = words.filter(
    ([word, own]) =>
      word !== EDGE &&
      word !== RARE &&
      chars(word).length <= 2 &&
      own.whole >= SMALL_WORD.count &&
      own.in.size >= SMALL_WORD.shows * everywhere,
  );
  const alike = usedAlike(
    words.map(([word]) => word),
    all,
  );
  console.log(
    `Collocations: ${words.length} words, ${kept.length} pairs of ${pairs.size}, ${small.length} small words`,
  );
  writeData("collocations.json", {
    words: words
      .map(([word, own]) => [word, roughly(own.first), roughly(own.next)].join("\t"))
      .join("\n"),
    pairs: [...byFirst].map(([first, list]) => `${first}\t${list.join(" ")}`).join("\n"),
    alike: alike.map(([word, list]) => `${word}\t${list.join(" ")}`).join("\n"),
    small: small.map(([word]) => word).join(" "),
  });
}

/** A count to two figures, which is all a comparison needs and packs smaller. */
const roughly = (count: number) => (count < 100 ? count : Number(count.toPrecision(2)));

/**
 * The words used most like each word: those that keep the same company before them and after them.
 * Each word is a list of how much more often than chance it stands beside each common word, on
 * either side, and two words are as alike as the cosine of their lists. Only whole words count here,
 * or 少 would be used like 爺 for the halves of 少爺.
 */
function usedAlike(
  words: readonly string[],
  pairs: readonly WordPair[],
): [word: string, alike: string[]][] {
  const at = new Map(words.map((word, i) => [word, i]));
  const beside = Math.min(COMPANY, words.length);
  const width = 2 * beside;
  const table = words.map(() => new Float32Array(width));
  for (const { first, next, whole } of pairs) {
    const [i, j] = [at.get(first)!, at.get(next)!];
    if (j < beside) table[i]![beside + j]! += whole;
    if (i < beside) table[j]![i]! += whole;
  }
  const columns = new Float64Array(width);
  for (const row of table) row.forEach((n, k) => (columns[k]! += n));
  for (const from of [0, beside]) {
    const total = columns.subarray(from, from + beside).reduce((sum, n) => sum + n, 0);
    for (const row of table) {
      const side = row.subarray(from, from + beside);
      const own = side.reduce((sum, n) => sum + n, 0);
      side.forEach((n, k) => {
        const often = n && Math.log2((n * total) / (own * columns[from + k]!));
        // Seen once or twice says little.
        side[k] = Math.max(0, often) * Math.min(1, n / 3);
      });
    }
  }
  for (const row of table) {
    const size = Math.hypot(...row) || 1;
    row.forEach((n, k) => (row[k] = n / size));
  }
  const isWord = (word: string) => word !== EDGE && word !== RARE;
  const found: [alike: number, word: string][][] = words.map(() => []);
  words.forEach((word, i) => {
    for (let j = 0; j < i && isWord(word); j++) {
      const [one, other] = [table[i]!, table[j]!];
      let sum = 0;
      for (let k = 0; k < width; k++) sum += one[k]! * other[k]!;
      if (sum < MIN_ALIKE || !isWord(words[j]!)) continue;
      found[i]!.push([sum, words[j]!]);
      found[j]!.push([sum, word]);
    }
  });
  return found.flatMap((list, i): [string, string[]][] => {
    const best = list.sort((a, b) => b[0] - a[0]).slice(0, MOST_ALIKE);
    return best.length ? [[words[i]!, best.map(([sum, w]) => w + Math.round(100 * sum))]] : [];
  });
}

// ---- Building -------------------------------------------------------------------------

/** True when a text splits wholly into two or more dictionary words, one of them joining. */
function splitsIntoWords(
  c: string[],
  words: ReadonlySet<string>,
  joining: ReadonlySet<string>,
): boolean {
  // For the first i characters: can they split into words (any[i]), with a joining one
  // among them (joined[i])?
  const any = new Array<boolean>(c.length + 1).fill(false);
  const joined = new Array<boolean>(c.length + 1).fill(false);
  any[0] = true;
  for (let i = 1; i <= c.length; i++)
    for (let j = 0; j < i; j++) {
      if (j === 0 && i === c.length) continue;
      const word = c.slice(j, i).join("");
      if (!words.has(word)) continue;
      if (any[j]) any[i] = true;
      if (joined[j] || (any[j] && joining.has(word))) joined[i] = true;
    }
  return joined[c.length]!;
}

function writeData(name: string, data: unknown) {
  const text = JSON.stringify(data) + "\n";
  writeFileSync(join(dataDir, name), text);
  const kb = (bytes: number) => `${Math.round(bytes / 1024)} KB`;
  console.log(
    `Wrote data/${name}: ${kb(Buffer.byteLength(text))}, ${kb(gzipSync(text).length)} gzipped`,
  );
}

async function main() {
  if (args["only-forms"]) return writeForms(await glyphs());
  if (args["only-sight"]) return writeSight(await glyphs());
  if (args["only-glossary"]) {
    const { curated } = await corpusLines();
    const words = new Set(
      builtData()
        .words.split("\n")
        .map((line) => line.split("\t")[0]!),
    );
    return writeGlossary(countLines(curated, words).times);
  }
  if (args["only-variants"]) return writeAcceptedForms();
  if (args["only-collocations"]) return writeCollocations(await corpusLines());
  const conventions = readConventions(args.readme, args.rules);
  const corpus = await corpusLines();
  writeData("particles.json", {
    ...conventions.chart,
    counts: countEndings(corpus.curated, conventions.chart),
  });
  if (args["only-particles"]) return;

  const entries = readWordsHk(args.wordshk);
  const rimeChars = readRime(await rimeFile("jyut6ping3.chars.dict.yaml"));
  const rimeWords = [
    ...readRime(await rimeFile("jyut6ping3.words.dict.yaml")),
    ...readRime(await rimeFile("jyut6ping3.lettered.dict.yaml")),
  ];
  const unihan = readUnihan(await download(UNIHAN_URL, "Unihan.zip", UNIHAN_SHA256));
  await download(DECOMP_URL, "cjk-decomp.txt", DECOMP_SHA256);

  const glyph = await glyphs();

  // Character variants: pairs that words.hk gives as a word and its other form, differing
  // in one character, in several words (説 and 說 differ in 62 words), and that Unihan
  // links or that look alike. A character joins one group at most, the commonest pair
  // first, so a chain of pairs (鍊 錬, 錬 煉) does not join characters words.hk keeps apart.
  const pairCounts = new Map<string, number>();
  for (const e of entries)
    for (const alt of e.alts) {
      const a = chars(e.term);
      const b = chars(alt);
      if (a.length !== b.length) continue;
      const diff = a.flatMap((ch, i) => (ch === b[i] ? [] : [ch + b[i]]));
      if (diff.length === 1) pairCounts.set(diff[0]!, (pairCounts.get(diff[0]!) ?? 0) + 1);
    }
  const groupOf = new Map<string, string>();
  for (const [pair, count] of [...pairCounts].sort((x, y) => y[1] - x[1])) {
    const [a, b] = chars(pair) as [string, string];
    if (count < MIN_VARIANT_WORDS || groupOf.has(a) || groupOf.has(b)) continue;
    const linked = unihan.variants.get(a)?.includes(b) || unihan.variants.get(b)?.includes(a);
    if (!linked && glyph.cost(a, b) > VARIANT_LOOKS) {
      console.log(`  Not variants: ${pair} (${count} words, look ${glyph.cost(a, b)} unlike)`);
      continue;
    }
    groupOf.set(a, pair);
    groupOf.set(b, pair);
  }
  const characterVariants = [...new Set(groupOf.values())];
  const fold = (text: string) =>
    chars(text)
      .map((ch) => chars(groupOf.get(ch) ?? ch)[0])
      .join("");
  console.log(`Character variants: ${characterVariants.join(" ")}`);

  // Words with their readings: words.hk's first, then rime-cantonese's.
  const readings = new Map<string, string[]>();
  const tags = new Map<string, string[]>();
  const variants: string[][] = [];
  for (const e of entries) {
    const forms = [...new Set([e.term, ...e.alts])].filter(usable);
    for (const form of forms) {
      for (const r of e.readings) push(readings, form, r);
      if (!e.readings.length && !readings.has(form)) readings.set(form, []);
      for (const tag of e.tags) push(tags, tag, form);
    }
    if (new Set(forms.map(fold)).size > 1) variants.push(forms);
  }
  const fromWordsHk = readings.size;
  for (const [term, reading] of rimeWords) if (usable(term)) push(readings, term, reading);
  // rime-cantonese also lists phrases for typing, such as 我哋而家 (我哋 + 而家) and 想我好
  // (想 + 我 + 好). One is a phrase, not a word, when it splits wholly into dictionary
  // words, one of which only joins others, by words.hk's parts of speech: a pronoun,
  // particle, adverb, conjunction or preposition, or a verb of one character that is not
  // also a noun (去, but not 局). Words of two characters (如果, 頭先) and compounds
  // (電腦室, 管理局) stay.
  const joining = new Set(
    ["pronoun", "particle", "adverb", "conjunction", "preposition"].flatMap(
      (tag) => tags.get(tag) ?? [],
    ),
  );
  const naming = new Set(["noun", "measure", "adjective"].flatMap((tag) => tags.get(tag) ?? []));
  for (const verb of tags.get("verb") ?? [])
    if (chars(verb).length === 1 && !naming.has(verb)) joining.add(verb);
  // Any character with a reading counts as a word here.
  const isWord = new Set([...readings.keys(), ...rimeChars.map(([ch]) => ch)]);
  // Idioms are made of such words too (隨叫隨到), so longer entries need a pronoun or particle.
  const joiningLonger = new Set(["pronoun", "particle"].flatMap((tag) => tags.get(tag) ?? []));
  const fromRime = [...readings.keys()].slice(fromWordsHk);
  const phrases = fromRime.filter((term) => {
    const c = chars(term);
    return c.length === 3
      ? splitsIntoWords(c, isWord, joining)
      : c.length > 3 && splitsIntoWords(c, isWord, joiningLonger);
  });
  for (const term of phrases) readings.delete(term);
  console.log(
    `Words: ${fromWordsHk} from words.hk, ${fromRime.length - phrases.length} more from rime (${phrases.length} phrases left out, such as ${phrases.filter((_, i) => i % 997 === 0).join(" ")})`,
  );

  // Count the corpus with these words.
  const rejected = new Set([...conventions.choices.values()].flatMap((forms) => [...forms]));
  const { counts, times, anywhere } = countCorpus(corpus, new Set(readings.keys()), rejected);

  // The particles CantoCaptions writes with a character for each tone (啦 laa1, 喇 laa3)
  // are one character written loosely, wherever it stands (嘅 in 嘅嘢 too): a swap is no
  // typo unless a standard tells them apart. Characters words.hk gives other uses are left
  // out (下 "down", 呢 "this"), since a swap there changes the word, and so are the rarest
  // (咓, 嚹), which nobody writes by mistake.
  const otherUses = new Set(
    ["noun", "verb", "measure", "pronoun"].flatMap((tag) =>
      entries.filter((e) => e.tags.has(tag)).flatMap((e) => [e.term, ...e.alts]),
    ),
  );
  const particles = conventions.particles
    .map((row) =>
      row.filter(
        (ch) => !otherUses.has(ch) && !groupOf.has(ch) && anywhere(ch) >= MIN_PARTICLE_COUNT,
      ),
    )
    .filter((row) => row.length > 1);
  characterVariants.push(...particles.map((row) => row.join("")), ...LOOSE_PAIRS);
  console.log(`Particles that differ in tone: ${particles.map((row) => row.join("")).join(" ")}`);
  // Characters' readings: their own entries in words.hk and rime-cantonese, or Unihan's,
  // with the reading the corpus uses most first.
  const used = new Map<string, number>();
  for (const [term, list] of readings) {
    const count = counts.get(term) ?? 0;
    const syllables = list[0]?.split(" ");
    const c = chars(term);
    // A character by itself does not say which of its readings was meant.
    if (c.length === 1 || !count || syllables?.length !== c.length) continue;
    c.forEach((ch, i) => used.set(ch + syllables[i], (used.get(ch + syllables[i]) ?? 0) + count));
  }
  const rimeWeight = new Map<string, number>();
  const charReadings = new Map<string, string[]>();
  for (const [ch, reading, weight] of rimeChars) {
    if (chars(ch).length !== 1) continue;
    rimeWeight.set(ch + reading, weight);
    push(charReadings, ch, reading);
  }
  const allChars = new Set([...readings.keys()].flatMap(chars).filter(isHan));
  for (const word of counts.keys()) if (chars(word).length === 1) allChars.add(word);
  const charData = new Map<string, string[]>();
  for (const ch of allChars) {
    const own = [...(readings.get(ch) ?? []), ...(charReadings.get(ch) ?? [])];
    const list = [...new Set(own.length ? own : (unihan.cantonese.get(ch) ?? []))];
    const score = (r: string) => used.get(ch + r) ?? 0;
    list.sort(
      (a, b) =>
        score(b) - score(a) || (rimeWeight.get(ch + b) ?? 0) - (rimeWeight.get(ch + a) ?? 0),
    );
    charData.set(ch, list);
  }

  // The other forms words.hk takes for a word are words as well, read like it.
  const accepted = acceptedForms(entries, conventions, (ch) => charData.get(ch) ?? []);
  for (const form of accepted.flat()) if (!readings.has(form)) readings.set(form, []);

  // The dictionary file. A word's readings are left out when they are just its
  // characters' first readings, which most are.
  const main = (term: string) =>
    chars(term)
      .map((ch) => charData.get(ch)?.[0] ?? "?")
      .join(" ");
  const wordLines: string[] = [];
  for (const [term, list] of readings) {
    if (chars(term).length === 1 && isHan(term)) continue;
    const count = counts.get(term) ?? "";
    const own = list.length === 1 && list[0] === main(term) ? [] : list;
    wordLines.push([term, count, ...own].join("\t"));
  }
  // Single characters: words.hk's single-character entries, and characters seen in the
  // corpus, are words; the rest only give readings for the words they are in.
  const headwords = new Set(entries.map((e) => e.term));
  const charLines: string[] = [];
  for (const [ch, list] of charData) {
    const word = headwords.has(ch) || counts.has(ch);
    charLines.push([ch, counts.get(ch) || "", word ? "w" : "", ...list].join("\t"));
  }
  writeData("lexicon.json", {
    words: wordLines.join("\n"),
    chars: charLines.join("\n"),
    tags: Object.fromEntries([...tags].map(([tag, list]) => [tag, list.join("\n")])),
    variants: [...new Set([...variants, ...accepted].map((forms) => forms.join("\n")))],
    characterVariants,
  });

  await writeForms(glyph);
  writeCollocations(corpus);
  writeGlossary(times);

  // The CantoCaptions standard: a variant group of whole words for each choice (而家 and 宜家,
  // 畀 and 俾), with the selected form preferred. The Hong Kong variants are not preferred, nor
  // is any other character whose two forms the dictionary takes for one (説 and 說): they
  // map one to one, so either form is accepted.
  const prefer = new Set<string>();
  const standardVariants: string[][] = [];
  for (const [selected, others] of conventions.choices) {
    const group = groupOf.get(selected);
    const words = [...others].filter((other) => !group || groupOf.get(other) !== group);
    if (!words.length) continue;
    if (!conventions.hongKong.has(selected)) prefer.add(selected);
    standardVariants.push([selected, ...words]);
  }
  writeData("standards.json", {
    prefer: [...prefer],
    variants: standardVariants,
    distinguish: particles,
  });

  // Telling characters: those written only in one script.
  const known = new Set(charData.keys());
  const hant = [...known].filter((ch) => unihan.simplified.get(ch)?.every((s) => s !== ch));
  const hans = [...unihan.traditional]
    .filter(([ch, trad]) => trad.every((t) => t !== ch) && trad.some((t) => known.has(t)))
    .map(([ch]) => ch);
  // Simplified characters that stand for several Traditional ones the dictionary knows, such
  // as 系 for 係, 系 and 繫. A Simplified character that is also a Traditional one is one of
  // its own forms.
  const choices = [...unihan.traditional].flatMap(([ch, trad]) => {
    const forms = [...new Set([...(known.has(ch) ? [ch] : []), ...trad])].filter((t) =>
      known.has(t),
    );
    return forms.length > 1 ? [ch + forms.join("")] : [];
  });
  writeData("scripts.json", {
    hant: hant.join(""),
    hans: hans.join(""),
    choices: choices.join("\n"),
  });

  if (!args["skip-sight"]) await writeSight(glyph);
}

/**
 * Characters for one word in two tones that everyday writing does not tell apart, as with the
 * particles: 噉 gam2 (like this) and 咁 gam3 (so), which most people both write 咁.
 */
const LOOSE_PAIRS = ["噉咁"];

/** The fewest times a particle must appear in the corpus to join its row's group. */
const MIN_PARTICLE_COUNT = 50;

/** The fewest times a character must appear in the corpus to list its Simplified form. */
const MIN_FORM_COUNT = 8;

/** The fewest times a word must be said to know how it is used. */
const MIN_SAID = 20;
/** The fewest times two words must stand side by side, and in how many shows, to be listed. */
const MIN_PAIR_COUNT = 5;
const MIN_PAIR_SHOWS = 3;
/** Small words are said at least this often, in this share of the shows. */
const SMALL_WORD = { count: 400, shows: 0.8 };
/** How many of the commonest words to compare the company of two words by. */
const COMPANY = 500;
/** How alike two words must be used, at least, and how many to list for each. */
const MIN_ALIKE = 0.25;
const MOST_ALIKE = 8;

/** The fewest words.hk words a character pair must differ in to count as variants. */
const MIN_VARIANT_WORDS = 3;
/**
 * How unlike, at most, two characters may look to count as variants without Unihan's word.
 * Unrelated characters cost 1; real variants can differ in a part (拋 抛 cost 0.61).
 */
const VARIANT_LOOKS = 0.75;

await main();
