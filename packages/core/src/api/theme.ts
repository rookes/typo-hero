/**
 * The theme interface: how the game looks and sounds.
 *
 * A theme supplies design tokens as CSS custom properties, and reacts to game events. The
 * screens use only the tokens, so a theme can restyle everything without touching them.
 *
 * The host element is the play stage. Inside it, the app marks the parts a theme may
 * decorate with `data-part` attributes:
 *
 * - `data-part="media"`: the area showing the video or title card
 * - `data-part="subtitle"`: the subtitle line; each character is a `data-i` span
 * - `data-part="controls"`: the control bar
 */
import type { GameEvents } from "./events";

/** The design tokens every theme must set, on `:root`. */
export const THEME_TOKENS = [
  "--th-bg",
  "--th-surface",
  "--th-text",
  "--th-muted",
  "--th-line",
  "--th-accent",
  "--th-good",
  "--th-bad",
  "--th-focus",
  "--th-font",
  "--th-font-heading",
  "--th-radius",
  "--th-motion",
] as const;

export interface Theme<Host = unknown> {
  apiVersion: 1;
  id: string;
  name: string;
  /** A style sheet that sets every token in THEME_TOKENS, and may style the stage's parts. */
  css: string;
  /** Start reacting to game events on a stage. Returns a function that stops it. */
  attach(events: GameEvents, host: Host): () => void;
}
