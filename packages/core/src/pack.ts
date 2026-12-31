/**
 * Defining the three layers of a language pack (language, standards and game pack) and the
 * measures a language provides. Each `define` function checks its input and returns it
 * unchanged, so mistakes are reported straight away, in plain words.
 */
import { FRUITS } from "./api/fruit";
import type { GamePack, Rule } from "./api/game-pack";
import type { Language } from "./api/language";
import type { Measure } from "./api/measure";
import type { Standard } from "./api/standard";
import { defineFactor } from "./factors";
import { particlesProblem } from "./particles";
import { scriptPattern } from "./reading";
import { DefinitionError, defineRule, partsProblem } from "./rules";
import { API_VERSION } from "./version";

const failer =
  (what: string, id: unknown) =>
  (message: string): never => {
    throw new DefinitionError(`${what} "${typeof id === "string" && id ? id : "?"}": ${message}`);
  };

const checkVersion = (fail: (m: string) => never, version: unknown) => {
  if (version !== API_VERSION)
    fail(`was written for interface version ${version}, but this app uses ${API_VERSION}.`);
};

const isText = (x: unknown): x is string => typeof x === "string" && x.length > 0;

/** Check a language and return it unchanged. */
export function defineLanguage(language: Language): Language {
  const fail = failer("Language", language?.id);
  checkVersion(fail, language.apiVersion);
  if (!isText(language.id)) fail(`needs an "id", such as "english".`);
  if (!isText(language.name)) fail(`needs a "name", such as "English".`);
  if (!isText(language.code)) fail(`needs a language "code", such as "en".`);
  for (const key of ["segment", "loadLexicon", "loadMeasures", "loadScripts"] as const)
    if (language[key] != null && typeof language[key] !== "function")
      fail(`"${key}" must be a function.`);
  for (const key of ["clauseBreaks", "sentenceBreaks", "joiners"] as const)
    if (language[key] != null && !(language[key] instanceof RegExp))
      fail(`"${key}" must be a regular expression, such as /[\\p{P}\\n]/u.`);
  if (language.wordBreaks != null && !["spaces", "segmenter"].includes(language.wordBreaks))
    fail(`"wordBreaks" must be "spaces" or "segmenter".`);
  if (language.script != null && typeof language.script !== "string")
    fail(`"script" must be the id of the dictionary's script, such as "hant".`);
  return language;
}

/** Check a measure and return it unchanged. */
export function defineMeasure<Form>(measure: Measure<Form>): Measure<Form> {
  const fail = failer("Measure", measure?.id);
  if (!isText(measure.id)) fail(`needs an "id", such as "cmu-phonemes".`);
  if (!isText(measure.role)) fail(`needs a "role", such as "sound".`);
  if (!isText(measure.about)) fail(`needs an "about" sentence that says what it measures.`);
  if (typeof measure.encode !== "function") fail(`"encode" must be a function.`);
  if (typeof measure.compare !== "function") fail(`"compare" must be a function.`);
  return measure;
}

/** Check a standard and return it unchanged. */
export function defineStandard(standard: Standard): Standard {
  const fail = failer("Standard", standard?.id);
  checkVersion(fail, standard.apiVersion);
  if (!isText(standard.id)) fail(`needs an "id", such as "english-us".`);
  if (!isText(standard.name)) fail(`needs a "name", such as "American spelling".`);
  if (!isText(standard.language)) fail(`needs the "language" id it applies to, such as "english".`);
  if (!isText(standard.about)) fail(`needs an "about" sentence for players choosing it.`);
  if (standard.prefer != null && !Array.isArray(standard.prefer))
    fail(`"prefer" must be a list of forms.`);
  for (const key of ["accept", "distinguish", "variants"] as const)
    if (standard[key] != null && !standard[key].every((g) => Array.isArray(g) && g.length > 1))
      fail(`"${key}" must be a list of groups, each with two or more forms.`);
  if (
    standard.scripts != null &&
    !(Array.isArray(standard.scripts) && standard.scripts.every(isText))
  )
    fail(`"scripts" must be a list of script ids, such as ["hant"].`);
  if (standard.byDefault != null && typeof standard.byDefault !== "boolean")
    fail(`"byDefault" must be true or false.`);
  const chart = particlesProblem(standard.particles);
  if (chart) fail(`"particles" ${chart}`);
  for (const key of ["normalize", "load"] as const)
    if (standard[key] != null && typeof standard[key] !== "function")
      fail(`"${key}" must be a function.`);
  return standard;
}

