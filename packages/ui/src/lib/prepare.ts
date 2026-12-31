/**
 * Getting a game ready: what the player chose to play (a library's track, or their own
 * files), turned into a built session and a running game.
 */
import {
  buildLastWord,
  buildSession,
  candidates,
  CLIMB_SCENES,
  createGame,
  createHunt,
  createLastWord,
  createPlanter,
  createProof,
  createRandom,
  createRush,
  markUnitOf,
  DIFFICULTIES,
  findEndings,
  fitScript,
  formatOf,
  loadPack,
  newSeed,
  parseSubtitles,
  prepareTrack,
  rateMaterial,
  respellLine,
  sceneAt,
  sectionsOf,
  standardRules,
  trialSections,
  type ContentLibrary,
  type Cue,
  type Difficulty,
  type Game,
  type GamePack,
  type Hunt,
  type LastWord,
  type MaterialRating,
  type MediaRef,
  type ParticleChart,
  type ParticleHistory,
  type PlannedLine,
  type Proof,
  type Rush,
  type Standard,
  type SubtitleFormat,
  type Track,
  type TrackCues,
  type TrackScene,
  type WordFinder,
} from "@typo-hero/core";
import { m } from "../paraglide/messages.js";
import { app } from "./app";
import type { Day } from "./daily";
import { loadParticles } from "./particles";
import type { Mode } from "./settings";

/** Something to play: one track of media and subtitles. */
export interface Source {
  id: string;
  title: string;
  byline?: string;
  /** The subtitles' language, as a BCP 47 code. */
  language: string;
  media: MediaRef;
  subtitles: () => Promise<string>;
  format?: SubtitleFormat;
  /** Where a line is in the subtitles' own file on the web (see the core's `Track`). */
  subtitleLink?: (seconds: number) => string | null;
  /** The scenes it was cut from, if it lists them (see the core's `Track`). */
  scenes?: readonly TrackScene[];
  /** The names in its subtitles, if it lists them (see the core's `Track`). */
  names?: readonly string[];
  /** How hard its speech is to make out (see the core's `Track`). */
  hardToHear?: number;
  /** Cut to the length of one game, which plays all of it (see the core's `Track`). */
  playWhole?: boolean;
  /** The lines Last Word may ask about, by when each starts (see the core's `Track`). */
  askAt?: readonly number[];
  /** The pack to play it with. Left out, the app's own for its language. */
  pack?: GamePack;
}

/** A title, and a second line if there is one. */
export interface Named {
  title: string;
  byline?: string;
}

/** What is playing at a moment: its scene's own title, where it has one, or the source's. */
export function namedAt(
  { title, byline, scenes }: Pick<Source, "title" | "byline" | "scenes">,
  seconds: number,
): Named {
  const scene = sceneAt(scenes, seconds);
  const named = scene?.title ? { title: scene.title, byline: scene.byline } : { title, byline };
  return { title: named.title, ...(named.byline && { byline: named.byline }) };
}

/** A source's lines, as the core's builders take them. */
const trackOf = (
  { id, scenes, names, hardToHear, playWhole }: Source,
  cues: readonly Cue[],
): TrackCues => ({
  id,
  cues,
  ...(scenes && { scenes }),
  ...(names && { names }),
  ...(hardToHear && { hardToHear }),
  ...(playWhole && { playWhole }),
});

export const trackSource = (library: ContentLibrary, track: Track): Source => ({
  id: track.id,
  title: track.title,
  ...(track.byline && { byline: track.byline }),
  language: library.language,
  media: track.media,
  subtitles: () => track.subtitles(),
  ...(track.subtitleFormat && { format: track.subtitleFormat }),
  ...(track.subtitleLink && { subtitleLink: (seconds) => track.subtitleLink!(seconds) }),
  ...(track.scenes && { scenes: track.scenes }),
  ...(track.names && { names: track.names }),
  ...(track.hardToHear && { hardToHear: track.hardToHear }),
  ...(track.playWhole && { playWhole: track.playWhole }),
  ...(track.askAt && { askAt: track.askAt }),
});

