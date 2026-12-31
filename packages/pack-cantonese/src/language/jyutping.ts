/**
 * Jyutping, the romanisation the Cantonese dictionary writes readings in: how a syllable
 * splits into its initial, final and tone, and how easily two syllables are confused.
 *
 * A syllable's confusion cost is a weighted sum of how alike its initials, finals and tones
 * are. The costs are facts about how Cantonese is heard, kept here as data. They come from
 * cantocaptions-proofread (config/confusions.toml), where they were seeded from a
 * proofreader's list of sound-alikes and then measured against 1,092 syllables that two
 * speech recognisers mistook for others.
 */
import type { SoundIndex } from "@typo-hero/core";

/** A syllable in parts: "gwong2" is "gw" + "ong" + "2". */
export interface Syllable {
  initial: string;
  final: string;
  tone: string;
}

// Longest first, so "gw" is found before "g".
const INITIALS = ["gw", "kw", "ng", "b", "p", "m", "f", "d", "t", "n", "l", "g", "k", "h"]
  .concat(["w", "z", "c", "s", "j"])
  .sort((a, b) => b.length - a.length);

// Sound searches compare the same few thousand syllables again and again, so each
// syllable's parts and each pair of finals' cost are worked out once.
const parts = new Map<string, Syllable | null>();

/** Costs by the first of a pair, then the second: quicker than joining the two into a key. */
type PairCosts = Map<string, Map<string, number>>;
const costOf = (costs: PairCosts, a: string, b: string) => costs.get(a)?.get(b);
function setCost(costs: PairCosts, a: string, b: string, cost: number) {
  const row = costs.get(a);
  if (row) row.set(b, cost);
  else costs.set(a, new Map([[b, cost]]));
}

/** A syllable's parts, or null when it is not Jyutping. */
export function splitSyllable(syllable: string): Syllable | null {
  let found = parts.get(syllable);
  if (found === undefined) parts.set(syllable, (found = split(syllable)));
  return found;
}

function split(syllable: string): Syllable | null {
  const m = /^([a-z]+)([1-6])$/.exec(syllable);
  if (!m) return null;
  const [, body, tone] = m as unknown as [string, string, string];
  // The syllabic nasals 唔 m4 and 吳 ng4 have no initial.
  if (body === "m" || body === "ng") return { initial: "", final: body, tone };
  const initial = INITIALS.find((i) => body.startsWith(i) && body.length > i.length) ?? "";
  const final = body.slice(initial.length);
  return /^(aa|a|eo|oe|e|i|o|u|yu)(i|u|m|n|ng|p|t|k)?$/.test(final)
    ? { initial, final, tone }
    : null;
}

/** How much each part counts towards a syllable's cost. */
export const WEIGHTS = { initial: 0.35, final: 0.4, tone: 0.25 };

/** Sets of initials, finals and tones that are easily confused, with the cost within each set. */
// prettier-ignore
export const CONFUSIONS = {
  initial: [
    ["n l", 0.1], ["ng ", 0.1], ["c z s", 0.35], ["d t", 0.3], ["m n", 0.4], ["g gw", 0.3],
    ["k kw", 0.3], ["g k", 0.4], ["b p", 0.4], ["h f", 0.5], ["j ", 0.4], ["w ", 0.4],
    ["d l", 0.6], ["d z", 0.5], ["h ", 0.35], ["j z", 0.5], ["b f", 0.6], ["ng w", 0.6],
    ["g ng", 0.6], ["t l", 0.7],
  ],
  final: [
    ["ok o ou", 0.3], ["yu yun", 0.3], ["ik ek ak at eot", 0.35], ["ip it", 0.3],
    ["ak ap at", 0.3], ["aak aap aat", 0.3], ["an ang", 0.3], ["aan aang", 0.3],
    ["on ong", 0.3], ["m ng", 0.15], ["ik ing", 0.4], ["uk ung", 0.4], ["ak ang", 0.4],
    ["au ou", 0.5], ["ei eoi", 0.5], ["ai ei", 0.5],
  ],
  tone: [
    ["3 6", 0.1], ["1 3", 0.3], ["2 4", 0.5], ["2 5", 0.35], ["5 6", 0.35], ["4 6", 0.4],
    ["2 6", 0.4], ["1 6", 0.6], ["2 3", 0.6], ["1 2", 0.6], ["4 5", 0.6],
  ],
} as const satisfies Record<string, readonly (readonly [string, number])[]>;

