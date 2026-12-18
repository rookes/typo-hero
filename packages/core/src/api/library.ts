/**
 * The content library interface: a set of tracks (media with subtitles) to play.
 * See docs/add-a-library.md for a guide.
 */
import type { SubtitleFormat } from "../subtitles";

/**
 * Where a track's sound or pictures come from. The app turns a player's own file into a
 * `url` (an object URL) before handing it to a player.
 */
export type MediaRef = { kind: "url"; url: string; type: "audio" | "video" } | { kind: "none" };

/** Someone or something to credit, such as a reader, an author or a source. */
export interface Credit {
  /** What they did, such as "Read by" or "Text from". */
  role: string;
  name: string;
  url?: string;
  /** The licence, such as "Public domain" or "CC BY 4.0". */
  licence?: string;
}

/** One playable item: media and its subtitles. */
export interface Track {
  /** Unique within its library. */
  id: string;
  title: string;
  /** A second line for cards and the title card, such as the author. */
  byline?: string;
  media: MediaRef;
  /** Load the subtitle text. */
  subtitles(): Promise<string>;
  /** The subtitle format; guessed from the content when left out. */
  subtitleFormat?: SubtitleFormat;
  credits?: Credit[];
}

/** A content library. Create one with `defineLibrary`. */
export interface ContentLibrary {
  apiVersion: 1;
  id: string;
  name: string;
  /** The subtitles' language, as a BCP 47 code. The app picks a language pack to match. */
  language: string;
  /** One or two sentences for the setup screen. */
  description?: string;
  credits: Credit[];
  tracks(): Promise<Track[]>;
}
