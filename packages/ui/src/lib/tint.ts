/**
 * The page's fruit color during play, kept on an element's `data-level`. Each function returns
 * another that stops it.
 */
import type { GameEventMap, GameEvents, Level } from "@typo-hero/core";
import { stageLevel } from "./levels";

/** Follow the typo caught last, so the page takes on what the player finds. */
export function followCatches(events: GameEvents, element: HTMLElement): () => void {
  const follow = ({ level }: { level: Level }) => {
    element.dataset.level = String(level);
  };
  events.on("hit", follow);
  events.on("catch", follow);
  return () => {
    events.off("hit", follow);
    events.off("catch", follow);
  };
}

/** Follow the run's stages, from the easiest fruit at the first to the hardest at the last. */
export function followStages(events: GameEvents, element: HTMLElement): () => void {
  const follow = ({ stage, of }: Pick<GameEventMap["stage"], "stage" | "of">) => {
    element.dataset.level = String(stageLevel(stage, of));
  };
  follow({ stage: 1, of: 1 });
  events.on("stage", follow);
  return () => events.off("stage", follow);
}
