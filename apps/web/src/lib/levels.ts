/** The five levels and their fruit names, from the app text. */
import type { Level } from "@typo-hero/core";
import { m } from "../paraglide/messages.js";

export const LEVELS: readonly Level[] = [1, 2, 3, 4, 5];

const names = [m.level_1_name, m.level_2_name, m.level_3_name, m.level_4_name, m.level_5_name];
const notes = [m.level_1_note, m.level_2_note, m.level_3_note, m.level_4_note, m.level_5_note];

export const levelName = (level: Level): string => names[level - 1]!();
export const levelNote = (level: Level): string => notes[level - 1]!();
