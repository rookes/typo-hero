/**
 * The Cantonese sample library: Doraemon stories dubbed in Cantonese, with the human-made
 * subtitles of the CantoCaptions project, played from the project's YouTube uploads.
 *
 * The subtitles in media/ are cut from the project's files by scripts/build.ts, one file a
 * story; the videos stay on YouTube, so these samples need a connection. See README.md.
 */
import { API_VERSION, defineLibrary, type Credit, type Track } from "@typo-hero/core";
import data from "../samples.json";
import firstLines from "../first-lines.json";

/** Where a story's subtitles are: next to this package's source, in media/. */
export const subtitleUrl = (id: string): string =>
  new URL(`../media/${id}.srt`, import.meta.url).href;

const CANTOCAPTIONS = "https://github.com/notHulK11/CantoCaptions";
const CHANNEL = "https://www.youtube.com/@CantoCaptions";
const LICENCE = "CC BY 4.0";

/** A subtitle time, such as "00:01:23,400", in thousandths of a second. */
const TIME = /^(\d+):(\d\d):(\d\d),(\d{3}) -->/;
function startOf(line: string): number | null {
  const [, h, min, s, ms] = TIME.exec(line) ?? [];
  return ms ? ((Number(h) * 60 + Number(min)) * 60 + Number(s)) * 1000 + Number(ms) : null;
}

/**
 * The address of a line in CantoCaptions' own file on GitHub, with its time and text picked
 * out. `text` is the story's file here and `first` the line of the original where it starts:
 * from there on, the two match line for line. Without the text, it opens the file alone.
 */
export function originalLink(
  file: string,
  first: number,
  text: string | null,
  seconds: number,
): string {
  const path = `${data.folder}/${file}`.split("/").map(encodeURIComponent).join("/");
  const lines = text?.split(/\r?\n/) ?? [];
  const from = lines.findIndex((l) => startOf(l) === Math.round(seconds * 1000));
  if (from < 0) return `${CANTOCAPTIONS}/blob/main/${path}`;
  let to = from;
  while (lines[to + 1]?.trim()) to++;
  return `${CANTOCAPTIONS}/blob/main/${path}#L${first + from}-L${first + to}`;
}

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
    let text: string | null = null;
    return {
      id,
      title: story.title,
      byline: `${data.show} 第${story.episode}集`,
      media: { kind: "hosted", site: "youtube", id: video.youtube },
      subtitleFormat: "srt",
      names: data.names,
      async subtitles() {
        const response = await fetch(subtitleUrl(id));
        if (!response.ok) throw new Error(`Could not load the subtitles for "${story.title}".`);
        return (text = await response.text());
      },
      subtitleLink: (seconds) =>
        originalLink(video.file, firstLines[id as keyof typeof firstLines], text, seconds),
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
