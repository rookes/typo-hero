/**
 * The particles each player has named by ear, kept on the device for each standard, and how
 * many a story holds. The core works out what a round adds (see its `createLastWord`).
 */
import type { ParticleHistory } from "@typo-hero/core";
import { deviceStore, type Store } from "./settings";

const KEY = "typo-hero:particles";

/** Every standard's history, by the standard's id, keeping only what makes sense. */
function read(store: Store | null): Record<string, ParticleHistory> {
  try {
    const stored = JSON.parse(store?.getItem(KEY) ?? "null") as {
      standards?: Record<string, Record<string, { named?: unknown; missed?: unknown } | null>>;
    } | null;
    const out: Record<string, ParticleHistory> = {};
    for (const [standard, particles] of Object.entries(stored?.standards ?? {})) {
      const history: ParticleHistory = {};
      for (const [text, past] of Object.entries(particles ?? {}))
        if (Number.isInteger(past?.named) && (past!.named as number) >= 0)
          history[text] = { named: past!.named as number, missed: past!.missed === true };
      out[standard] = history;
    }
    return out;
  } catch {
    return {};
  }
}

export const loadParticles = (
  standard: string,
  store: Store | null = deviceStore(),
): ParticleHistory => read(store)[standard] ?? {};

export function saveParticles(
  standard: string,
  history: ParticleHistory,
  store: Store | null = deviceStore(),
) {
  try {
    const standards = { ...read(store), [standard]: history };
    store?.setItem(KEY, JSON.stringify({ version: 1, standards }));
  } catch {
    // Storage is full or refused: the chart simply is not remembered.
  }
}

/** True once a particle has been named on a first guess. */
export const isNamed = (history: ParticleHistory, text: string): boolean =>
  (history[text]?.named ?? 0) > 0;
