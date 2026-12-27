/**
 * How the app words the three kinds of difficulty: the player's (Easy, Normal and Hard), and a
 * clip's own rating (Gentle to Intense). A typo's is a fruit: see ./levels. What each one
 * means is the core's business; only the names and notes are here, and the steps the player
 * may set their reading speed to.
 */
import {
  DIFFICULTIES,
  levelOf,
  paceSpeed,
  type Difficulty,
  type GamePack,
  type MaterialRating,
  type ReadingPace,
} from "@typo-hero/core";
import { m } from "../paraglide/messages.js";

export { DIFFICULTIES };

const WORDS: Record<string, { name: () => string; note: () => string }> = {
  easy: { name: m.difficulty_easy, note: m.difficulty_easy_note },
  normal: { name: m.difficulty_normal, note: m.difficulty_normal_note },
  hard: { name: m.difficulty_hard, note: m.difficulty_hard_note },
};

export const difficultyName = (id: string): string => WORDS[id]?.name() ?? id;
export const difficultyNote = (id: string): string => WORDS[id]?.note() ?? "";

/** The difficulty with an id, or null when it is not one of ours. */
export const difficultyOf = (id: string | null | undefined): Difficulty | null =>
  DIFFICULTIES.find((d) => d.id === id) ?? null;

/** The reading speeds a player can choose, slowest first. Normal's own is one of them. */
export const PACES: readonly ReadingPace[] = [-0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1];

/** The reading speed a difficulty pauses to suit, or null when it waits or never pauses. */
export const readingPace = ({ pace }: Difficulty): ReadingPace | null =>
  typeof pace === "number" ? pace : null;

/**
 * The difficulty to play: the chosen one, at the reading speed the player set for themselves
 * if they set one and the difficulty has one.
 */
export const withPace = (difficulty: Difficulty, pace: ReadingPace | undefined): Difficulty =>
  pace === undefined || readingPace(difficulty) === null ? difficulty : { ...difficulty, pace };

/** A reading speed in the pack's own units, such as "2 characters a second". */
export function paceName({ reading }: Pick<GamePack, "reading">, pace: ReadingPace): string {
  if (!reading) return "";
  const speed = String(Math.round(paceSpeed(reading, pace) * 100) / 100);
  return reading.unit === "words" ? m.pace_words({ speed }) : m.pace_characters({ speed });
}

const CLIPS = [m.clip_1, m.clip_2, m.clip_3, m.clip_4, m.clip_5];

/** A clip's rating in a word, from "Gentle" to "Intense". */
export const clipName = ({ rating }: Pick<MaterialRating, "rating">): string =>
  CLIPS[levelOf(rating) - 1]!();
