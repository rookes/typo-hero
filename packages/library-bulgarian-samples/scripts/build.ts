/**
 * Builds media/: a subtitle file for each film, and the video of any that is not on YouTube.
 * Run it with `npm run build -w @typo-hero/library-bulgarian-samples`.
 *
 * Subtitles for people who cannot hear say more than is spoken. This leaves out sound
 * descriptions, speakers' names and credits, and applies the corrections samples.json lists.
 * Times are kept as they are, except that a transcript's are filled in (see transcript.ts).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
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

for (const film of films) {
  let cues = spokenCues(await captionsOf(film), film);
  if (film.subtitles.transcript !== undefined)
    cues = cues.map((cue) => ({ ...cue, text: breakLong(cue.text) }));
  writeFileSync(join(out, `${film.id}.srt`), toSrt(cues));
  if (film.video) {
    const video = await (await download(film.video)).arrayBuffer();
    writeFileSync(join(out, `${film.id}.webm`), new Uint8Array(video));
  }
  const minutes = (cues.at(-1)!.end - cues[0]!.start) / 60;
  console.log(`${film.id}  ${film.title}  ${cues.length} lines, ${minutes.toFixed(1)} minutes`);
}
