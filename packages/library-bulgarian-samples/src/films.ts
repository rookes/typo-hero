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
  /** Where to download its video, when it is stored in media/. */
  video?: string;
  /** Who made the film, and its licence. */
  by: string;
  licence: string;
  /** Its subtitles: the film's file on Wikimedia Commons, and the version of its subtitle page. */
  subtitles: { file: string; revision: number; by: string; licence: string };
  /** The people and places in the subtitles, which the game never changes. */
  names: string[];
  /** How scripts/clean.ts tidies the subtitles. */
  until?: number;
  skip: string[];
  corrections: { wrong: string; right: string }[];
}

export const films: readonly Film[] = data.films;
