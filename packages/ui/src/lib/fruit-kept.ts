/** The fruit each player has collected, kept on the device for each language. */
import { NO_FRUIT, type FruitCounts } from "@typo-hero/core";
import { deviceStore, type Store } from "./settings";

const KEY = "typo-hero:fruit";

const isCounts = (value: unknown): value is FruitCounts =>
  Array.isArray(value) && value.length === 5 && value.every((n) => Number.isInteger(n) && n >= 0);

/** Every language's fruit, by the language's id, keeping only what makes sense. */
function read(store: Store | null): Record<string, FruitCounts> {
  try {
    const stored = JSON.parse(store?.getItem(KEY) ?? "null") as { languages?: object } | null;
    return Object.fromEntries(
      Object.entries(stored?.languages ?? {}).filter((entry): entry is [string, FruitCounts] =>
        isCounts(entry[1]),
      ),
    );
  } catch {
    return {};
  }
}

export const loadFruit = (language: string, store: Store | null = deviceStore()): FruitCounts =>
  read(store)[language] ?? NO_FRUIT;

export function saveFruit(
  language: string,
  counts: FruitCounts,
  store: Store | null = deviceStore(),
) {
  try {
    store?.setItem(
      KEY,
      JSON.stringify({ version: 1, languages: { ...read(store), [language]: counts } }),
    );
  } catch {
    // Storage is full or refused: the fruit simply is not remembered.
  }
}
