/**
 * Builds media/: a subtitle file for each film, and the video of any that is not on YouTube.
 * Run it with `npm run build -w @typo-hero/library-bulgarian-samples`.
 *
 * Subtitles for people who cannot hear say more than is spoken. This leaves out sound
 * descriptions, speakers' names and credits, and applies the corrections samples.json lists.
 * Times are kept as they are.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseSubtitles } from "@typo-hero/core";
import { films } from "../src/films";
import { spokenCues, toSrt } from "./clean";

const out = join(dirname(fileURLToPath(import.meta.url)), "../media");
mkdirSync(out, { recursive: true });

async function download(url: string): Promise<Response> {
  // Wikimedia asks scripts to say who they are.
  const headers = { "User-Agent": "typo-hero (https://github.com/rookes/typo-hero)" };
  const response = await fetch(url, { headers });
  if (!response.ok) throw new Error(`${url} answered ${response.status}.`);
  return response;
}

for (const film of films) {
  const page = `https://commons.wikimedia.org/w/index.php?oldid=${film.subtitles.revision}`;
  const text = await (await download(`${page}&action=raw`)).text();
  const cues = spokenCues(await parseSubtitles(text, "srt"), film);
  writeFileSync(join(out, `${film.id}.srt`), toSrt(cues));
  if (film.video) {
    const video = await (await download(film.video)).arrayBuffer();
    writeFileSync(join(out, `${film.id}.webm`), new Uint8Array(video));
  }
  const minutes = (cues.at(-1)!.end - cues[0]!.start) / 60;
  console.log(`${film.id}  ${film.title}  ${cues.length} lines, ${minutes.toFixed(1)} minutes`);
}