/**
 * The player's own subtitle file, with an audio or video file if they gave one. The files
 * stay on the device: the media is handed to the player as an object URL. Call `release`
 * when done with it.
 */
export function ownSource(
  subtitles: File,
  media: File | null,
  language: string,
): { source: Source; release: () => void } {
  const url = media ? URL.createObjectURL(media) : null;
  const type = media?.type.startsWith("video/") ? "video" : "audio";
  const format = formatOf(subtitles.name);
  return {
    source: {
      id: "own",
      title: subtitles.name.replace(/\.[^.]+$/, ""),
      ...(media && { byline: media.name }),
      language,
      media: url ? { kind: "url", url, type } : { kind: "none" },
      subtitles: () => subtitles.text(),
      ...(format && { format }),
    },
    release: () => url && URL.revokeObjectURL(url),
  };
}

/** The language pack for a language code: an exact match, or the same main language. */
export function packFor(
  language: string,
  list: readonly GamePack[] = app().packs,
): GamePack | null {
  const main = (code: string) => code.toLowerCase().split("-")[0];
  return (
    list.find((p) => p.language.code.toLowerCase() === language.toLowerCase()) ??
    list.find((p) => main(p.language.code) === main(language)) ??
    null
  );
}

/**
 * The languages the title screen offers: the packs with a sample library, in the order
 * the app lists them. With no samples at all, every pack, for the player's own files.
 */
export function languagePacks(
  list: readonly GamePack[] = app().packs,
  libs: readonly ContentLibrary[] = app().libraries,
): GamePack[] {
  const sampled = list.filter((p) => libs.some((l) => packFor(l.language, list) === p));
  return sampled.length ? sampled : [...list];
}

/** The pack for the language the player chose (by id), or the first one offered. */
export const chosenPack = (
  languageId: string | undefined,
  list: readonly GamePack[] = languagePacks(),
): GamePack | null => list.find((p) => p.language.id === languageId) ?? list[0] ?? null;

/** The sample libraries in a pack's language. */
export const librariesFor = (
  pack: GamePack,
  list: readonly GamePack[] = app().packs,
  libs: readonly ContentLibrary[] = app().libraries,
): ContentLibrary[] => libs.filter((l) => packFor(l.language, list) === pack);

/** How many lines to try before the first game. More would save little more. */
const TRIED = 6;
/** The dictionaries whose packs have been tried. */
const tried = new WeakSet<object>();

/**
 * Load a pack and its standard, so a game builds quickly once the player presses Start: the
 * setup screen calls it as the player chooses. Rules look some things up in the whole dictionary
 * the first time they run, so they are tried here, on a few of the pack's own examples. Problems
 * show when the game builds.
 */
export async function warmUp(pack: GamePack, standardId: string | null): Promise<void> {
  const standard = standardsFor(pack).find((s) => s.id === standardId) ?? null;
  try {
    const setup = await loadPack(pack, { standard });
    if (tried.has(setup.lexicon)) return;
    tried.add(setup.lexicon);
    const track = prepareTrack(setup, []);
    const examples = new Set(pack.rules.flatMap((rule) => Object.keys(rule.examples ?? {})));
    for (const text of [...examples].slice(0, TRIED)) {
      // One at a time, so the screen still answers the player.
      await new Promise((resolve) => setTimeout(resolve));
      candidates({ text, start: 0, end: 3 }, track, createRandom(1));
    }
  } catch {
    // The game says what is wrong.
  }
}

/** True when the media has pictures to show: a video, or a video site's player. */
export const showsPicture = (media: MediaRef): boolean =>
  media.kind === "hosted" || (media.kind === "url" && media.type === "video");

/** True when the media can only play with a connection. */
export const needsConnection = (media: MediaRef): boolean => media.kind === "hosted";

/** How long to wait for fonts before playing anyway, in milliseconds. */
const FONT_WAIT = 10_000;

/**
 * Load the fonts the subtitles need before play starts, so no character first shows in a
 * stand-in font while its own loads: a planted typo must not stand out by its shape.
 */
