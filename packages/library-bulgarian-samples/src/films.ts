/** The films samples.json lists. */
import data from "../samples.json";

interface Film {
  id: string;
  title: string;
  byline: string;
  /** How long the video is. */
  seconds: number;
  /** Its id on YouTube, when it plays from there. */
  youtube?: string;
  /** Where its video comes from, when a small copy is stored in media/. */
  video?: string;
  /** Who made the film, and its licence. */
  by: string;
  licence: string;
  /**
   * Its subtitles: the film's file on Wikimedia Commons and the version of its subtitle page, or
   * the film's own captions, as a YouTube transcript in captions/.
   */
  subtitles: { by: string; licence: string } & (
    | { file: string; revision: number; transcript?: undefined }
    | { transcript: string; file?: undefined }
  );
  /** The people and places in the subtitles, which the game never changes. */
  names: string[];
  /** How scripts/clean.ts tidies the subtitles. */
  until?: number;
  skip: string[];
  corrections: { wrong: string; right: string }[];
}

export const films: readonly Film[] = data.films;
