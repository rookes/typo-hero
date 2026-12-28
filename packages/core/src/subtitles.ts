/**
 * Reading subtitle files. The media-captions library does the parsing; this module turns its
 * output into plain lines and removes styling that players hide.
 */
import { parseText, type ParseCaptionsOptions } from "media-captions";

/** One subtitle line: its text, and when it starts and ends, in seconds. */
export interface Cue {
  start: number;
  end: number;
  text: string;
}

/** The subtitle formats the app reads. */
export type SubtitleFormat = "srt" | "vtt" | "ssa" | "ass";

/** Guess a subtitle file's format from its name, or null if the name gives no clue. */
export function formatOf(fileName: string): SubtitleFormat | null {
  const ext = /\.([a-z]+)$/i.exec(fileName)?.[1]?.toLowerCase();
  return ext === "srt" || ext === "vtt" || ext === "ssa" || ext === "ass" ? ext : null;
}

/** Remove styling such as <i>, </font> and {\an8}, which players never show as text. */
export function cleanText(text: string): string {
  return text
    .replace(/<[^>]*>/g, "")
    .replace(/\{\\[^}]*\}/g, "")
    .replace(/\r\n?/g, "\n")
    .trim();
}

/** The dash that opens each voice's line, where a subtitle holds more than one. */
const VOICE = /^\s*[-\u2010-\u2015\u2212\uFF0D]\s*/;

/** How many voices a subtitle holds: one, unless several of its lines open with a dash. */
export const voicesIn = (text: string): number =>
  Math.max(1, text.split("\n").filter((line) => VOICE.test(line)).length);

/**
 * Write what several voices say together once: "-Hooray!" twice becomes "Hooray!". It is one
 * thing to read, and a typo in it is one typo.
 */
export function foldChorus(text: string): string {
  const lines = text.split("\n");
  if (lines.length < 2 || !lines.every((line) => VOICE.test(line))) return text;
  const [first, ...rest] = lines.map((line) => line.replace(VOICE, "").trim());
  return first && rest.every((line) => line === first) ? first : text;
}

/**
 * Read subtitle text into lines, sorted by start time. Broken or empty lines are skipped, and what
 * several voices say together is written once (see `foldChorus`).
 * When no format is given, it is guessed from the content.
 */
export async function parseSubtitles(content: string, format?: SubtitleFormat): Promise<Cue[]> {
  const type = format ?? guessFormat(content);
  const options: ParseCaptionsOptions = { type, strict: false };
  const { cues } = await parseText(content, options);
  const out: Cue[] = [];
  for (const cue of cues) {
    const text = foldChorus(cleanText(cue.text));
    if (text && Number.isFinite(cue.startTime) && cue.endTime > cue.startTime) {
      out.push({ start: cue.startTime, end: cue.endTime, text });
    }
  }
  return out.sort((a, b) => a.start - b.start);
}

function guessFormat(content: string): SubtitleFormat {
  const head = content.replace(/^\uFEFF/, "").trimStart();
  if (head.startsWith("WEBVTT")) return "vtt";
  if (head.startsWith("[Script Info]")) return /ScriptType:\s*v4\.00\+/i.test(head) ? "ass" : "ssa";
  return "srt";
}
