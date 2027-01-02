/**
 * The CantoCaptions conventions, read from the project's README (its tables of particles,
 * character variants, pronouns and other required forms) and from the dataset's rules
 * (rules/standardization.toml in cantocaptions-dataset). build-data.ts turns them into the
 * CantoCaptions standard, and adds the particle grid to the dictionary.
 */
import { readFileSync } from "node:fs";
import { chars, isHan, type Particle, type ParticleChart } from "@typo-hero/core";
import { parse as parseToml } from "smol-toml";

export interface Conventions {
  /** The rows of the particle grid: one syllable's characters, one for each tone used. */
  particles: string[][];
  /** The same grid with its readings, and the compounds made of it, for the standard. */
  chart: ParticleChart;
  /** Each form the conventions select, with the forms they write it instead of. */
  choices: Map<string, Set<string>>;
  /**
   * The selected Hong Kong variants (揾, not 搵). The README says they map one to one, so find
   * and replace puts them right, and they are no mistake for a reader to catch.
   */
  hongKong: Set<string>;
  /**
   * Whether the conventions choose between two characters, also where the choice needs grammar (搞 and
   * 攪, 噉 and 咁). Writing one for the other is then a mistake.
   */
  tellsApart(one: string, other: string): boolean;
}

/** The rows of the markdown table under a heading, as trimmed cells, without the header. */
function table(markdown: string, heading: string): string[][] {
  const lines = markdown.split(/\r?\n/);
  const at = lines.findIndex((line) => line.startsWith("#") && line.includes(heading));
  if (at < 0) throw new Error(`The CantoCaptions README has no "${heading}" table.`);
  const rows: string[][] = [];
  for (const line of lines.slice(at + 1)) {
    if (line.startsWith("#")) break;
    if (!line.trim().startsWith("|")) continue;
    rows.push(
      line
        .trim()
        .replace(/^\||\|$/g, "")
        .split("|")
        .map((cell) => cell.trim()),
    );
  }
  return rows.slice(2); // the header and the line under it
}

const hanOf = (text: string) => chars(text).filter(isHan);
const formsIn = (cell: string) =>
  cell
    .split("、")
    .map((f) => f.trim())
    .filter(Boolean);

/**
 * The question word 咩 ("what") is written like the particle, so 做咩啊 looks as if it ends in
 * two particles. The particle always comes last, and in a question, which tells most of them
 * apart: 860 of the 944 in the subtitles come before a question mark. A few questions still end
 * in the word, nearly all of them after 做 (do), 啲 (some) or 有 (have). The README's tables do
 * not say so.
 */
const WORDS_TOO: Record<string, Pick<Particle, "alwaysLast" | "asks" | "notAfter">> = {
  咩: { alwaysLast: true, asks: true, notAfter: ["做", "啲", "有"] },
};

/**
 * Compounds whose first particle may be written 㗎 or 嘅. They sound the same (ga3) and mean the
 * same, so nobody has to tell them apart. The README's table says which one to write.
 */
const EITHER_WAY = [
  ["㗎呢", "嘅呢"],
  ["㗎啫", "嘅啫"],
  ["㗎唧", "嘅唧"],
  ["㗎喎", "嘅喎"],
];

/**
 * Endings that count as the same when nothing follows. Three pairs differ only by a clipped end,
 * which nobody can be sure to hear: laa3 and laak3, gaa3 and gaak3, aa3 and aak3. aa2 and aa3 haa2
 * are used for each other. The README's table writes them all, so a line keeps the one it has. No
 * others belong here: a tone, or 啫 and 唧, can be told apart.
 */
const ALIKE_AT_END = [
  ["喇", "嘞"],
  ["㗎", "𠺝"],
  ["啊", "𡅅"],
  ["嗄", "啊吓"],
];

/** How the pitch of each Jyutping tone moves, in Chao's tone numbers: 5 is high, 1 is low. */
const CONTOURS = {
  "1": [5, 5],
  "2": [2, 5],
  "3": [3, 3],
  "4": [2, 1],
  "5": [2, 3],
  "6": [2, 2],
};

/**
 * How else a syllable of the grid may be typed. The README's own compounds write a short a for
 * a syllable that ends in aa (ga3 for gaa3), and many speakers do not tell l from n.
 */
function typedAs(syllable: string): string[] {
  const short = syllable.replace(/aa$/, "a");
  const all = [syllable, short].flatMap((s) => [s, s.replace(/^l/, "n")]);
  return [...new Set(all)].filter((s) => s !== syllable);
}

