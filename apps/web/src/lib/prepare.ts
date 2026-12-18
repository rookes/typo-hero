/**
 * Getting a game ready: what the player chose to play (a library's track, or their own
 * files), turned into a built session and a running game.
 */
import {
  buildSession,
  createGame,
  formatOf,
  loadPack,
  parseSubtitles,
  type ContentLibrary,
  type Game,
  type GamePack,
  type Level,
  type MediaRef,
  type Standard,
  type SubtitleFormat,
  type Track,
} from "@typo-hero/core";
import { m } from "../paraglide/messages.js";
import { packs, standards } from "../plugins";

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
  level: Level;
  clips: number;
  /** The standard's id, or null for none. */
  standard: string | null;
  /** Repeat an earlier session; a new one each time when left out. */
  seed?: number;
}

export interface Prepared {
  game: Game;
  source: Source;
  pack: GamePack;
  choices: Choices;
}

/** Build a session from a source and start a game for it. */
export async function prepare(source: Source, choices: Choices): Promise<Prepared> {
  const pack = packFor(source.language);
  if (!pack) throw new Error(m.error_no_pack({ language: source.language }));
  const standard = standardsFor(pack).find((s) => s.id === choices.standard) ?? null;

  let cues;
  try {
    cues = await parseSubtitles(await source.subtitles(), source.format);
  } catch {
    throw new Error(m.error_subtitles());
  }
  if (!cues.length) throw new Error(m.error_no_lines());

  const session = await buildSession([{ id: source.id, cues }], pack, {
    level: choices.level,
    clips: choices.clips,
    standard,
    ...(choices.seed !== undefined && { seed: choices.seed }),
  });
  // Already loaded by the builder, so this is quick. A fix in any accepted form counts.
  const setup = await loadPack(pack, { standard });
  const game = createGame(session, { same: (a, b) => setup.standard.same(a, b) });
  return { game, source, pack, choices };
}
