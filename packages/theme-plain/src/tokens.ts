/**
 * The Plain theme's design tokens. They are kept as data, so the tests can check the
 * contrast of every pair of colors that meet, and turned into CSS by `tokenCss`.
 *
 * No fruit is blue or gray, so mistakes (`bad`) use a cold slate, and the two never clash. The
 * fruit colors are the same in light and dark; they are fills, with dark text on them.
 */
import type { FruitId, ThemeToken, ToneToken } from "@typo-hero/core";

/** A color for each scheme. */
export interface Pair {
  light: string;
  dark: string;
}

export const colors = {
  "--th-bg": { light: "#fbf6ee", dark: "#15121c" },
  "--th-surface": { light: "#fffdf9", dark: "#201b2b" },
  "--th-raised": { light: "#ffffff", dark: "#2b2538" },
  "--th-text": { light: "#1c1727", dark: "#f7f3ff" },
  "--th-muted": { light: "#5c546d", dark: "#b9b0ca" },
  "--th-line": { light: "#8d84a0", dark: "#706689" },
  "--th-focus": { light: "#1f5fd1", dark: "#8fd3ff" },
  "--th-accent": { light: "#08796a", dark: "#3fe0c5" },
  "--th-on-accent": { light: "#ffffff", dark: "#0f1419" },
  "--th-good": { light: "#1d7f3a", dark: "#6ee28a" },
  "--th-bad": { light: "#4a5f85", dark: "#9fb2d8" },
  "--th-leaf": { light: "#3e9a4c", dark: "#6fcf6b" },
} satisfies Partial<Record<ThemeToken, Pair>>;

/** The color of each fruit, and the text color on them all. */
export const fruits = {
  cherry: "#ff5a68",
  plum: "#b98aff",
  lemon: "#ffdc4a",
  orange: "#ff9a3a",
  watermelon: "#58bd6a",
  kumquat: "#ff9433",
  lychee: "#ff6683",
  mangosteen: "#9b69e9",
  mango: "#ffcb3d",
  durian: "#a3b341",
} satisfies Record<FruitId, string>;

export const onFruit = "#15121c";

/**
 * Neon for Last Word, a color for each tone: tungsten white, lime, green, cyan, blue and
 * magenta. They are only ever seen at night, and none is near a fruit's color.
 */
export const tones = {
  "--th-tone-1": "#fdf6e3",
  "--th-tone-2": "#d4ff3a",
  "--th-tone-3": "#22e88c",
  "--th-tone-4": "#3fe0ff",
  "--th-tone-5": "#5f8dff",
  "--th-tone-6": "#ff66ff",
} satisfies Record<ToneToken, string>;

/** At night the page is darker, and the main button white until a sign gives it a color. */
export const night = {
  "--th-bg": "#0f0c1a",
  "--th-accent": "#ece6ff",
  "--th-on-accent": "#15121c",
};

const shadow = "light-dark(rgb(60 30 90 / 0.28), rgb(0 0 0 / 0.6))";

export const other = {
  "--th-font":
    "'Atkinson Hyperlegible Next Variable', 'Sofia Sans', 'Chiron Hei HK', system-ui, sans-serif",
  "--th-font-heading":
    "'Bricolage Grotesque Variable', 'Sofia Sans', 'Chiron Hei HK', system-ui, sans-serif",
  "--th-font-subtitle":
    "'Atkinson Hyperlegible Next Variable', 'Sofia Sans', 'Chiron Hei HK', system-ui, sans-serif",
  "--th-radius": "18px",
  "--th-border": "2px",
  "--th-shadow": `0 14px 34px -14px ${shadow}`,
  "--th-depth": "5px",
  "--th-lift": "4px",
  "--th-motion": "160ms",
  // Overshoots a little, so things settle with a bounce.
  "--th-ease": "cubic-bezier(0.34, 1.56, 0.64, 1)",
} satisfies Partial<Record<ThemeToken, string>>;

/** Every token and its CSS value. */
export function tokenValues(): Record<ThemeToken, string> {
  const values: Record<string, string> = {};
  for (const [token, pair] of Object.entries(colors))
    values[token] = `light-dark(${pair.light}, ${pair.dark})`;
  for (const [fruit, color] of Object.entries(fruits)) {
    values[`--th-fruit-${fruit}`] = color;
    values[`--th-on-fruit-${fruit}`] = onFruit;
  }
  Object.assign(values, other);
  return values as Record<ThemeToken, string>;
}

/** The tokens as a style sheet. With reduced motion, nothing rises or overshoots. */
export function tokenCss(): string {
  const lines = Object.entries(tokenValues()).map(([token, value]) => `  ${token}: ${value};`);
  return [
    ":root {",
    "  color-scheme: light dark;",
    ...lines,
    ...Object.entries(tones).map(([token, color]) => `  ${token}: ${color};`),
    "}",
    // Last Word is always at night: the dark scheme, with a few colors of its own.
    ':root[data-scene="last-word"] {',
    "  color-scheme: dark;",
    ...Object.entries(night).map(([token, color]) => `  ${token}: ${color};`),
    "}",
    "@media (prefers-reduced-motion: reduce) {",
    "  :root { --th-lift: 0px; --th-ease: ease-out; }",
    "}",
  ].join("\n");
}