export async function loadFonts(text: string): Promise<void> {
  const fonts = globalThis.document?.fonts;
  if (!fonts || !text) return;
  const family = getComputedStyle(document.documentElement).getPropertyValue("--th-font-subtitle");
  if (!family) return;
  const loaded = Promise.all([
    fonts.load(`1em ${family}`, text),
    fonts.load(`bold 1em ${family}`, text),
  ]);
  const wait = new Promise((resolve) => setTimeout(resolve, FONT_WAIT));
  await Promise.race([loaded, wait]).catch(() => undefined);
}

/** The standards a pack can play by. */
export const standardsFor = (
  pack: GamePack,
  list: readonly Standard[] = app().standards,
): Standard[] => list.filter((s) => s.language === pack.language.id);

/** The standard a pack's players start on: the one marked `byDefault`, if any. */
export const defaultStandardFor = (
  pack: GamePack,
  list: readonly Standard[] = app().standards,
): Standard | null => standardsFor(pack, list).find((s) => s.byDefault) ?? null;

/**
 * The standard to show for a pack: what the player chose last (an id, or null for none), or
 * the default until they have chosen. A choice of a standard that is gone starts over.
 */
export function startingStandard(
  pack: GamePack,
  saved: string | null | undefined,
  list: readonly Standard[] = app().standards,
): Standard | null {
  if (saved === null) return null;
  return standardsFor(pack, list).find((s) => s.id === saved) ?? defaultStandardFor(pack, list);
}

export interface Choices {
  mode: Mode;
  difficulty: Difficulty;
  clips: number;
  /** The standard's id, or null for none. */
  standard: string | null;
  /** Repeat an earlier game; a new one each time when left out. */
  seed?: number;
}

interface Common {
  source: Source;
  pack: GamePack;
  choices: Choices;
  /** The words of a line as the player taps and sees them, in the pack's language. */
  words: WordFinder;
  /** How hard the clip is to read, before any typo (see the core's `rateMaterial`). */
  clip: MaterialRating;
  /** Every line of the source, with no typos, in the script it plays in. */
  cues: readonly Cue[];
}

/** A game ready to play, in one of the modes. The trial is a Rush that ends in a difficulty. */
export type Prepared =
  | (Common & { mode: "clips"; game: Game })
  | (Common & { mode: "proof"; proof: Proof; daily: Day | null })
  | (Common & { mode: "rush"; rush: Rush })
  | (Common & { mode: "trial"; rush: Rush })
  | (Common & { mode: "hunt"; hunt: Hunt })
  | (Common & {
      mode: "last-word";
      round: LastWord;
      chart: ParticleChart;
      /** How the player had done with each particle before this round. */
      history: ParticleHistory;
      daily: Day | null;
    });

/** A source's pack, standard and subtitle lines, or a problem in plain words. */
async function open(source: Source, standardId: string | null) {
  const pack = source.pack ?? packFor(source.language);
  if (!pack) throw new Error(m.error_no_pack({ language: source.language }));
  const standard = standardsFor(pack).find((s) => s.id === standardId) ?? null;
  let cues;
  try {
    cues = await parseSubtitles(await source.subtitles(), source.format);
  } catch {
    throw new Error(m.error_subtitles());
  }
  if (!cues.length) throw new Error(m.error_no_lines());
  return { pack, standard, cues };
}

/** How hard a source is to read, for showing before it is played. */
export async function rateSource(source: Source): Promise<MaterialRating> {
  const { pack, cues } = await open(source, null);
  return rateMaterial(await loadPack(pack), cues);
}

/** A standard's particle chart, or null when it has none. */
export const chartOf = async (standard: Standard | null): Promise<ParticleChart | null> =>
  (await standardRules(standard)).particles ?? null;

/** The particles a source's lines end in, each once, in the chart's order. */
export async function particlesIn(source: Source, chart: ParticleChart): Promise<string[]> {
  const { pack, cues } = await open(source, null);
  const breaks = pack.language.clauseBreaks;
  const found = new Set(
    cues.flatMap((cue) =>
      findEndings(respellLine(cue.text, chart, breaks), chart, breaks).flatMap((e) => e.particles),
    ),
  );
  return chart.particles.map((p) => p.text).filter((text) => found.has(text));
}

