/**
 * The content library interface: a set of tracks (media with subtitles) to play.
 * See docs/add-a-library.md for a guide.
 */
import type { SubtitleFormat } from "../subtitles";

/**
 * Where a track's sound or pictures come from: a file at a `url` (the app turns a player's own
 * file into an object URL), a video on a site such as YouTube, played by that site's player
 * (`{ kind: "hosted", site: "youtube", id: "4iIPjBgHQG4" }`), or nothing, for subtitles that
 * play on a timer. Hosted videos need a connection.
 */
export type MediaRef =
  | { kind: "url"; url: string; type: "audio" | "video" }
  | { kind: "hosted"; site: string; id: string }
  | { kind: "none" };

/** Someone or something to credit, such as a reader, an author or a source. */
export interface Credit {
  /** What they did, such as "Read by" or "Text from". */
  role: string;
  name: string;
  url?: string;
  /** The licence, such as "Public domain" or "CC BY 4.0". */
  licence?: string;
}

/** A scene of a track that was cut from several shows. */
export interface TrackScene {
  /** When it starts, in seconds of the track. It lasts until the next one starts. */
  start: number;
  /** Where it comes from, for the screens and reports; the track's own title when left out. */
  title?: string;
  byline?: string;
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
  /**
   * The scenes of a track cut from several shows. A clip or a section stays inside one of them
   * where it is long enough. Leave it out for a track that tells one story.
   */
  scenes?: readonly TrackScene[];
  /**
   * The names of people and places in the subtitles, written as they are there. Nothing in
   * a name is ever changed, as no one could tell which spelling is right, and Proof shows that
   * marks on one count for nothing. Leave it out when they are not known.
   */
  names?: readonly string[];
  /**
   * How hard its speech is to make out, from 0 for clear speech to 1 for the hardest there is,
   * such as an old recording of people talking over each other. Proof counts it toward how hard a
   * segment is, and makes the segments shorter. Default 0.
   */
  hardToHear?: number;
  /**
   * True for a track cut to the length of one game. Proof and the daily climb then play every line
   * of it, in as many scenes as it has, and not a stretch of their own choosing. Last Word plays
   * each scene through, and not just what leads up to its endings. Default false.
   */
  playWhole?: boolean;
  /**
   * The lines Last Word may ask about, by when each starts, in seconds. A round is made of these
   * alone, so give at least ten for a whole one. Leave it out to let the app choose from all that
   * end in a particle.
   */
  askAt?: readonly number[];
  /**
   * A web address that shows the line starting at `seconds` in the subtitle file it came from,
   * for pointing someone to a mistake. It is called once the subtitles have loaded. Leave it
   * out when the file is not on the web.
   */
  subtitleLink?(seconds: number): string | null;
  credits?: Credit[];
}

/** A content library. Create one with `defineLibrary`. */
export interface ContentLibrary {
  apiVersion: 3;
  id: string;
  name: string;
  /** The subtitles' language, as a BCP 47 code. The app picks a language pack to match. */
  language: string;
  /** One or two sentences for the setup screen. */
  description?: string;
  credits: Credit[];
  tracks(): Promise<Track[]>;
}
