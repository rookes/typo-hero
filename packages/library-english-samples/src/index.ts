/**
 * The English sample library: public-domain short stories read aloud by LibriVox
 * volunteers, with the text from Project Gutenberg. New players can start a game at once,
 * with no files of their own.
 *
 * The audio and subtitles in media/ are built by tools/build_sample.py from the sources
 * listed in samples.json. See docs/add-a-library.md.
 */
import { API_VERSION, defineLibrary, type Credit, type Track } from "@typo-hero/core";
import data from "../samples.json";

/** One story, as samples.json lists it. */
export type Sample = (typeof data.samples)[number];

/** Where a story's media file is: next to this package's source, in media/. */
export const mediaUrl = (id: string, extension: "mp3" | "srt"): string =>
  new URL(`../media/${id}.${extension}`, import.meta.url).href;

function trackOf(sample: Sample): Track {
  const credits: Credit[] = [
    { role: "Written by", name: sample.author },
    {
      role: "Read by",
      name: `${sample.reader} for LibriVox`,
      url: sample.recording.page,
      licence: "Public domain",
    },
    {
      role: "Text from",
      name: "Project Gutenberg",
      url: sample.text.page,
      licence: "Public domain in the USA",
    },
  ];
  return {
    id: sample.id,
    title: sample.title,
    byline: sample.author,
    media: { kind: "url", url: mediaUrl(sample.id, "mp3"), type: "audio" },
    subtitleFormat: "srt",
    async subtitles() {
      const response = await fetch(mediaUrl(sample.id, "srt"));
      if (!response.ok) throw new Error(`Could not load the subtitles for "${sample.title}".`);
      return response.text();
    },
    credits,
  };
}

export const englishSamples = defineLibrary({
  apiVersion: API_VERSION,
  id: "english-samples",
  name: "English samples",
  language: "en",
  description: "Short stories in the public domain, read aloud by LibriVox volunteers.",
  credits: [
    {
      role: "Recordings",
      name: "LibriVox volunteers",
      url: "https://librivox.org/",
      licence: "Public domain",
    },
    {
      role: "Texts",
      name: "Project Gutenberg",
      url: "https://www.gutenberg.org/",
      licence: "Public domain in the USA",
    },
  ],
  tracks: async () => data.samples.map(trackOf),
});

export default englishSamples;
