/**
 * The five fruits in use, one for each level of difficulty: the ones the pack being played chose,
 * or the default ones. The app says which pack that is with `useFruits`.
 */
import { DEFAULT_FRUITS, type FruitId, type GamePack, type Level } from "@typo-hero/core";
import { createSubscriber } from "svelte/reactivity";
import { m } from "../paraglide/messages.js";

const NAMES: Record<FruitId, () => string> = {
  cherry: m.fruit_cherry,
  plum: m.fruit_plum,
  lemon: m.fruit_lemon,
  orange: m.fruit_orange,
  watermelon: m.fruit_watermelon,
  kumquat: m.fruit_kumquat,
  lychee: m.fruit_lychee,
  mangosteen: m.fruit_mangosteen,
  mango: m.fruit_mango,
  durian: m.fruit_durian,
};

let current = DEFAULT_FRUITS;

/** Whatever draws a fruit is drawn again when they change. */
let changed = () => {};
const follow = createSubscriber((update) => {
  changed = update;
  return () => (changed = () => {});
});

/** The fruit of a level. */
export function fruitAt(level: Level): FruitId {
  follow();
  return current[level - 1]!;
}

/** Its name, such as "Lychee". */
export const levelName = (level: Level): string => NAMES[fruitAt(level)]();

/**
 * Take on a pack's fruits, or the default ones without a pack. The page's level colors, which every
 * screen and theme reads, become the theme's colors for them.
 */
export function useFruits(
  pack: Pick<GamePack, "fruits"> | null | undefined,
  root: HTMLElement | null = globalThis.document?.documentElement ?? null,
) {
  const next = pack?.fruits ?? DEFAULT_FRUITS;
  const isNew = next !== current;
  current = next;
  current.forEach((fruit, i) => {
    root?.style.setProperty(`--th-level-${i + 1}`, `var(--th-fruit-${fruit})`);
    root?.style.setProperty(`--th-on-level-${i + 1}`, `var(--th-on-fruit-${fruit})`);
  });
  if (isNew) changed();
}
