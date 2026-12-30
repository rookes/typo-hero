/**
 * Builds media/: a subtitle file for each film, and a small copy of each video stored here.
 * Run it with `npm run build -w @typo-hero/library-bulgarian-samples`. Copying videos needs
 * ffmpeg and takes a few minutes; add `-- --subtitles` to leave them as they are.
 *
 * Subtitles for people who cannot hear say more than is spoken. This leaves out sound
 * descriptions, speakers' names and credits, and applies the corrections samples.json lists.
 * Times are kept as they are, except that a transcript's are filled in (see transcript.ts).
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseSubtitles, type Cue } from "@typo-hero/core";
import { films } from "../src/films";
import { spokenCues, toSrt } from "./clean";
import { breakLong, parseTranscript } from "./transcript";

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, "../media");
mkdirSync(out, { recursive: true });

async function download(url: string): Promise<Response> {
  // Wikimedia asks scripts to say who they are.
  const headers = { "User-Agent": "typo-hero (https://github.com/rookes/typo-hero)" };
  const response = await fetch(url, { headers });
  if (!response.ok) throw new Error(`${url} answered ${response.status}.`);
  return response;
}

async function captionsOf({ subtitles }: (typeof films)[number]): Promise<Cue[]> {
  if (subtitles.transcript !== undefined)
    return parseTranscript(readFileSync(join(here, "../captions", subtitles.transcript), "utf8"));
  const page = `https://commons.wikimedia.org/w/index.php?oldid=${subtitles.revision}`;
  return parseSubtitles(await (await download(`${page}&action=raw`)).text(), "srt");
}

/**
 * How ffmpeg makes the copy: 240 lines high, at a quality that keeps ten minutes near 10 MB,
 * with a whole picture at least every five seconds, so that moving to a line is quick.
 */
const SMALL = [
  ...["-map", "0:v:0", "-map", "0:a:0", "-vf", "scale=-2:240"],
  ...["-c:v", "libvpx-vp9", "-b:v", "0", "-crf", "48", "-g", "120", "-row-mt", "1"],
  ...["-c:a", "libopus", "-ac", "2", "-b:a", "48k"],
];

async function copyVideo(url: string, to: string) {
  const video = new Uint8Array(await (await download(url)).arrayBuffer());
  const scratch = mkdtempSync(join(tmpdir(), "typo-hero-"));
  const from = join(scratch, "video");
  writeFileSync(from, video);
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", from, ...SMALL, to], { stdio: "inherit" });
  rmSync(scratch, { recursive: true });
}

const subtitlesOnly = process.argv.includes("--subtitles");

for (const film of films) {
  let cues = spokenCues(await captionsOf(film), film);
  if (film.subtitles.transcript !== undefined)
    cues = cues.map((cue) => ({ ...cue, text: breakLong(cue.text) }));
  writeFileSync(join(out, `${film.id}.srt`), toSrt(cues));
  if (film.video && !subtitlesOnly) await copyVideo(film.video, join(out, `${film.id}.webm`));
  const minutes = (cues.at(-1)!.end - cues[0]!.start) / 60;
  console.log(`${film.id}  ${film.title}  ${cues.length} lines, ${minutes.toFixed(1)} minutes`);
}
