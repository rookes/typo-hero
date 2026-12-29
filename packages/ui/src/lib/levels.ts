/** The five levels of a typo's rating, and of a run's stages. Their fruits are in ./fruits. */
import { levelOf, type Level } from "@typo-hero/core";

export { levelName } from "./fruits";

export const LEVELS: readonly Level[] = [1, 2, 3, 4, 5];

/** The fruit of a run's stage, number `stage` (from 1) of `of`: the easiest first. */
export const stageLevel = (stage: number, of: number): Level =>
  levelOf(of > 1 ? 1 + (4 * (stage - 1)) / (of - 1) : 1);
