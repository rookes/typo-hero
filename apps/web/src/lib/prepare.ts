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
import { packs, standards } from "../plugins";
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
export function packFor(language: string): GamePack | null {
  const main = (code: string) => code.toLowerCase().split("-")[0];
  return (
    packs.find((p) => p.language.code.toLowerCase() === language.toLowerCase()) ??
    packs.find((p) => main(p.language.code) === main(language)) ??
    null
  );
}

/** The pack for the player's own files: the one they chose (by language id), or the first. */
export const ownPackFor = (
  languageId: string | undefined,
  list: readonly GamePack[] = packs,
): GamePack | null => list.find((p) => p.language.id === languageId) ?? list[0] ?? null;

/** The standards a pack can play by. */
export const standardsFor = (pack: GamePack): Standard[] =>
  standards.filter((s) => s.language === pack.language.id);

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
    return { mode: "clips", game, source, pack, choices, words };
  }

  const planter = await createPlanter(tracks, pack, { standard, ...seed });
  const played = { ...choices, seed: planter.seed };
  const { words } = planter;
  if (choices.mode === "rush") {
    const lines = planter.run({ level: choices.level });
    if (lines.length < 2) throw new Error(m.error_no_lines());
    const rush = createRush(lines, { words, ...(pack.pace && { pace: pack.pace }) });
    return { mode: "rush", rush, daily: null, source, pack, choices: played, words };
  }
  const hunt = createHunt(planter, { level: choices.level, same: await same() });
  return { mode: "hunt", hunt, source, pack, choices: played, words };
}

/**
 * The daily climb: Rush from Mango to Plum on a stretch of the sample stories, picked by the
 * day's seed, so everyone plays the same lines and typos that day. No house style, so the
 * typos are the same for everyone too.
 */
export async function prepareDaily(sources: readonly Source[], day: Day): Promise<Prepared> {
  const first = sources[0];
  if (!first) throw new Error(m.error_no_lines());
  const pack = packFor(first.language);
  if (!pack) throw new Error(m.error_no_pack({ language: first.language }));
  const mine = sources.filter((s) => packFor(s.language) === pack);
  const tracks = await Promise.all(
    mine.map(async (s) => ({ id: s.id, cues: (await open(s, null)).cues })),
  );
  const planter = await createPlanter(tracks, pack, { seed: day.seed });
  const lines = planter.run({ level: 1 });
  const source = mine.find((s) => s.id === lines[0]?.track);
  if (!source || lines.length < 2) throw new Error(m.error_no_lines());
  const { words } = planter;
  const rush = createRush(lines, { words, ...(pack.pace && { pace: pack.pace }) });
  const choices: Choices = { mode: "rush", level: 1, clips: 0, standard: null, seed: day.seed };
  return { mode: "rush", rush, daily: day, source, pack, choices, words };
}
