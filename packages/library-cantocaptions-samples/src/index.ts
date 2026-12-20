/**
 * The Cantonese sample library: Doraemon stories dubbed in Cantonese, with the human-made
 * subtitles of the CantoCaptions project, played from the project's YouTube uploads.
 *
 * The subtitles in media/ are cut from the project's files by scripts/build.ts, one file a
 * story; the videos stay on YouTube, so these samples need a connection. See README.md.
 */
import { API_VERSION, defineLibrary, type Credit, type Track } from "@typo-hero/core";
import data from "../samples.json";

/** Where a story's subtitles are: next to this package's source, in media/. */
export const subtitleUrl = (id: string): string =>
  new URL(`../media/${id}.srt`, import.meta.url).href;

const CANTOCAPTIONS = "https://github.com/CantoCaptions/CantoCaptions";
const CHANNEL = "https://www.youtube.com/@CantoCaptions";
const LICENCE = "CC BY 4.0";

function tracksOf(video: (typeof data.videos)[number]): Track[] {
  const credits: Credit[] = [
    { role: "Subtitles by", name: "CantoCaptions", url: CANTOCAPTIONS, licence: LICENCE },
    {
      role: "Video from",
      name: "CantoCaptions on YouTube",
      url: `https://youtu.be/${video.youtube}`,
    },
  ];
  return video.stories.map((story) => {
    const id = `doraemon-${String(story.episode).padStart(3, "0")}`;
    return {
      id,
      title: story.title,
      byline: `${data.show} 第${story.episode}集`,
      media: { kind: "hosted", site: "youtube", id: video.youtube },
      subtitleFormat: "srt",
      async subtitles() {
        const response = await fetch(subtitleUrl(id));
        if (!response.ok) throw new Error(`Could not load the subtitles for "${story.title}".`);
        return response.text();
      },
      credits,
    };
  });
}

export const cantoCaptionsSamples = defineLibrary({
  apiVersion: API_VERSION,
  id: "cantocaptions-samples",
  name: "Cantonese samples",
  language: "yue-Hant-HK",
  description:
    "Doraemon, dubbed in Cantonese, with the CantoCaptions project's subtitles. Played from YouTube, so it needs a connection.",
  credits: [
    { role: "Subtitles", name: "CantoCaptions", url: CANTOCAPTIONS, licence: LICENCE },
    { role: "Videos", name: "CantoCaptions on YouTube", url: CHANNEL },
  ],
  tracks: async () => data.videos.flatMap(tracksOf),
});

export default cantoCaptionsSamples;