/** Costs for finals that no set lists, from how their vowels and endings compare. */
export const FINAL_FALLBACK = {
  /** Finals that differ only in a short or long a: am and aam. */
  shortLongA: 0.3,
  /** The same vowel, both ending in p, t or k. */
  sameVowelStop: 0.45,
  /** The same vowel, both ending in m, n or ng. */
  sameVowelNasal: 0.45,
  /** The same vowel, otherwise. */
  sameVowel: 0.6,
};

/** Each pair's cost within one part, from its sets: the cheapest set that holds both. */
function pairCosts(sets: readonly (readonly [string, number])[]) {
  const costs: PairCosts = new Map();
  for (const [list, cost] of sets) {
    // A set is written with spaces between its members; a trailing space is "no initial".
    const members = list.split(" ");
    for (const a of members)
      for (const b of members)
        if (a !== b) setCost(costs, a, b, Math.min(cost, costOf(costs, a, b) ?? 1));
  }
  return costs;
}
const initialCosts = pairCosts(CONFUSIONS.initial);
const finalCosts = pairCosts(CONFUSIONS.final);
const toneCosts = pairCosts(CONFUSIONS.tone);

const VOWEL = /^(aa|a|eo|oe|e|i|o|u|yu)/;
function finalCost(a: string, b: string): number {
  if (a === b) return 0;
  let cost = costOf(finalCosts, a, b);
  if (cost === undefined) setCost(finalCosts, a, b, (cost = unlistedFinalCost(a, b)));
  return cost;
}

/** The cost of two finals no set lists. */
function unlistedFinalCost(a: string, b: string): number {
  const va = VOWEL.exec(a)?.[0] ?? a;
  const vb = VOWEL.exec(b)?.[0] ?? b;
  const ea = a.slice(va.length);
  const eb = b.slice(vb.length);
  if (ea === eb && new Set([va, vb]).size === 2 && [va, vb].every((v) => v === "a" || v === "aa"))
    return FINAL_FALLBACK.shortLongA;
  if (va !== vb) return 1;
  if (/^[ptk]$/.test(ea) && /^[ptk]$/.test(eb)) return FINAL_FALLBACK.sameVowelStop;
  if (/^(m|n|ng)$/.test(ea) && /^(m|n|ng)$/.test(eb)) return FINAL_FALLBACK.sameVowelNasal;
  return FINAL_FALLBACK.sameVowel;
}

const part = (costs: PairCosts, a: string, b: string) => (a === b ? 0 : (costOf(costs, a, b) ?? 1));

/** How easily two syllables are confused, from 0 (the same) to 1 (nothing alike). */
export function syllableCost(a: string, b: string): number {
  if (a === b) return 0;
  const x = splitSyllable(a);
  const y = splitSyllable(b);
  if (!x || !y) return 1;
  return (
    WEIGHTS.initial * part(initialCosts, x.initial, y.initial) +
    WEIGHTS.final * finalCost(x.final, y.final) +
    WEIGHTS.tone * part(toneCosts, x.tone, y.tone)
  );
}

/** The tones close enough to each tone to be searched: those that some set lists with it. */
const closeTones: Record<string, string[]> = {};
for (const t of "123456") closeTones[t] = [..."123456"].filter((u) => part(toneCosts, t, u) < 1);

/** The most tone patterns one sound search looks at. */
const MOST_PATTERNS = 128;

/**
 * Groups words by their number of syllables and their tones, such as "2:56" for 老祖, since
 * a mishearing usually keeps the tones or swaps them for close ones. A search looks at the
 * patterns made of close tones, cheapest first.
 */
export const toneIndex: SoundIndex = {
  key: (syllables) => syllables.length + ":" + syllables.map((s) => s.slice(-1)).join(""),
  nearby(options) {
    let patterns: [string, number][] = [["", 0]];
    for (const readings of options) {
      const tones = new Map<string, number>();
      for (const r of readings)
        for (const t of closeTones[r.slice(-1)] ?? [])
          tones.set(t, Math.min(tones.get(t) ?? 1, part(toneCosts, r.slice(-1), t)));
      patterns = patterns
        .flatMap(([p, c]) => [...tones].map(([t, tc]) => [p + t, c + tc] as [string, number]))
        .sort((a, b) => a[1] - b[1])
        .slice(0, MOST_PATTERNS);
    }
    return patterns.map(([p]) => options.length + ":" + p);
  },
};
