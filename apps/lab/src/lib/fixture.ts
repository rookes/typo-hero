/** Stories for the lab's tests: a sample of each language, read from its library's files. */
import { readFileSync } from "node:fs";
import type { GamePack, Standard } from "@typo-hero/core";
import bulgarian from "@typo-hero/pack-bulgarian";
import cantonese, { cantoCaptions } from "@typo-hero/pack-cantonese";
import english from "@typo-hero/pack-english";
import { openStory } from "./story";

const sample = (path: string) =>
  readFileSync(new URL(`../../../../packages/${path}.srt`, import.meta.url), "utf8");

const open = (pack: GamePack, standard: Standard | null, path: string) =>
  openStory(pack, standard, {
    id: path,
    title: path,
    language: pack.language.code,
    media: { kind: "none" },
    format: "srt",
    subtitles: async () => sample(path),
  });

export const englishStory = () =>
  open(english, null, "library-english-samples/media/gift-of-the-magi");
export const bulgarianStory = () =>
  open(bulgarian, null, "library-bulgarian-samples/media/european-central-bank");
export const cantoneseStory = (standard: Standard | null = cantoCaptions) =>
  open(cantonese, standard, "library-cantocaptions-samples/media/doraemon-004");
