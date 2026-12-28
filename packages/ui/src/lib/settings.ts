/**
 * The player's choices, remembered on the device between visits. The stored settings carry
 * a version number, so a later release can update old settings instead of losing them.
 */
import type { ReadingPace } from "@typo-hero/core";
import { difficultyOf, PACES } from "./difficulty";

export const CLIP_CHOICES = [3, 5, 10] as const;

/**
 * The ways to play from the setup screen, though Last Word needs a standard with a particle
 * chart (see `modesFor`). The daily climb starts from the title screen.
 */
export const MODES = ["proof", "rush", "hunt", "clips", "last-word"] as const;
export type Mode = (typeof MODES)[number];

/** The modes that are the same for every player, with no difficulty to choose. */
const FOR_ALL: readonly Mode[] = ["proof", "last-word"];
export const hasDifficulty = (mode: Mode): boolean => !FOR_ALL.includes(mode);

/** The modes to offer, and the one to start on: the player's own, or the default. */
export function modesFor(hasParticles: boolean, saved: Mode): { offered: Mode[]; mode: Mode } {
  const offered = MODES.filter((mode) => mode !== "last-word" || hasParticles);
  return { offered, mode: offered.includes(saved) ? saved : DEFAULTS.mode };
}

export interface Settings {
  version: 5;
  mode: Mode;
  clips: number;
  /**
   * The player's difficulty (by its id) in each language (by the language's id). A language
   * with no entry has not been played yet, so the app offers the trial.
   */
  difficulties: Record<string, string>;
  /**
   * The reading speed the player set for themselves in each language (by the language's id).
   * Only Normal uses it. A language with no entry is read at Normal's own speed.
   */
  paces: Record<string, ReadingPace>;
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
  version: 5,
  mode: "proof",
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
export const withReadingSpeed = (
  settings: Settings,
  language: string,
  pace: ReadingPace,
): Settings => ({
  ...settings,
  paces: { ...settings.paces, [language]: pace },
});

/** The settings with a standard (by its id) chosen in a language, or null for none. */
export const withStandard = (
  settings: Settings,
  language: string,
  id: string | null,
): Settings => ({ ...settings, standards: { ...settings.standards, [language]: id } });

/**
 * What each difficulty of version 3 is now. It had four: Hard paused after fast lines, as
 * Normal does now, at a faster reading speed, and Expert was all but real time.
 */
const FROM_VERSION_3: Record<string, { id: string; pace?: ReadingPace }> = {
  easy: { id: "easy" },
  normal: { id: "normal" },
  hard: { id: "normal", pace: 0.5 },
  expert: { id: "hard" },
};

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
  // "none", start over under the defaults of today (Proof, and each language's own standard).
  const first = old.version === 1;
  // Games started on Rush before version 5, and nothing tells whether a player chose it or never
  // looked, so it moves to the new default once. Any other mode was a choice.
  const mode = first || (Number(old.version ?? 0) < 5 && old.mode === "rush") ? null : old.mode;
  const standards: Record<string, string | null> = {};
  if (old.standards && typeof old.standards === "object")
    for (const [language, id] of Object.entries(old.standards))
      if (typeof id === "string" || (id === null && !first)) standards[language] = id;
  const paces: Record<string, ReadingPace> = {};
  if (old.paces && typeof old.paces === "object")
    for (const [language, pace] of Object.entries(old.paces))
      if (PACES.includes(pace as ReadingPace)) paces[language] = pace as ReadingPace;
  // Before version 3 the player chose a level, by fruit, which is not a difficulty now: the
  // trial finds theirs.
  const difficulties: Record<string, string> = {};
  if (old.difficulties && typeof old.difficulties === "object")
    for (const [language, id] of Object.entries(old.difficulties)) {
      if (typeof id !== "string") continue;
      const now = Number(old.version) >= 4 ? { id } : FROM_VERSION_3[id];
      if (!now || !difficultyOf(now.id)) continue;
      difficulties[language] = now.id;
      if (now.pace !== undefined) paces[language] ??= now.pace;
    }
  return {
    version: 5,
    mode: MODES.includes(mode as never) ? (mode as Mode) : DEFAULTS.mode,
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
