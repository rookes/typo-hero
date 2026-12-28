/**
 * Reporting lines whose subtitles look wrong. An app with somewhere to send a report does
 * (see `AppSetup`). Otherwise what someone needs to find the lines is copied, and the player
 * pastes it. Where the subtitles' own file is on the web, a report links to the first line there.
 */
import { chars, type Range, sceneAt } from "@typo-hero/core";
import { m } from "../paraglide/messages.js";
import { app, type AppSetup, type LineLinks, type WrongLine } from "./app";
import type { LineTimes, SourceLine } from "./cards";
import { namedAt, type Prepared, type Source } from "./prepare";

/** How many lines to offer on each side of the one a player was looking at. */
const NEARBY = 3;

/** The lines around one, in its scene, which a player may report with it or instead of it. */
export function linesAround(
  { cues, source }: Pick<Prepared, "cues" | "source">,
  at: LineTimes,
): SourceLine[] {
  const own = cues.findIndex((cue) => Math.abs(cue.start - at.start) < 0.01);
  if (own < 0) return [];
  const scene = sceneAt(source.scenes, at.start);
  return cues
    .slice(Math.max(0, own - NEARBY), own + NEARBY + 1)
    .filter((cue) => sceneAt(source.scenes, cue.start) === scene)
    .map(({ text, start, end }) => ({ text, at: { start, end } }));
}

/** Characters picked one by one, as the stretches they make. */
export function stretchesOf(picked: Iterable<number>): Range[] {
  const out: Range[] = [];
  for (const i of [...picked].sort((a, b) => a - b)) {
    const last = out.at(-1);
    if (last?.to === i) last.to++;
    else out.push({ from: i, to: i + 1 });
  }
  return out;
}

/** A media time as subtitle files write it, such as "00:01:23,400". */
export function stamp(seconds: number): string {
  const ms = Math.max(0, Math.round(seconds * 1000));
  const two = (n: number) => String(Math.floor(n) % 60).padStart(2, "0");
  const hours = String(Math.floor(ms / 3_600_000)).padStart(2, "0");
  return `${hours}:${two(ms / 60_000)}:${two(ms / 1000)},${String(ms % 1000).padStart(3, "0")}`;
}

/** The text of a report: the source, the links there are, then each line and when it is said. */
export function reportText(
  source: Pick<Source, "id" | "title" | "byline" | "scenes">,
  lines: readonly WrongLine[],
  links: LineLinks = {},
): string {
  const { title, byline } = namedAt(source, lines[0]!.at.start);
  return [
    m.report_heading(),
    m.report_source({ title: [title, byline].filter(Boolean).join(" · ") }),
    m.report_id({ id: source.id }),
    ...(links.moment ? [m.report_link({ link: links.moment })] : []),
    ...(links.file ? [m.report_file({ link: links.file })] : []),
    ...lines.flatMap(({ text, at, parts }) => [
      m.report_time({ start: stamp(at.start), end: stamp(at.end) }),
      m.report_line({ text }),
      ...(parts.length
        ? [
            m.report_part({
              text: parts.map(({ from, to }) => chars(text).slice(from, to).join("")).join(" · "),
            }),
          ]
        : []),
    ]),
  ].join("\n");
}

/** What became of a report. */
export interface Reported {
  /** Sent by the app, copied for the player to paste, or neither, so they copy it by hand. */
  how: "sent" | "copied" | "blocked";
  /** The report in words. */
  text: string;
  /** The first line's place in the subtitles' own file on the web, if it is there. */
  file: string | null;
}

/** Report some lines: the app sends them, or they are copied for the player to paste. */
export async function reportLines(
  source: Source,
  lines: WrongLine[],
  { players, report }: Pick<AppSetup, "players" | "report"> = app(),
): Promise<Reported> {
  const { id, media } = source;
  const { start } = lines[0]!.at;
  const file = source.subtitleLink?.(start) ?? null;
  const moment = players.find((p) => p.canPlay(media))?.link?.(media, start) ?? null;
  const links = { moment, file };
  const text = reportText(source, lines, links);
  if (report) {
    try {
      await report.send({ id, ...namedAt(source, start), lines, links, text });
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
