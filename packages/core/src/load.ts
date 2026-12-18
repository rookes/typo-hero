/**
 * Loading a language pack's layers for play: the language's dictionary and measures, and
 * the chosen standard. Each is loaded once and shared.
 */
import type { GamePack } from "./api/game-pack";
import type { Language, Segmenter } from "./api/language";
import type { Measure, Measures } from "./api/measure";
import type { Standard, StandardRules, StandardView } from "./api/standard";
import { createLexicon, type Lexicon } from "./lexicon";
import { consoleWarn, createMeasures, rarityMeasure, spellingMeasure, type Warn } from "./measures";
import { segmentWords } from "./parse";
import { standardRules, standardView } from "./standards";

/** A language with its dictionary and measures loaded. */
export interface LoadedLanguage {
  language: Language;
  lexicon: Lexicon;
  measures: Measures;
  segment: Segmenter;
}

/** Everything rules need from the pack's layers, ready to use. */
export interface PackSetup extends LoadedLanguage {
  pack: GamePack;
  standard: StandardView;
}

export interface LoadOptions {
  /** The standard to play by; none by default. */
  standard?: Standard | null;
  /** Where to report problems that do not stop play. Default: the console. */
  warn?: Warn;
}

/** The language's word splitter, or the built-in one for its code. */
export const segmenterFor = (language: Pick<Language, "segment" | "code">): Segmenter =>
  language.segment ?? ((text) => segmentWords(text, language.code));

/** Every word in a dictionary. */
function* dictionaryWords(lexicon: Lexicon): Iterable<string> {
  for (const [word] of lexicon.words()) yield word;
}

const languages = new WeakMap<Language, Promise<LoadedLanguage>>();

/**
 * Load a language's dictionary and measures, once. A language without a dictionary gets an
 * empty one. Warnings go to the first caller's `warn`.
 */
export function loadLanguage(
  language: Language,
  warn: Warn = consoleWarn,
): Promise<LoadedLanguage> {
  let found = languages.get(language);
  if (!found) {
    found = (async () => {
      const lexicon = language.loadLexicon ? await language.loadLexicon() : createLexicon();
      const segment = segmenterFor(language);
      const own = language.loadMeasures ? await language.loadMeasures(lexicon) : [];
      const measures = createMeasures(own, [rarityMeasure(lexicon, segment), spellingMeasure], {
        warn,
        language: language.name,
        words: () => dictionaryWords(lexicon),
      });
      return { language, lexicon, measures, segment };
    })();
    languages.set(language, found);
  }
  return found;
}

/** The measures a game pack needs that its language lacks. */
export const missingNeeds = (pack: GamePack, measures: Measures): string[] =>
  (pack.needs ?? []).filter((name) => !measures.has(name));

const views = new WeakMap<LoadedLanguage, Map<Standard | null, Promise<StandardView>>>();

/** A standard ready to judge lines in a language, loaded once. */
export function loadStandard(
  loaded: LoadedLanguage,
  standard: Standard | null = null,
): Promise<StandardView> {
  let byStandard = views.get(loaded);
  if (!byStandard) views.set(loaded, (byStandard = new Map()));
  let found = byStandard.get(standard);
  if (!found) {
    found = standardRules(standard).then((rules) =>
      standardView(standard?.id ?? null, rules, loaded.lexicon, loaded.segment),
    );
    byStandard.set(standard, found);
  }
  return found;
}

/**
 * Load everything a game pack needs to plant typos. Measures the pack needs but its language
 * lacks are reported through `warn`; edit distance stands in for them.
 */
export async function loadPack(pack: GamePack, options: LoadOptions = {}): Promise<PackSetup> {
  const warn = options.warn ?? consoleWarn;
  const standard = options.standard ?? null;
  if (standard && standard.language !== pack.language.id)
    warn(`The standard "${standard.id}" is for ${standard.language}, not ${pack.language.id}.`);
  const loaded = await loadLanguage(pack.language, warn);
  for (const name of missingNeeds(pack, loaded.measures))
    warn(
      `The game pack "${pack.id}" needs a "${name}" measure, but ${pack.language.name} has none; edit distance is used instead.`,
    );
  return { ...loaded, pack, standard: await loadStandard(loaded, standard) };
}

/**
 * Put a game pack's layers together by hand, with a dictionary already loaded and no
 * waiting. For tests and tools; the app uses `loadPack`.
 */
export function setupPack(
  pack: GamePack,
  lexicon: Lexicon = createLexicon(),
  options: {
    measures?: readonly Measure[];
    standard?: Standard | null;
    rules?: StandardRules;
    warn?: Warn;
  } = {},
): PackSetup {
  const segment = segmenterFor(pack.language);
  const standard = options.standard ?? null;
  const measures = createMeasures(
    options.measures ?? [],
    [rarityMeasure(lexicon, segment), spellingMeasure],
    {
      warn: options.warn ?? consoleWarn,
      language: pack.language.name,
      words: () => dictionaryWords(lexicon),
    },
  );
  const rules = { ...standard, ...options.rules };
  return {
    pack,
    language: pack.language,
    lexicon,
    measures,
    segment,
    standard: standardView(standard?.id ?? null, rules, lexicon, segment),
  };
}
