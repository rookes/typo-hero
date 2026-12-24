/** The five levels of a typo's rating, and their fruit names. */
import type { Level } from "@typo-hero/core";
import { m } from "../paraglide/messages.js";

export const LEVELS: readonly Level[] = [1, 2, 3, 4, 5];

const names = [m.level_1_name, m.level_2_name, m.level_3_name, m.level_4_name, m.level_5_name];

export const levelName = (level: Level): string => names[level - 1]!();
