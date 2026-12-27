/**
 * Reporting a line whose subtitles look wrong. There is nowhere to send a report yet, so the
 * app copies what someone needs to find the line, and the player pastes it. Where the
 * subtitles' own file is on the web, it links to the line there.
 */
import type { PlayerPlugin } from "@typo-hero/core";
import { m } from "../paraglide/messages.js";
import type { LineTimes } from "./cards";
import { namedAt, type Source } from "./prepare";

/** A media time as subtitle files write it, such as "00:01:23,400". */
export function stamp(seconds: number): string {
  const ms = Math.max(0, Math.round(seconds * 1000));
  const two = (n: number) => String(Math.floor(n) % 60).padStart(2, "0");
  const hours = String(Math.floor(ms / 3_600_000)).padStart(2, "0");
  return `${hours}:${two(ms / 60_000)}:${two(ms / 1000)},${String(ms % 1000).padStart(3, "0")}`;
}

/** Web addresses for a line, where there are any: the moment it plays, and its file. */
export interface LineLinks {
  moment?: string | null;
  file?: string | null;
}

/** The text of a report: the source, the links there are, the time and the line. */
export function reportText(
  source: Pick<Source, "id" | "title" | "byline" | "scenes">,
  line: { text: string; at: LineTimes },
  links: LineLinks = {},
): string {
  const { title, byline } = namedAt(source, line.at.start);
  return [
    m.report_heading(),
    m.report_source({ title: [title, byline].filter(Boolean).join(" · ") }),
    m.report_id({ id: source.id }),
    ...(links.moment ? [m.report_link({ link: links.moment })] : []),
    ...(links.file ? [m.report_file({ link: links.file })] : []),
    m.report_time({ start: stamp(line.at.start), end: stamp(line.at.end) }),
    m.report_line({ text: line.text }),
  ].join("\n");
}

/** A report that was made: its text if the browser would not copy it, and the line's file. */
export interface Reported {
  text: string | null;
  file: string | null;
}

/** Copy a report of a line, for the player to paste. */
export async function reportLine(
  source: Source,
  line: { text: string; at: LineTimes },
  players: readonly PlayerPlugin<HTMLElement>[],
): Promise<Reported> {
  const { media } = source;
  const file = source.subtitleLink?.(line.at.start) ?? null;
  const moment = players.find((p) => p.canPlay(media))?.link?.(media, line.at.start) ?? null;
  const text = reportText(source, line, { moment, file });
  try {
    await navigator.clipboard.writeText(text);
    return { text: null, file };
  } catch {
    return { text, file };
  }
}
