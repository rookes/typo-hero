/**
 * Builds media/: one subtitle file a story, from the CantoCaptions project's human-made
 * Doraemon subtitles. Run it with `npm run build -w @typo-hero/library-cantocaptions-samples`,
 * giving the CantoCaptions repository with --repo (default: a CantoCaptions folder next to
 * this repository).
 *
 * Each video in samples.json is one subtitle file. Most hold two stories, each opening with
 * a title card such as "［詩歌舞鞋］". A story runs from the line after its title card to the
 * next story's card; the theme song before the first card and after the closing words is
 * left out. Times are kept, so each story plays against the whole video, moved by the video's
 * offset where its upload starts at another point than the subtitles do.
 *
 * It also writes first-lines.json: the line of the original file where each story starts, so a
 * line can be pointed to there. The rest of the story must match line for line.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { parseSubtitles, type Cue } from "@typo-hero/core";
import data from "../samples.json" with { type: "json" };

const here = dirname(fileURLToPath(import.meta.url));
const { values: args } = parseArgs({
  options: { repo: { type: "string", default: join(here, "../../../../CantoCaptions") } },
});

/** A title card's text without its brackets. */
const unbracket = (text: string) => text.replace(/^[［[「【]\s*|\s*[］\]」】]$/g, "").trim();

/** Seconds as an SRT time, 00:01:02,345. */
function srtTime(seconds: number): string {
  const ms = Math.round(seconds * 1000);
  const pad = (n: number, width = 2) => String(n).padStart(width, "0");
  return `${pad(Math.floor(ms / 3_600_000))}:${pad(Math.floor(ms / 60_000) % 60)}:${pad(Math.floor(ms / 1000) % 60)},${pad(ms % 1000, 3)}`;
}

const toSrt = (cues: readonly Cue[]) =>
  cues.map((c, i) => `${i + 1}\n${srtTime(c.start)} --> ${srtTime(c.end)}\n${c.text}\n`).join("\n");

/** The line, from 1, of the original where a story starts. The two must match from there on. */
function firstLine(original: string, story: string, shift: number): number {
  const at = (text: string, by: number) =>
    text.split(/\r?\n/).flatMap((line, i) => {
      const time = /^(\d+):(\d\d):(\d\d),(\d{3}) -->/.exec(line)?.slice(1).map(Number);
      if (!time) return [];
      const [h, min, s, ms] = time as [number, number, number, number];
      return [{ i, start: Math.round(((h * 60 + min) * 60 + s) * 1000 + ms - by * 1000) }];
    });
  const theirs = new Map(at(original, 0).map(({ i, start }) => [start, i]));
  const gaps = new Set(at(story, shift).map(({ i, start }) => (theirs.get(start) ?? NaN) - i));
  const [gap] = gaps;
  if (gaps.size !== 1 || !Number.isInteger(gap))
    throw new Error("A story's lines are not laid out as in the original, so links would miss.");
  return gap! + 1;
}

const firstLines: Record<string, number> = {};
const out = join(here, "../media");
mkdirSync(out, { recursive: true });

for (const video of data.videos) {
  const path = join(args.repo!, data.folder, video.file);
  const original = readFileSync(path, "utf8");
  const cues = await parseSubtitles(original, "srt");
  // Where each story's title card is, searching on from the one before.
  const cards: number[] = [];
  for (const story of video.stories) {
    const from = (cards.at(-1) ?? -1) + 1;
    const at = cues.findIndex((c, i) => i >= from && unbracket(c.text) === story.title);
    if (at < 0) throw new Error(`${video.file}: no title card "${story.title}".`);
    cards.push(at);
  }
  // The closing theme song, if the last story ends with it.
  const song = cues.findLastIndex((c) => c.text.trim() === data.endingSong);
  const end = song > cues.length - 12 && song > cards.at(-1)! ? song : cues.length;

  video.stories.forEach((story, k) => {
    const shift = ("offset" in video && video.offset) || 0;
    const lines = cues
      .slice(cards[k]! + 1, cards[k + 1] ?? end)
      .map((c) => ({ ...c, start: c.start + shift, end: c.end + shift }));
    const id = `doraemon-${String(story.episode).padStart(3, "0")}`;
    const srt = toSrt(lines);
    firstLines[id] = firstLine(original, srt, shift);
    writeFileSync(join(out, `${id}.srt`), srt);
    const minutes = (lines.at(-1)!.end - lines[0]!.start) / 60;
    console.log(`${id}  ${story.title}  ${lines.length} lines, ${minutes.toFixed(1)} minutes`);
  });
}

writeFileSync(join(here, "../first-lines.json"), `${JSON.stringify(firstLines, null, 2)}\n`);
