/**
 * The player's choices, remembered on the device between visits. The stored settings carry
 * a version number, so a later release can update old settings instead of losing them.
 */
import type { Pace } from "@typo-hero/core";
import { difficultyOf, PACES } from "./difficulty";

export const CLIP_CHOICES = [3, 5, 10] as const;

/**
 * The ways to play from the setup screen, though Last Word needs a standard with a particle
 * chart (see `modesFor`). The daily climb starts from the title screen.
 */
export const MODES = ["clips", "rush", "hunt", "last-word"] as const;
export type Mode = (typeof MODES)[number];

/** The modes to offer, and the one to start on: the player's own, or the default. */
export function modesFor(hasParticles: boolean, saved: Mode): { offered: Mode[]; mode: Mode } {
  const offered = MODES.filter((mode) => mode !== "last-word" || hasParticles);
  return { offered, mode: offered.includes(saved) ? saved : DEFAULTS.mode };
}

export interface Settings {
  version: 3;
  mode: Mode;
  clips: number;
  /**
   * The player's difficulty (by its id) in each language (by the language's id). A language
   * with no entry has not been played yet, so the app offers the trial.
   */
  difficulties: Record<string, string>;
  /**
   * The reading speed the player set for themselves in each language (by the language's id).
   * A language with no entry is read at its difficulty's speed.
   */
  paces: Record<string, Pace>;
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

export const DEFAULTS: Settings = {
  version: 3,
  mode: "rush",
  clips: 5,
  difficulties: {},
  paces: {},
  standards: {},
};

/** The settings with a difficulty chosen in a language, read at that difficulty's own speed. */
export function withDifficulty(settings: Settings, language: string, id: string): Settings {
  const { [language]: _, ...paces } = settings.paces;
  return { ...settings, paces, difficulties: { ...settings.difficulties, [language]: id } };
}

/** The settings with a reading speed set by hand in a language. */
export const withReadingSpeed = (settings: Settings, language: string, pace: Pace): Settings => ({
  ...settings,
  paces: { ...settings.paces, [language]: pace },
});

/** The settings with a standard (by its id) chosen in a language, or null for none. */
export const withStandard = (
  settings: Settings,
  language: string,
  id: string | null,
): Settings => ({ ...settings, standards: { ...settings.standards, [language]: id } });

const KEY = "typo-hero:settings";

export type Store = Pick<Storage, "getItem" | "setItem">;

/** Local storage, or nothing where the browser refuses it (some private modes). */
export function deviceStore(): Store | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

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
  // Before version 3 the player chose a level, by fruit, which is not a difficulty now: the
  // trial finds theirs.
  const difficulties: Record<string, string> = {};
  if (old.difficulties && typeof old.difficulties === "object")
    for (const [language, id] of Object.entries(old.difficulties))
      if (typeof id === "string" && difficultyOf(id)) difficulties[language] = id;
  const paces: Record<string, Pace> = {};
  if (old.paces && typeof old.paces === "object")
    for (const [language, pace] of Object.entries(old.paces))
      if (PACES.includes(pace as Pace)) paces[language] = pace as Pace;
  return {
    version: 3,
    mode: !first && MODES.includes(old.mode as never) ? (old.mode as Mode) : DEFAULTS.mode,
    clips: CLIP_CHOICES.includes(old.clips as never) ? (old.clips as number) : DEFAULTS.clips,
    difficulties,
    paces,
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
