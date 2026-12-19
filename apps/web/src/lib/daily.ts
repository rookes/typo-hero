/**
 * The daily climb: one Rush from Mango to Plum a day, the same for everyone. Each day has a
 * number and a seed worked out from its date, so no server is needed. The first play of a
 * day counts, and its result is kept on the device; later plays that day are practice.
 */
import type { Level } from "@typo-hero/core";

/** A day of the daily climb. */
export interface Day {
  /** The date on the player's calendar, as YYYY-MM-DD. */
  key: string;
  /** Counting from the first daily climb, which was number 1. */
  number: number;
  seed: number;
  /** Played already today, so this one does not count. */
  practice: boolean;
}

/** How a day's climb went, kept on the device. */
export interface DayResult {
  reached: Level;
  cleared: boolean;
  caught: number;
  typos: number;
}

/** The first daily climb's date. */
const FIRST = Date.UTC(2026, 11, 19);
const KEY = "typo-hero:daily";
/** Days of results to keep. */
const KEEP = 60;

type Store = Pick<Storage, "getItem" | "setItem">;

function deviceStore(): Store | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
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

/** The results kept on this device, by day. */
export function loadDays(store: Store | null = deviceStore()): Record<string, DayResult> {
  try {
    const saved = JSON.parse(store?.getItem(KEY) ?? "{}");
    return saved && typeof saved === "object" ? saved : {};
  } catch {
    return {};
  }
}

/** The day on the player's calendar at `now`. */
export function dayOf(now = new Date(), store: Store | null = deviceStore()): Day {
  const y = now.getFullYear();
  const m = now.getMonth();
  const d = now.getDate();
  const key = `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  return {
    key,
    number: Math.round((Date.UTC(y, m, d) - FIRST) / 864e5) + 1,
    seed: hash(`daily:${key}`),
    practice: key in loadDays(store),
  };
}

/** Keep a day's result, unless it was practice. */
export function saveDay(day: Day, result: DayResult, store: Store | null = deviceStore()) {
  if (day.practice) return;
  const days = { ...loadDays(store), [day.key]: result };
  const recent = Object.keys(days).sort().slice(-KEEP);
  try {
    store?.setItem(KEY, JSON.stringify(Object.fromEntries(recent.map((k) => [k, days[k]]))));
  } catch {
    // Storage is full or refused: the result is simply not kept.
  }
}