/** Build a game from a source in the chosen mode. */
export async function prepare(source: Source, choices: Choices): Promise<Prepared> {
  if (choices.mode === "last-word") return lastWordRound(source, choices, null);
  const { pack, standard, cues } = await open(source, choices.standard);
  const fonts = loadFonts(cues.map((c) => c.text).join("\n"));
  const tracks = [trackOf(source, cues)];
  const seed = choices.seed !== undefined ? { seed: choices.seed } : {};
  // Loaded once and kept, so asking again is quick. A fix in any accepted form counts.
  const setup = () => loadPack(pack, { standard });
  const same = async () => {
    const { standard: view } = await setup();
    return (a: string, b: string) => view.same(a, b);
  };
  const clip = rateMaterial(await setup(), cues);
  const lines = fitScript(await setup(), cues);
  const { difficulty } = choices;

  if (choices.mode === "clips") {
    const session = await buildSession(tracks, pack, {
      difficulty,
      clips: choices.clips,
      standard,
      ...seed,
    });
    const game = createGame(session, { same: await same() });
    const { words } = await setup();
    await fonts;
    return { mode: "clips", game, source, pack, choices, words, clip, cues: lines };
  }

  const planter = await createPlanter(tracks, pack, { standard, ...seed });
  const played = { ...choices, seed: planter.seed };
  await fonts;
  const { words } = planter;
  const common = { source, pack, choices: played, words, clip, cues: lines };
  if (choices.mode === "proof") {
    const proof = createProof(planter.segments(), { unit: markUnitOf(pack.language) });
    if (!proof.segments.length) throw new Error(m.error_no_lines());
    return { mode: "proof", proof, daily: null, ...common };
  }
  if (choices.mode === "rush") {
    const run = planter.run(sectionsOf(difficulty.stages, difficulty.pace));
    if (run.length < 2) throw new Error(m.error_no_lines());
    return { mode: "rush", rush: createRush(run, { words }), ...common };
  }
  const hunt = createHunt(planter, { stages: difficulty.stages, same: await same() });
  return { mode: "hunt", hunt, ...common };
}

/**
 * A round of Last Word on a source. A daily's round is chosen without the player's history, so
 * it is the same for everyone; the history is still there to add to.
 */
async function lastWordRound(
  source: Source,
  choices: Choices,
  daily: Day | null,
): Promise<Prepared> {
  const { pack, standard, cues } = await open(source, choices.standard);
  const fonts = loadFonts(cues.map((c) => c.text).join("\n"));
  const setup = await loadPack(pack, { standard });
  const { standard: view, words } = setup;
  const chart = view.particles;
  if (!chart) throw new Error(m.error_no_chart());
  if (source.media.kind === "none") throw new Error(m.error_needs_sound());
  // As in the other modes, a script the standard refuses plays in the dictionary's script.
  const lines = fitScript(setup, cues);
  const history = loadParticles(view.id!);
  const played = { ...choices, seed: choices.seed ?? newSeed() };
  const breaks = pack.language.clauseBreaks;
  const planned = buildLastWord(lines, chart, {
    rng: createRandom(played.seed),
    ...(!daily && { history }),
    ...(breaks && { breaks }),
    ...(source.scenes && { scenes: source.scenes }),
    ...(source.askAt && { askAt: source.askAt }),
    ...(source.playWhole && { playWhole: source.playWhole }),
  });
  if (!planned.length) throw new Error(m.error_no_endings());
  const round = createLastWord(planned, chart, { history });
  await fonts;
  const clip = rateMaterial(setup, cues);
  const common = { source, pack, choices: played, words, clip, cues: lines };
  return { mode: "last-word", round, chart, history, daily, ...common };
}

/** Lines for each difficulty in the trial: about a minute and a half in all. */
const TRIAL_LINES = 6;
/** The fewest typos in each part, so one slip does not decide it. */
const TRIAL_TYPOS = 4;

/**
 * The trial: a short Rush on a sample, one section for each difficulty, easiest first. How
 * each section goes says which difficulty suits the player (the core's `suggestDifficulty`).
 */
