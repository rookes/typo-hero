/** The five levels of a typo's rating, and of a run's stages, and their fruit names. */
import { levelOf, type Level } from "@typo-hero/core";
import { m } from "../paraglide/messages.js";

export const LEVELS: readonly Level[] = [1, 2, 3, 4, 5];

const names = [m.level_1_name, m.level_2_name, m.level_3_name, m.level_4_name, m.level_5_name];

export const levelName = (level: Level): string => names[level - 1]!();

/** The fruit of a run's stage, number `stage` (from 1) of `of`: Mango first and Plum last. */
export const stageLevel = (stage: number, of: number): Level =>
  levelOf(of > 1 ? 1 + (4 * (stage - 1)) / (of - 1) : 1);