/** The particle chart: the grid with its readings, and the compounds made only of it. */
function readChart(readme: string): ParticleChart {
  const grid = table(readme, "Simple Sentence-final Particles").flatMap(([syllable, ...tones]) =>
    tones.flatMap((cell, i) =>
      hanOf(cell).map((text) => ({ text, syllable: syllable!, tone: String(i + 1) })),
    ),
  );
  const inGrid = new Set(grid.map((p) => p.text));
  const compounds = table(readme, "Compound Sentence-final Particles")
    .map(([reading, text]) => ({ text: text!, readings: reading!.split(" ") }))
    .filter(({ text }) => chars(text).every((ch) => inGrid.has(ch)));
  // A character the README also lists as an affix (下 in 睇下) is a particle only in a compound.
  const affixes = new Set(table(readme, "Affixes").map(([, text]) => text));

  const particles = grid.map(({ text, syllable, tone }) => {
    const also = new Set(typedAs(syllable).map((s) => s + tone));
    // A compound may read a particle its own way: 嘅 is ga3 in 嘅呢.
    for (const c of compounds)
      chars(c.text).forEach((ch, i) => {
        if (ch === text && c.readings[i] !== syllable + tone) also.add(c.readings[i]!);
      });
    return {
      text,
      syllable,
      tone,
      ...(also.size && { also: [...also] }),
      ...(affixes.has(text) && { onlyInCompounds: true }),
      ...WORDS_TOO[text],
    };
  });
  const respell = EITHER_WAY.flatMap((forms) => {
    const ours = forms.filter((form) => compounds.some((c) => c.text === form));
    if (ours.length !== 1) throw new Error(`The README should list one of ${forms.join(", ")}.`);
    return forms.filter((form) => form !== ours[0]).map((form) => [form, ours[0]!]);
  });
  return {
    particles,
    compounds: compounds.map((c) => c.text),
    contours: CONTOURS,
    respell: Object.fromEntries(respell),
    alikeAtEnd: ALIKE_AT_END,
  };
}

export function readConventions(readmeFile: string, rulesFile: string): Conventions {
  const readme = readFileSync(readmeFile, "utf8");
  const choices = new Map<string, Set<string>>();
  const choose = (selected: string, others: Iterable<string>) => {
    const set = choices.get(selected) ?? new Set();
    for (const other of others) if (other !== selected) set.add(other);
    if (set.size) choices.set(selected, set);
  };

  // The grid of simple sentence-final particles: a row for each syllable, a column a tone.
  const particles = table(readme, "Simple Sentence-final Particles")
    .map(([, ...tones]) => tones.flatMap(hanOf))
    .filter((row) => row.length > 1);

  const hongKong = new Set<string>();
  for (const [selected, others] of table(readme, "Character Variants"))
    if (selected && others) {
      choose(selected, formsIn(others));
      hongKong.add(selected);
    }

  // Pronouns: the notes name the forms not used ("variants like 渠 are not used").
  for (const [, selected, notes] of table(readme, "Pronouns｜代名詞"))
    if (selected && notes) choose(selected, hanOf(notes));

  // Other required forms. A row with an explanation chooses by meaning (督 for 監督, 篤 for
  // 篤定), and a form another row selects is chosen by reading (着 zoek6, 著 zyu3): both need
  // grammar a list cannot give, so they are left out.
  const required = table(readme, "Other Required CantoCaptions Conventions");
  const selectedHere = new Set(required.map(([selected]) => selected));
  // An affix has one character, whatever else it is often written as (返, not 番).
  const affixes = new Set(table(readme, "Affixes｜詞綴").map(([, character]) => character!));
  const apart = new Set<string>();
  const tellApart = (one: string, other: string) => apart.add(one + other).add(other + one);
  for (const a of particles.flat()) for (const b of particles.flat()) tellApart(a, b);
  for (const [selected, others, , explanation] of required) {
    for (const other of formsIn(others ?? "")) tellApart(selected!, other);
    if (!selected || !others || explanation) continue;
    choose(
      selected,
      formsIn(others).filter((f) => !selectedHere.has(f)),
    );
  }

  // The dataset's rules: compound particles written loosely (呀嘛 for 吖嘛), and one-to-one
  // forms. Rules marked "heuristic" need grammar, and so are left out.
  const rules = parseToml(readFileSync(rulesFile, "utf8")) as {
    compounds?: { standard: string; loose: string[] }[];
    variants?: { standard: string; nonstandard: string; confidence?: string }[];
  };
  for (const { standard, loose } of rules.compounds ?? []) choose(standard, loose);
  for (const { standard, nonstandard, confidence } of rules.variants ?? [])
    if (confidence !== "heuristic") choose(standard, [nonstandard]);

  // Two forms that count as the same are never each other's mistake.
  const chart = readChart(readme);
  for (const [form, ours] of Object.entries(chart.respell ?? {})) {
    choices.get(ours)?.delete(form);
    choices.get(form)?.delete(ours);
  }

  // A form one convention selects is never another's mistake.
  for (const [selected, others] of choices) {
    for (const other of others) if (choices.has(other)) others.delete(other);
    if (!others.size) choices.delete(selected);
  }
  return {
    particles,
    chart,
    choices,
    hongKong,
    tellsApart: (one, other) => affixes.has(one) || affixes.has(other) || apart.has(one + other),
  };
}
