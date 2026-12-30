/**
 * The Bulgarian sample library: openly licensed films with Bulgarian subtitles written by
 * people. Films in Bulgarian, from the studio NO BLINK, come first; the others are in English.
 *
 * scripts/build.ts makes the files in media/. NO BLINK's films play from YouTube, so they need a
 * connection; small copies of the others are stored here. See README.md.
 */
import { API_VERSION, defineLibrary, type Track } from "@typo-hero/core";
import { films } from "./films";

/** Where a film's subtitles or video are: next to this package's source, in media/. */
export const mediaUrl = (id: string, extension: "srt" | "webm"): string =>
  new URL(`../media/${id}.${extension}`, import.meta.url).href;

const COMMONS = "https://commons.wikimedia.org/wiki";

/** The page a film's subtitles come from. */
const subtitlePage = ({ youtube, subtitles }: (typeof films)[number]): string =>
  subtitles.file === undefined
    ? `https://youtu.be/${youtube}`
    : `${COMMONS}/TimedText:${subtitles.file}.bg.srt`;

const trackOf = (film: (typeof films)[number]): Track => {
  const { id, title, byline, youtube, names } = film;
  return {
    id,
    title,
    byline,
    media: youtube
      ? { kind: "hosted", site: "youtube", id: youtube }
      : { kind: "url", url: mediaUrl(id, "webm"), type: "video" },
    subtitleFormat: "srt",
    names,
    async subtitles() {
      const response = await fetch(mediaUrl(id, "srt"));
      if (!response.ok) throw new Error(`Could not load the subtitles for "${title}".`);
      return response.text();
    },
    credits: [
      {
        role: "Film by",
        name: film.by,
        url: youtube ? `https://youtu.be/${youtube}` : `${COMMONS}/File:${film.subtitles.file}`,
        licence: film.licence,
      },
      {
        role: "Subtitles by",
        name: film.subtitles.by,
        url: subtitlePage(film),
        licence: film.subtitles.licence,
      },
    ],
  };
};

export const bulgarianSamples = defineLibrary({
  apiVersion: API_VERSION,
  id: "bulgarian-samples",
  name: "Bulgarian samples",
  language: "bg",
  description:
    "Short films in Bulgarian and in English, with Bulgarian subtitles written by people. Those in Bulgarian play from YouTube, so they need a connection and may show ads.",
  credits: [
    { role: "Subtitles from", name: "NO BLINK", url: "https://youtu.be/gb0AgngusXM" },
    {
      role: "Subtitles from",
      name: "Wikimedia Commons",
      url: "https://commons.wikimedia.org",
    },
  ],
  tracks: async () => films.map(trackOf),
});

export default bulgarianSamples;
