/**
 * The player's choices, remembered on the device between visits. The stored settings carry
 * a version number, so a later release can update old settings instead of losing them.
 */
import type { Level } from "@typo-hero/core";

export const CLIP_CHOICES = [3, 5, 10] as const;

/** The ways to play from the setup screen. The daily climb starts from the title screen. */
export const MODES = ["clips", "rush", "hunt"] as const;
export type Mode = (typeof MODES)[number];

export interface Settings {
  version: 2;
  mode: Mode;
  level: Level;
  clips: number;
  /**
   * The chosen standard for each language (by the language's id), or null for none. A
   * language with no entry starts on its default standard.
   */
  standards: Record<string, string | null>;
  /**
   * The language (by id) chosen on the title screen: its samples, its daily climb, and the
   * language the player's own files are read in. Until they choose, the first one.
   */
  language?: string;
}

export const DEFAULTS: Settings = { version: 2, mode: "rush", level: 1, clips: 5, standards: {} };

const KEY = "typo-hero:settings";

type Store = Pick<Storage, "getItem" | "setItem">;

/** Local storage, or nothing where the browser refuses it (some private modes). */
function deviceStore(): Store | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

const isLevel = (x: unknown): x is Level => x === 1 || x === 2 || x === 3 || x === 4 || x === 5;

/** Turn whatever was stored into current settings, keeping every value that still makes sense. */
export function upgrade(stored: unknown): Settings {
  if (!stored || typeof stored !== "object") return { ...DEFAULTS };
  const old = stored as Partial<Record<keyof Settings, unknown>> & { version?: unknown };
  // Version 1 saved every default as if it were a choice, so its mode, and a standard of
  // "none", start over under the new defaults (Rush, and each language's own standard).
  const first = old.version === 1;
  const standards: Record<string, string | null> = {};
  if (old.standards && typeof old.standards === "object")
    for (const [language, id] of Object.entries(old.standards))
      if (typeof id === "string" || (id === null && !first)) standards[language] = id;
  return {
    version: 2,
    mode: !first && MODES.includes(old.mode as never) ? (old.mode as Mode) : DEFAULTS.mode,
    level: isLevel(old.level) ? old.level : DEFAULTS.level,
    clips: CLIP_CHOICES.includes(old.clips as never) ? (old.clips as number) : DEFAULTS.clips,
    standards,
    ...(typeof old.language === "string" && { language: old.language }),
  };
}

export function loadSettings(store: Store | null = deviceStore()): Settings {
  try {
    const text = store?.getItem(KEY);
    return upgrade(text ? JSON.parse(text) : null);
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveSettings(settings: Settings, store: Store | null = deviceStore()) {
  try {
    store?.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Storage is full or refused: the settings simply are not remembered.
  }
}
