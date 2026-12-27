/**
 * What is worth telling about a game: the moments that stand out, how each kind of typo
 * went, and a verdict in words. Worked out from the typo cards, so every mode shares it.
 * Anything with nothing to say is left out.
 */
import { m } from "../paraglide/messages.js";
import type { TypoCard } from "./cards";

/** A moment to show on a card of its own. */
export interface Highlight {
  id: "quickest" | "hardest" | "away";
  label: string;
  /** The big text: a time, or nothing where the fruit says it. */
  value: string | null;
  card: TypoCard;
}

/** The best of a list by a number, first come first served, or null. */
function most<T>(items: readonly T[], of: (item: T) => number): T | null {
  let best: T | null = null;
  for (const item of items) if (best === null || of(item) > of(best)) best = item;
  return best;
}

/** The quickest catch, the hardest catch, and the easiest typo that got away. */
export function highlightsOf(cards: readonly TypoCard[]): Highlight[] {
  const caught = cards.filter((c) => c.mark === "caught");
  const quickest = most(
    caught.filter((c) => c.reaction !== null),
    (c) => -c.reaction!,
  );
  const hardest = most(caught, (c) => c.rating);
  const away = most(
    cards.filter((c) => c.mark === "missed"),
    (c) => -c.rating,
  );
  const list: (Highlight | null)[] = [
    quickest && {
      id: "quickest",
      label: m.highlight_quickest(),
      value: m.seconds({ value: quickest.reaction!.toFixed(1) }),
      card: quickest,
    },
    // With one catch, it is both; once is enough.
    hardest && (hardest !== quickest || caught.length > 1)
      ? { id: "hardest", label: m.highlight_hardest(), value: null, card: hardest }
      : null,
    away && { id: "away", label: m.highlight_away(), value: null, card: away },
  ];
  return list.filter((h) => h !== null);
}

/** How one kind of typo went. */
export interface KindScore {
  kind: string;
  caught: number;
  total: number;
  /** The kind caught best or worst, when there is enough to say so. */
  note: "sharpest" | "blind-spot" | null;
}

/** Fewer typos of a kind than this say nothing about it. */
const ENOUGH = 2;

/** Each kind's catches, best first, with the sharpest and the blind spot picked out. */
export function kindsOf(cards: readonly TypoCard[]): KindScore[] {
  const kinds = new Map<string, KindScore>();
  for (const card of cards) {
    const score = kinds.get(card.kind) ?? { kind: card.kind, caught: 0, total: 0, note: null };
    score.total++;
    if (card.mark !== "missed") score.caught++;
    kinds.set(card.kind, score);
  }
  const share = (k: KindScore) => k.caught / k.total;
  const list = [...kinds.values()].sort((a, b) => share(b) - share(a) || b.total - a.total);
  const telling = list.filter((k) => k.total >= ENOUGH);
  const [first, last] = [telling[0], telling.at(-1)];
  if (first && last && share(first) > share(last)) {
    first.note = "sharpest";
    last.note = "blind-spot";
  }
  return list;
}

/** A few words on how it went, from the accuracy (0 to 1), or null when nothing played. */
export function verdictOf(accuracy: number | null): string {
  if (accuracy === null) return m.results_none_played();
  if (accuracy >= 1) return m.verdict_perfect();
  if (accuracy >= 0.85) return m.verdict_great();
  if (accuracy >= 0.65) return m.verdict_good();
  if (accuracy >= 0.4) return m.verdict_fair();
  if (accuracy > 0) return m.verdict_low();
  return m.verdict_none();
}
