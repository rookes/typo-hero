/** Turns captions into lines of speech: see build.ts. */
import type { Cue } from "@typo-hero/core";

/** What samples.json says about cleaning one film's captions. */
export interface Cleaning {
  /** Where the closing credits start, in seconds: captions from there on are left out. */
  until?: number;
  /** Whole captions to leave out, such as place names on screen or a studio's opening. */
  skip?: readonly string[];
  /** Mistakes in the captions, each with what it should say. */
  corrections?: readonly { wrong: string; right: string }[];
}

/** A sound description in brackets, and a speaker's name in capitals before a colon. */
const NOT_SPOKEN = /\[[^\]]*\]|\([^)]*\)|(?<=^[-–—\s]*)\p{Lu}[\p{Lu}\s\d.-]+:/gmu;

const tidy = (text: string) =>
  text
    .replace(NOT_SPOKEN, "")
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter((line) => /[\p{L}\p{N}]/u.test(line))
    .join("\n");

/** The longest line of a subtitle, by most guides. */
export const LINE_LENGTH = 42;

/**
 * Break a caption in two even lines where it was cut badly: into three or more, or with one
 * word left alone on the last. Lines of two speakers are left as they are.
 */
function evenLines(text: string): string {
  const lines = text.split("\n");
  const badlyCut = lines.length > 2 || (lines.length === 2 && !lines[1]!.includes(" "));
  const joined = lines.join(" ");
  if (!badlyCut || joined.length <= LINE_LENGTH || lines.some((l) => /^[-–—]/u.test(l)))
    return text;
  const words = joined.split(" ");
  const breaks = words.slice(1).map((_, i) => words.slice(0, i + 1).join(" ").length);
  const middle = joined.length / 2;
  const best = breaks.reduce((a, b) => (Math.abs(b - middle) < Math.abs(a - middle) ? b : a));
  return `${joined.slice(0, best)}\n${joined.slice(best + 1)}`;
}

/** The lines people speak, corrected, each once. */
export function spokenCues(
  cues: readonly Cue[],
  { until = Infinity, skip = [], corrections = [] }: Cleaning,
): Cue[] {
  const unused = new Set([...skip, ...corrections.map((c) => c.wrong)]);
  const out: Cue[] = [];
  for (const cue of cues) {
    if (cue.start >= until) break;
    let text = tidy(cue.text);
    if (skip.includes(text)) {
      unused.delete(text);
      continue;
    }
    for (const { wrong, right } of corrections) {
      if (!text.includes(wrong)) continue;
      unused.delete(wrong);
      text = text.replace(wrong, right);
    }
    text = evenLines(text);
    const last = out.at(-1);
    // Some captions come twice, or are split in two to change the brackets.
    if (last?.text === text && cue.start - last.end < 0.2) last.end = Math.max(last.end, cue.end);
    else if (text) out.push({ ...cue, text });
  }
  if (unused.size) throw new Error(`Not in the captions: ${[...unused].join(" | ")}`);
  return out;
}

/** Seconds as an SRT time, 00:01:02,345. */
function srtTime(seconds: number): string {
  const ms = Math.round(seconds * 1000);
  const pad = (n: number, width = 2) => String(n).padStart(width, "0");
  return `${pad(Math.floor(ms / 3_600_000))}:${pad(Math.floor(ms / 60_000) % 60)}:${pad(Math.floor(ms / 1000) % 60)},${pad(ms % 1000, 3)}`;
}

export const toSrt = (cues: readonly Cue[]): string =>
  cues.map((c, i) => `${i + 1}\n${srtTime(c.start)} --> ${srtTime(c.end)}\n${c.text}\n`).join("\n");
