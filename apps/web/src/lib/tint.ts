/**
 * The page's fruit color during play: that of the typo caught last, so the stage takes on
 * what the player finds. It starts on the theme's accent.
 */
import type { GameEvents, Level } from "@typo-hero/core";

/** Keep an element's `data-level` on the last typo caught. Returns a function to stop. */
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
