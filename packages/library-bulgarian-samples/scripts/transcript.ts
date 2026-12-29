/**
 * Reads a transcript copied from YouTube, where each caption is one line, "[1:05] Ало?".
 *
 * A transcript says less than a subtitle file. It has no end times, its start times are cut down
 * to whole seconds, and a caption's own lines are joined. This fills in the first two, puts each
 * speaker back on a line of their own, and breaks long captions in two.
 */
import type { Cue } from "@typo-hero/core";
import { LINE_LENGTH } from "./clean";

/** Half a second makes up, on average, for the part of each time that was cut off. */
const CUT_OFF = 0.5;

/** How long a caption stays up when the next one leaves room: at least 2 seconds. */
const timeToSay = (text: string) => Math.max(2, 1 + text.length / 12);

/** Two speakers each get a line and a dash. A name in brackets also starts a new speaker. */
function speakers(text: string): string {
  const parts = text
    .split(/(?<=[.!?…]) (?:[-–—] )?(?=\[)|(?<=[.!?…]) [-–—] /u)
    .map((part) => part.replace(/^(\[[^\]]*\] )?[-–—] /u, "$1"));
  return parts.length > 1 ? parts.map((part) => `- ${part}`).join("\n") : parts[0]!;
}

/** Break a caption too long for one line near its middle, after punctuation if there is any near. */
export function breakLong(text: string): string {
  if (text.length <= LINE_LENGTH || text.includes("\n")) return text;
  const cost = (at: number) =>
    Math.abs(at - text.length / 2) - (/\p{P}/u.test(text[at - 1]!) ? 8 : 0);
  const spaces = [...text.matchAll(/ /g)].map((m) => m.index);
  const best = spaces.reduce((a, b) => (cost(b) < cost(a) ? b : a));
  return `${text.slice(0, best)}\n${text.slice(best + 1)}`;
}

export function parseTranscript(transcript: string): Cue[] {
  const captions = [...transcript.matchAll(/^\[(?:(\d+):)?(\d+):(\d\d)\] (.+)$/gmu)].map(
    ([, h = "0", m, s, text]) => ({
      start: Number(h) * 3600 + Number(m) * 60 + Number(s) + CUT_OFF,
      text: text!.trim(),
    }),
  );
  return captions.map(({ start, text }, i) => {
    const next = captions[i + 1]?.start ?? Infinity;
    return { start, end: Math.min(next, start + timeToSay(text)), text: speakers(text) };
  });
}
