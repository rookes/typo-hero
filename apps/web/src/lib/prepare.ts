/**
 * Getting a game ready: what the player chose to play (a library's track, or their own
 * files), turned into a built session and a running game.
 */
import {
  buildSession,
  createGame,
  createHunt,
  createPlanter,
  createRush,
  formatOf,
  loadPack,
  parseSubtitles,
  type ContentLibrary,
  type Game,
  type GamePack,
  type Hunt,
  type Level,
  type MediaRef,
  type Rush,
  type Standard,
  type SubtitleFormat,
  type Track,
  type WordFinder,
} from "@typo-hero/core";
import { m } from "../paraglide/messages.js";
import { libraries, packs, standards } from "../plugins";
import type { Day } from "./daily";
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
}

export const trackSource = (library: ContentLibrary, track: Track): Source => ({
  id: track.id,
  title: track.title,
  ...(track.byline && { byline: track.byline }),
  language: library.language,
  media: track.media,
  subtitles: () => track.subtitles(),
  ...(track.subtitleFormat && { format: track.subtitleFormat }),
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
export function packFor(language: string, list: readonly GamePack[] = packs): GamePack | null {
  const main = (code: string) => code.toLowerCase().split("-")[0];
  return (
    list.find((p) => p.language.code.toLowerCase() === language.toLowerCase()) ??
    list.find((p) => main(p.language.code) === main(language)) ??
    null
  );
}

/**
 * The languages the title screen offers: the packs with a sample library, in the order
 * plugins.ts lists them. With no samples at all, every pack, for the player's own files.
 */
export function languagePacks(
  list: readonly GamePack[] = packs,
  libs: readonly ContentLibrary[] = libraries,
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
  list: readonly GamePack[] = packs,
  libs: readonly ContentLibrary[] = libraries,
): ContentLibrary[] => libs.filter((l) => packFor(l.language, list) === pack);

/**
 * Start loading a pack and its standard, so a game builds quickly once the player presses
 * Start: the setup screen calls it as the player chooses. Problems show when the game builds.
 */
export function warmUp(pack: GamePack, standardId: string | null): void {
  const standard = standardsFor(pack).find((s) => s.id === standardId) ?? null;
  void loadPack(pack, { standard }).catch(() => undefined);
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
export const standardsFor = (pack: GamePack, list: readonly Standard[] = standards): Standard[] =>
  list.filter((s) => s.language === pack.language.id);

/** The standard a pack's players start on: the one marked `byDefault`, if any. */
export const defaultStandardFor = (
  pack: GamePack,
  list: readonly Standard[] = standards,
): Standard | null => standardsFor(pack, list).find((s) => s.byDefault) ?? null;

/**
 * The standard to show for a pack: what the player chose last (an id, or null for none), or
 * the default until they have chosen. A choice of a standard that is gone starts over.
 */
export function startingStandard(
  pack: GamePack,
  saved: string | null | undefined,
  list: readonly Standard[] = standards,
): Standard | null {
  if (saved === null) return null;
  return standardsFor(pack, list).find((s) => s.id === saved) ?? defaultStandardFor(pack, list);
}

export interface Choices {
  mode: Mode;
  level: Level;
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
}

/** A game ready to play, in one of the modes. */
export type Prepared =
  | (Common & { mode: "clips"; game: Game })
  | (Common & { mode: "rush"; rush: Rush; daily: Day | null })
  | (Common & { mode: "hunt"; hunt: Hunt });

/** A source's pack, standard and subtitle lines, or a problem in plain words. */
async function open(source: Source, standardId: string | null) {
  const pack = packFor(source.language);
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

/** Build a game from a source in the chosen mode. */
export async function prepare(source: Source, choices: Choices): Promise<Prepared> {
  const { pack, standard, cues } = await open(source, choices.standard);
  const fonts = loadFonts(cues.map((c) => c.text).join("\n"));
  const tracks = [{ id: source.id, cues }];
  const seed = choices.seed !== undefined ? { seed: choices.seed } : {};
  // Already loaded by the builder, so this is quick. A fix in any accepted form counts.
  const setup = () => loadPack(pack, { standard });
  const same = async () => {
    const { standard: view } = await setup();
    return (a: string, b: string) => view.same(a, b);
  };

  if (choices.mode === "clips") {
    const session = await buildSession(tracks, pack, {
      level: choices.level,
      clips: choices.clips,
      standard,
      ...seed,
    });
    const game = createGame(session, { same: await same() });
    const { words } = await setup();
    await fonts;
    return { mode: "clips", game, source, pack, choices, words };
  }

  const planter = await createPlanter(tracks, pack, { standard, ...seed });
  const played = { ...choices, seed: planter.seed };
  await fonts;
  const { words } = planter;
  if (choices.mode === "rush") {
    const lines = planter.run({ level: choices.level });
    if (lines.length < 2) throw new Error(m.error_no_lines());
    const rush = createRush(lines, { words });
    return { mode: "rush", rush, daily: null, source, pack, choices: played, words };
  }
  const hunt = createHunt(planter, { level: choices.level, same: await same() });
  return { mode: "hunt", hunt, source, pack, choices: played, words };
}

/**
 * The daily climb: Rush from Mango to Plum on a stretch of the sample stories, picked by the
 * day's seed, so everyone plays the same lines and typos that day. It uses the language's
 * default house style, not the player's choice, so the typos are the same for everyone too.
 */
export async function prepareDaily(sources: readonly Source[], day: Day): Promise<Prepared> {
  const first = sources[0];
  if (!first) throw new Error(m.error_no_lines());
  const pack = packFor(first.language);
  if (!pack) throw new Error(m.error_no_pack({ language: first.language }));
  const mine = sources.filter((s) => packFor(s.language) === pack);
  const standard = defaultStandardFor(pack);
  const tracks = await Promise.all(
    mine.map(async (s) => ({ id: s.id, cues: (await open(s, standard?.id ?? null)).cues })),
  );
  const planter = await createPlanter(tracks, pack, { seed: day.seed, standard });
  const lines = planter.run({ level: 1 });
  const source = mine.find((s) => s.id === lines[0]?.track);
  if (!source || lines.length < 2) throw new Error(m.error_no_lines());
  const { words } = planter;
  const rush = createRush(lines, { words });
  await loadFonts(
    lines.flatMap((l) => [l.original, ...l.typos.map((t) => t.replacement)]).join("\n"),
  );
  const choices: Choices = {
    mode: "rush",
    level: 1,
    clips: 0,
    standard: standard?.id ?? null,
    seed: day.seed,
  };
  return { mode: "rush", rush, daily: day, source, pack, choices, words };
}
