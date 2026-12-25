/**
 * Reporting a line whose subtitles look wrong. There is nowhere to send a report yet, so the
 * app copies what someone needs to find the line, and the player pastes it.
 */
import { m } from "../paraglide/messages.js";
import type { LineTimes } from "./cards";
import type { Source } from "./prepare";

/** A media time as subtitle files write it, such as "00:01:23,400". */
export function stamp(seconds: number): string {
  const ms = Math.max(0, Math.round(seconds * 1000));
  const two = (n: number) => String(Math.floor(n) % 60).padStart(2, "0");
  const hours = String(Math.floor(ms / 3_600_000)).padStart(2, "0");
  return `${hours}:${two(ms / 60_000)}:${two(ms / 1000)},${String(ms % 1000).padStart(3, "0")}`;
}

/** The text of a report: the source, a link to the moment if there is one, the time, the line. */
export function reportText(
  source: Pick<Source, "id" | "title" | "byline">,
  line: { text: string; at: LineTimes },
  link: string | null = null,
): string {
  return [
    m.report_heading(),
    m.report_source({ title: [source.title, source.byline].filter(Boolean).join(" · ") }),
    m.report_id({ id: source.id }),
    ...(link ? [m.report_link({ link })] : []),
    m.report_time({ start: stamp(line.at.start), end: stamp(line.at.end) }),
    m.report_line({ text: line.text }),
  ].join("\n");
}
