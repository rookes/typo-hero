/**
 * Reporting a line whose subtitles look wrong. An app with somewhere to send a report does
 * (see `AppSetup`). Otherwise what someone needs to find the line is copied, and the player
 * pastes it. Where the subtitles' own file is on the web, a report links to the line there.
 */
import { m } from "../paraglide/messages.js";
import { app, type AppSetup, type LineLinks } from "./app";
import type { LineTimes } from "./cards";
import { namedAt, type Source } from "./prepare";

/** A media time as subtitle files write it, such as "00:01:23,400". */
export function stamp(seconds: number): string {
  const ms = Math.max(0, Math.round(seconds * 1000));
  const two = (n: number) => String(Math.floor(n) % 60).padStart(2, "0");
  const hours = String(Math.floor(ms / 3_600_000)).padStart(2, "0");
  return `${hours}:${two(ms / 60_000)}:${two(ms / 1000)},${String(ms % 1000).padStart(3, "0")}`;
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

/** What became of a report. */
export interface Reported {
  /** Sent by the app, copied for the player to paste, or neither, so they copy it by hand. */
  how: "sent" | "copied" | "blocked";
  /** The report in words. */
  text: string;
  /** The line's place in the subtitles' own file on the web, if it is there. */
  file: string | null;
}

/** Report a line: the app sends it, or it is copied for the player to paste. */
export async function reportLine(
  source: Source,
  line: { text: string; at: LineTimes },
  { players, report }: Pick<AppSetup, "players" | "report"> = app(),
): Promise<Reported> {
  const { id, media } = source;
  const file = source.subtitleLink?.(line.at.start) ?? null;
  const moment = players.find((p) => p.canPlay(media))?.link?.(media, line.at.start) ?? null;
  const links = { moment, file };
  const text = reportText(source, line, links);
  if (report) {
    try {
      await report({ id, ...namedAt(source, line.at.start), line, links, text });
      return { how: "sent", text, file };
    } catch {
      // It could not be sent, so the player gets it to paste.
    }
  }
  try {
    await navigator.clipboard.writeText(text);
    return { how: "copied", text, file };
  } catch {
    return { how: "blocked", text, file };
  }
}
