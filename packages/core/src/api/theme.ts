/**
 * The theme interface: how the game looks and sounds.
 *
 * A theme supplies design tokens as CSS custom properties, and reacts to game events. The
 * screens use only the tokens, so a theme can restyle everything without touching them.
 * See docs/write-a-theme.md for a guide.
 *
 * The app marks the parts of each screen a theme may decorate with `data-part` attributes:
 *
 * - `data-part="screen"`: each whole screen, for a backdrop
 * - `data-part="title"`: the title on the title screen
 * - `data-part="title-fruit"`: each of the five fruits on the title screen, inside a button
 *   that shows how many the player has; `data-level` (1 to 5) says which
 * - `data-part="stage"`: the play area, the host that `attach` is given
 * - `data-part="media"`: the area showing the video or title card
 * - `data-part="subtitle"`: the subtitle line; each character is a `data-i` span. The
 *   characters of each word sit together in a `data-word` span, so a word can move as one;
 *   the spaces between words stay outside. A word may carry `data-mark="found"` (a typo
 *   there was caught, and the word reads as it should) or `data-mark="missed"`.
 * - `data-part="controls"`: the control bar
 * - `data-part="next-line"`: the prompt to go on, when a line or a scene's end waits for the player
 * - `data-part="loader"`: the bars that fill in, like a subtitle, while media loads
 * - `data-part="progress"`: the row of clip dots; each dot has `data-clip`, its index
 *
 * The app also sets `data-level` (1 to 5) on the page while a game is played, to the fruit
 * of the typo last caught, and on each found word, to its typo's own. It sets
 * `data-sound="off"` on the page when the player has turned sound off.
 *
 * In Last Word the page has `data-scene="last-word"`, which a theme may give a look of its
 * own, and these marks:
 *
 * - `data-tone` (1 to 6) on the page and on anything with a tone: which tone color it takes
 * - `data-part="sign"`: a run of particles, with `data-lit`: `on` once named on a first
 *   guess, `dim` when typed or named later, `off` when not named
 *
 * A button that leads to a scene has `data-part="gate"`, and `data-to` with the scene's name,
 * so it can hint at where it goes. `data-going` marks one that was pressed.
 *
 * Some buttons say what a press does in `data-press`, so it can sound or feel different:
 * `start` for one that starts a game or its media, `key` and `erase` for a keypad's.
 */
import type { GameEvents } from "./events";
import { FRUITS } from "./fruit";

/** A color for each fruit, and for the text on it. */
const fruitTokens = FRUITS.flatMap(
  (fruit) => [`--th-fruit-${fruit}`, `--th-on-fruit-${fruit}`] as const,
);

/**
 * The design tokens every theme must set, on `:root`.
 *
 * Colors must work in light and dark (CSS `light-dark()` is the simplest way):
 *
 * - `bg`, `surface` and `raised` are the page, panels, and things that stand up from them.
 * - `text` and `muted` are for text on any of those three.
 * - `line` draws borders, `focus` the focus ring; both must stand out from `bg`.
 * - `accent` fills the main button until a fruit is caught; `on-accent` is text on it.
 * - `good` and `bad` mark right and wrong, as text on `bg`.
 * - `leaf` colors the leaves and stems of the fruit icons.
 * - `fruit-cherry` and the rest color each fruit in `FRUITS`. They are fills; text on them uses
 *   the matching `on-fruit` color.
 *
 * A theme reads five more but never sets them: `level-1` to `level-5`, each with its `on-level`,
 * which the app points at the fruits of the pack being played, easiest first.
 *
 * The rest:
 *
 * - `font` is for text, `font-heading` for titles and buttons, `font-subtitle` for subtitles.
 * - `radius` rounds corners; `border` is the width of borders.
 * - `shadow` is a box shadow for raised panels.
 * - `depth` is how far a button stands up from the page; pressing it sinks it that far.
 *   `lift` is how far it rises under the pointer.
 * - `motion` is the length of small movements, and `ease` their easing.
 */
export const THEME_TOKENS = [
  "--th-bg",
  "--th-surface",
  "--th-raised",
  "--th-text",
  "--th-muted",
  "--th-line",
  "--th-focus",
  "--th-accent",
  "--th-on-accent",
  "--th-good",
  "--th-bad",
  "--th-leaf",
  ...fruitTokens,
  "--th-font",
  "--th-font-heading",
  "--th-font-subtitle",
  "--th-radius",
  "--th-border",
  "--th-shadow",
  "--th-depth",
  "--th-lift",
  "--th-motion",
  "--th-ease",
] as const;

/**
 * Optional tokens: a color for each tone, in the order of a particle chart's columns. They
 * are drawn as text and lines on the dark `bg`, `surface` and `raised`. Keep them apart from
 * the fruit colors, which mean difficulty. Default: `accent` for every tone.
 */
export const TONE_TOKENS = [
  "--th-tone-1",
  "--th-tone-2",
  "--th-tone-3",
  "--th-tone-4",
  "--th-tone-5",
  "--th-tone-6",
] as const;

export type ToneToken = (typeof TONE_TOKENS)[number];

export type ThemeToken = (typeof THEME_TOKENS)[number];

/** A scene the player is on the way to: a part of the app with a look of its own. */
export interface SceneTrip {
  /** The scene, as the page's `data-scene` will name it. */
  scene: string;
  /** The name of the place, to show on arrival. */
  name: string;
  /** Things to pass on the way, such as particles, each with its `data-tone` if it has one. */
  sights: readonly { text: string; tone?: number }[];
  /** The language of the sights. */
  lang?: string;
}

export interface Theme<Host = unknown> {
  apiVersion: 3;
  id: string;
  name: string;
  /** A style sheet that sets every token in THEME_TOKENS, and may decorate the parts. */
  css: string;
  /**
   * Start reacting to game events on a stage (`data-part="stage"`), with drawings and
   * sounds. Returns a function that stops it and removes anything it added. Feedback must not
   * block input. Movement should end within 400 ms; a splash or color change may fade for up
   * to a second. Marks the app asks for (`data-mark`) stay with their words.
   */
  attach(events: GameEvents, host: Host): () => void;
  /**
   * Optional: decorate the title screen, given its element (`data-part="screen"`), which holds
   * the title and its five fruits (`data-part="title-fruit"`). It may animate the backdrop and
   * let the fruits be played with. Returns a function that stops it and removes anything it
   * added. Movement must stop for players who prefer reduced motion.
   */
  attachTitle?(host: Host): () => void;
  /**
   * Optional: give the app's controls feedback of their own, such as a sound for each press, on
   * every screen (`host` is the page's body). Returns a function that stops it. It must change
   * nothing about what the controls do.
   */
  attachControls?(host: Host): () => void;
  /**
   * Optional: take the player to a scene. Cover the page (`host` is its body), call `change`
   * once while it is covered, which puts the scene in place, then uncover it. Resolves when
   * nothing covers the page. It may take up to three seconds, but a tap or a key must cut it
   * short, and with reduced motion it must only fade.
   */
  enterScene?(host: Host, trip: SceneTrip, change: () => void): Promise<void>;
  /** Optional: the way back out of a scene, which should be quick. It works as `enterScene`. */
  leaveScene?(host: Host, scene: string, change: () => void): Promise<void>;
}
