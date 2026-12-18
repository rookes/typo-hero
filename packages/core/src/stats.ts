/**
 * Session stats. There are no points: the results show plain counts, the share of typos
 * caught, and the time taken.
 */
import type { Level, LogEntry, Summary } from "./api/session";

/**
 * A rare find is a catch at least one level harder than the session's level. At the top
 * level, Plum, it is a catch rated 4.8 or more.
 */
export const isRareFind = (difficulty: number, level: Level): boolean =>
  difficulty >= Math.min(level + 1, 4.8);

/**
 * Totals for the results screen, from a session's log. `seconds` is the time spent playing
 * and `characters` the number of characters in the lines that played.
 */
export function summarize(
  log: readonly LogEntry[],
  { seconds = 0, characters = 0 }: { seconds?: number; characters?: number } = {},
): Summary {
  const count = (type: LogEntry["type"]) => log.filter((e) => e.type === type).length;
  const catches = log.filter((e): e is Extract<LogEntry, { type: "catch" }> => e.type === "catch");
  const fixes = log.filter((e): e is Extract<LogEntry, { type: "fix" }> => e.type === "fix");
  const byKind: Summary["byKind"] = {};
  for (const e of log) {
    if (e.type !== "catch" && e.type !== "miss") continue;
    const tally = (byKind[e.kind] ??= { caught: 0, missed: 0 });
    if (e.type === "catch") tally.caught++;
    else tally.missed++;
  }
  const caught = catches.length;
  const missed = count("miss");
  const correctFixes = fixes.filter((e) => e.correct).length;
  return {
    caught,
    missed,
    percent: caught + missed ? caught / (caught + missed) : null,
    rareFinds: catches.filter((e) => e.rare).length,
    seconds,
    characters,
    perCharacter: characters ? seconds / characters : null,
    wrongSpots: count("wrong-spot"),
    falseAlarms: count("false-alarm"),
    idleStops: count("idle-stop"),
    correctFixes,
    fixAccuracy: fixes.length ? correctFixes / fixes.length : null,
    averageReaction: caught ? catches.reduce((s, e) => s + e.reaction, 0) / caught : null,
    byKind,
  };
}
