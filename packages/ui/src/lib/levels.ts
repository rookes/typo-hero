/** The five levels of a typo's rating, and of a run's stages. Their fruits are in ./fruits. */
import type { Level } from "@typo-hero/core";

export { stageLevel } from "@typo-hero/core";
export { levelName } from "./fruits";

export const LEVELS: readonly Level[] = [1, 2, 3, 4, 5];
