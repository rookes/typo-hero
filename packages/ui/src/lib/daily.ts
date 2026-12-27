/**
 * The dailies: games that are the same for everyone on a day. The daily climb is a Rush, whose
 * pace alone follows the player's difficulty, and the final particle daily is a round of Last
 * Word. Each day has a number and a seed worked out from its date, so no server is needed. The
 * first play of a day counts, and its result is kept on the device; later plays that day are
 * practice. Each language has its own, from its own samples, and keeps its own results.
 */
import { climb } from "@typo-hero/core";
import { m } from "../paraglide/messages.js";
import { deviceStore, type Store } from "./settings";

/** The climb's own stages, from plain typos to hard ones, whatever the player's difficulty. */
export const DAILY_STAGES = climb(1.25, 3.75, 0.4);

/**
 * Each daily: the date of its number 1, the word that sets its seeds apart from the other's,
 * where a language's results are kept, and its names.
 */
const DAILIES = {
  climb: {
    first: Date.UTC(2026, 11, 19),
    seed: "daily",
    key: (language: string) => `typo-hero:daily:${language}`,
    title: m.daily_title,
    practice: m.daily_practice_title,
  },
  particles: {
    first: Date.UTC(2026, 11, 24),
    seed: "daily-particles",
    key: (language: string) => `typo-hero:daily-particles:${language}`,
    title: m.particle_daily_title,
    practice: m.particle_daily_practice_title,
  },
} as const;
export type Daily = keyof typeof DAILIES;

/** A day of one of the dailies. */
export interface Day {
  daily: Daily;
  /** The language's id, such as "english". */
  language: string;
  /** The date on the player's calendar, as YYYY-MM-DD. */
  key: string;
  /** Counting from the first of its kind, which was number 1. */
  number: number;
  seed: number;
  /** Played already today, so this one does not count. */
  practice: boolean;
}

/** How a day went, kept on the device. */
export interface DayResult {
  /** Typos caught, or endings named on the first guess. */
  caught: number;
  /** Every typo or ending there was, reached or not. */
  typos: number;
}

/** Days of results to keep. */
const KEEP = 60;

/** A day's name, such as "Daily climb #12", and whether it is practice. */
export function dayTitle({ daily, number, practice }: Pick<Day, "daily" | "number" | "practice">) {
  const names = DAILIES[daily];
  return practice ? names.practice({ number }) : names.title({ number });
}

/** A number from a text that is the same everywhere: the FNV-1a hash. */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 1;
}

/** A language's results kept on this device, by day. */
export function loadDays(
  daily: Daily,
  language: string,
  store: Store | null = deviceStore(),
): Record<string, DayResult> {
  try {
    const saved = JSON.parse(store?.getItem(DAILIES[daily].key(language)) ?? "{}");
    return saved && typeof saved === "object" ? saved : {};
  } catch {
    return {};
  }
}

/** A language's daily on the player's calendar day at `now`. */
export function dayOf(
  daily: Daily,
  language: string,
  now = new Date(),
  store: Store | null = deviceStore(),
): Day {
  const { first, seed } = DAILIES[daily];
  const y = now.getFullYear();
  const m = now.getMonth();
  const d = now.getDate();
  const key = `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  return {
    daily,
    language,
    key,
    number: Math.round((Date.UTC(y, m, d) - first) / 864e5) + 1,
    seed: hash(`${seed}:${key}`),
    practice: key in loadDays(daily, language, store),
  };
}

/** Keep a day's result, unless it was practice. */
export function saveDay(day: Day, result: DayResult, store: Store | null = deviceStore()) {
  if (day.practice) return;
  const days = { ...loadDays(day.daily, day.language, store), [day.key]: result };
  const recent = Object.keys(days).sort().slice(-KEEP);
  try {
    store?.setItem(
      DAILIES[day.daily].key(day.language),
      JSON.stringify(Object.fromEntries(recent.map((k) => [k, days[k]]))),
    );
  } catch {
    // Storage is full or refused: the result is simply not kept.
  }
}