export async function prepareTrial(source: Source): Promise<Prepared> {
  const pack = packFor(source.language);
  if (!pack) throw new Error(m.error_no_pack({ language: source.language }));
  const standard = defaultStandardFor(pack);
  const { cues } = await open(source, standard?.id ?? null);
  const planter = await createPlanter([trackOf(source, cues)], pack, { standard });
  const lines = planter.run(trialSections(DIFFICULTIES), {
    linesPerSection: TRIAL_LINES,
    minTypos: TRIAL_TYPOS,
  });
  if (lines.length < 2) throw new Error(m.error_no_lines());
  await loadFonts(textOf(lines));
  const { words } = planter;
  return {
    mode: "trial",
    rush: createRush(lines, { words }),
    source,
    pack,
    choices: {
      mode: "rush",
      difficulty: DIFFICULTIES[0],
      clips: 0,
      standard: standard?.id ?? null,
      seed: planter.seed,
    },
    words,
    clip: rateMaterial(planter.setup, cues),
    cues: fitScript(planter.setup, cues),
  };
}

/** Every character a run may show. */
const textOf = (lines: readonly PlannedLine[]) =>
  lines.flatMap((l) => [l.original, ...l.typos.map((t) => t.replacement)]).join("\n");

/**
 * The daily climb: a Proof on a stretch of the sample stories, picked by the day's seed, so
 * everyone plays the same lines and typos that day. It uses the language's default house style,
 * not the player's choices.
 */
export async function prepareDaily(sources: readonly Source[], day: Day): Promise<Prepared> {
  const first = sources[0];
  if (!first) throw new Error(m.error_no_lines());
  const pack = packFor(first.language);
  if (!pack) throw new Error(m.error_no_pack({ language: first.language }));
  const mine = sources.filter((s) => packFor(s.language) === pack);
  const standard = defaultStandardFor(pack);
  const tracks = await Promise.all(
    mine.map(async (s) => trackOf(s, (await open(s, standard?.id ?? null)).cues)),
  );
  const planter = await createPlanter(tracks, pack, { seed: day.seed, standard });
  const segments = planter.segments({ scenes: CLIMB_SCENES });
  const lines = segments.flatMap((segment) => segment.lines);
  const source = mine.find((s) => s.id === lines[0]?.track);
  if (!source || lines.length < 2) throw new Error(m.error_no_lines());
  const { words } = planter;
  await loadFonts(textOf(segments.flatMap(({ passed = [], lines }) => [...passed, ...lines])));
  const choices: Choices = {
    mode: "proof",
    // Proof has no difficulty; the easiest only fills its place.
    difficulty: DIFFICULTIES[0],
    clips: 0,
    standard: standard?.id ?? null,
    seed: day.seed,
  };
  const { cues: read } = tracks.find((t) => t.id === source.id)!;
  const clip = rateMaterial(planter.setup, read);
  const cues = fitScript(planter.setup, read);
  const proof = createProof(segments, { unit: markUnitOf(pack.language) });
  return { mode: "proof", proof, daily: day, source, pack, choices, words, clip, cues };
}

/** True when a language has a final particle daily: its default house style has a chart. */
export const hasParticleDaily = async (pack: GamePack): Promise<boolean> =>
  !!(await chartOf(defaultStandardFor(pack)));

/**
 * The final particle daily: a round of Last Word on a sample story. The stories take turns, a
 * day each, and the day's seed picks the lines. Like the climb, it uses the language's default
 * house style.
 */
export async function prepareParticleDaily(
  sources: readonly Source[],
  day: Day,
): Promise<Prepared> {
  // A clock set before the first day has a number below 1.
  const turn = (day.number - 1) % sources.length;
  const source = sources.at(turn);
  const pack = source && packFor(source.language);
  if (!pack) throw new Error(m.error_no_endings());
  const choices: Choices = {
    mode: "last-word",
    // Last Word has no difficulty; the easiest only fills its place.
    difficulty: DIFFICULTIES[0],
    clips: 0,
    standard: defaultStandardFor(pack)?.id ?? null,
    seed: day.seed,
  };
  return lastWordRound(source, choices, day);
}