/** Check a game pack and return it unchanged. */
export function defineGamePack(pack: GamePack): GamePack {
  const fail = failer("Game pack", pack?.id);
  checkVersion(fail, pack.apiVersion);
  if (!isText(pack.id)) fail(`needs an "id", such as "english".`);
  if (!isText(pack.name)) fail(`needs a "name", such as "English".`);
  if (!pack.language || typeof pack.language !== "object")
    fail(`needs a "language", made with defineLanguage.`);
  defineLanguage(pack.language);
  if (!Array.isArray(pack.kinds) || !pack.kinds.length) fail(`needs at least one kind of typo.`);
  if (!Array.isArray(pack.rules) || !pack.rules.length) fail(`needs at least one rule.`);
  if (pack.needs != null && !(Array.isArray(pack.needs) && pack.needs.every(isText)))
    fail(`"needs" must be a list of measure ids or roles, such as ["sound"].`);
  const kindIds = new Set(pack.kinds.map((k) => k?.id));
  if (pack.fruits != null) {
    const { fruits } = pack;
    const known = Array.isArray(fruits) && fruits.every((fruit) => FRUITS.includes(fruit));
    if (!known || new Set(fruits).size !== 5)
      fail(`"fruits" must be five different fruits, easiest first, from: ${FRUITS.join(", ")}.`);
  }
  if (pack.levelMix != null) {
    const mix = pack.levelMix;
    if (!Array.isArray(mix) || mix.length !== 5)
      fail(`"levelMix" must be five mixes, one per level, easiest first.`);
    mix.forEach((level, i) => {
      const at = `"levelMix" level ${i + 1}`;
      if (!level || typeof level !== "object" || Array.isArray(level))
        fail(`${at} must map kind ids to percentages, such as { spelling: 60, dropped: 40 }.`);
      for (const [id, share] of Object.entries(level)) {
        if (!kindIds.has(id)) fail(`${at} names the kind "${id}", which the pack does not list.`);
        if (!(typeof share === "number" && Number.isFinite(share) && share >= 0 && share <= 100))
          fail(`${at}: the share for "${id}" must be a percentage from 0 to 100.`);
      }
      if (!Object.values(level).some((share) => share > 0))
        fail(`${at} gives every kind no share, so nothing could be planted.`);
    });
  }
  for (const kind of pack.kinds) {
    if (!isText(kind?.id) || !isText(kind.label))
      fail(
        `each kind needs an "id" and a "label", such as { id: "spelling", label: "Spelling slips" }.`,
      );
    const problem = partsProblem(kind.difficulty);
    if (problem) fail(`kind "${kind.id}": ${problem}`);
  }
  if (pack.reading != null) {
    const r = pack.reading;
    const { unit = "letters", most = 3.5, minPause = 1, maxPause = 6 } = r;
    const positive = (x: unknown) => typeof x === "number" && Number.isFinite(x) && x > 0;
    if (unit !== "letters" && unit !== "words")
      fail(`"reading.unit" must be "letters" or "words".`);
    if (!positive(r.easy) || !positive(r.hard) || r.hard <= r.easy)
      fail(`"reading.easy" and "reading.hard" must be speeds above 0, with "hard" the faster.`);
    if (!positive(most) || most > 4) fail(`"reading.most" must be a number above 0, at most 4.`);
    for (const key of ["typoShare", "levelShare"] as const)
      if (r[key] != null && !(r[key] >= 0 && r[key] <= 1))
        fail(`"reading.${key}" must be a share from 0 to 1.`);
    if (!Number.isFinite(maxPause) || maxPause < 0 || maxPause > 10)
      fail(`"reading.maxPause" must be from 0 to 10 seconds.`);
    if (!Number.isFinite(minPause) || minPause < 0 || minPause > 10)
      fail(`"reading.minPause" must be from 0 to 10 seconds.`);
    if (r.weights != null) {
      if (typeof r.weights !== "object") fail(`"reading.weights" must map scripts to numbers.`);
      for (const [script, weight] of Object.entries(r.weights)) {
        if (script !== "other" && !scriptPattern(script))
          fail(
            `"reading.weights" names "${script}", which is not a Unicode script, such as "Han".`,
          );
        if (!(Number.isFinite(weight) && weight >= 0 && weight <= 10))
          fail(`"reading.weights.${script}" must be a number from 0 to 10.`);
      }
    }
  }
  if (pack.material != null) {
    const { rareFrom = 0.1, ...ranges } = pack.material;
    if (!(rareFrom > 0 && rareFrom <= 1))
      fail(`"material.rareFrom" must be a rarity above 0, at most 1.`);
    for (const [key, range] of Object.entries(ranges)) {
      const [easy = NaN, hard = NaN] = Array.isArray(range) ? range : [];
      if (!(range?.length === 2 && easy >= 0 && hard <= 1 && easy < hard))
        fail(`"material.${key}" must be two shares from 0 to 1, easy first, such as [0.6, 0.76].`);
    }
  }
  if (pack.density != null) {
    for (const [key, value] of Object.entries(pack.density))
      if (!(Number.isFinite(value) && value > 0))
        fail(`"density.${key}" must be a number above 0.`);
  }
  if (pack.segments != null) {
    const { sizes, ratings, crowd, typos, length, ...numbers } = pack.segments;
    if (sizes != null && !(Array.isArray(sizes) && sizes.length && sizes.every((x) => x > 0)))
      fail(`"segments.sizes" must be a list of sizes above 0, such as [1.2, 1.5, 1.8].`);
    for (const [key, range] of Object.entries({ ratings, crowd, typos, length })) {
      if (range == null) continue;
      const [easy = NaN, hard = NaN] = Array.isArray(range) ? range : [];
      if (!(range.length === 2 && easy >= 0 && hard >= easy && Number.isFinite(hard)))
        fail(`"segments.${key}" must be two numbers, easy first, such as [1, 5].`);
      if ((key === "typos" || key === "length") && easy === hard)
        fail(`"segments.${key}" must end above where it starts.`);
    }
    for (const [key, value] of Object.entries(numbers))
      if (!(Number.isFinite(value) && value >= 0))
        fail(`"segments.${key}" must be a number, 0 or more.`);
    for (const key of ["aim", "mostTypos"] as const)
      if (numbers[key] === 0) fail(`"segments.${key}" must be a number above 0.`);
    for (const key of ["nameShare", "relief"] as const)
      if ((numbers[key] ?? 0) > 1) fail(`"segments.${key}" must be a share from 0 to 1.`);
    if (numbers.relief === 1) fail(`"segments.relief" must be below 1, or nothing would be left.`);
  }
  if (pack.adjust != null) {
    const problem = Array.isArray(pack.adjust) ? partsProblem(pack.adjust) : "must be a list.";
    if (problem) fail(`"adjust" ${problem}`);
  }
  if (pack.severalKinds != null && !(Number.isFinite(pack.severalKinds) && pack.severalKinds >= 0))
    fail(`"severalKinds" must be a number, 0 or more.`);
  if (pack.factors != null) {
    if (!Array.isArray(pack.factors)) fail(`"factors" must be a list of factors.`);
    for (const factor of pack.factors) defineFactor(factor);
  }
  const kinds = new Set(pack.kinds.map((k) => k.id));
  const ids = new Set<string>();
  for (const rule of pack.rules) {
    defineRule(rule);
    if (ids.has(rule.id)) fail(`has two rules with the id "${rule.id}".`);
    ids.add(rule.id);
    if (!kinds.has(rule.kind))
      fail(`rule "${rule.id}" uses the kind "${rule.kind}", which the pack does not list.`);
  }
  return pack;
}

/** Find a rule in a game pack by its id. */
export const ruleById = (pack: GamePack, id: string): Rule | undefined =>
  pack.rules.find((r) => r.id === id);
