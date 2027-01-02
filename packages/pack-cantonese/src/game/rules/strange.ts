/**
 * Strange typos: ones that a person is unlikely to make. Some are a fair check for a beginner, and a
 * nuisance to anyone else, so they belong only in the two easiest fruits (see `Rule.upToLevel`).
 * Others are for nobody, and are never planted. The signs here come from typos that someone who reads Cantonese subtitles called strange; see
 * docs/rating-plan.md, Strange typos.
 */
import {
  changedRange,
  chars,
  type Level,
  type LineView,
  type Rule,
  type RuleContext,
  type Target,
} from "@typo-hero/core";
import { CRIES, PARTICLES } from "../data";

/** The hardest fruit that strange typos are planted in. */
export const STRANGE_UP_TO: Level = 2;

type Strange = Extract<Rule["upToLevel"], (...args: never[]) => unknown>;

/**
 * Two characters or more at once, put in, left out or written as others that neither sound nor look
 * like them. Each character is a syllable, so nobody misses two.
 */
export const ifSeveral: Strange = ({ text }, { replacement }) => {
  const range = changedRange(text, replacement);
  if (!range) return undefined;
  const taken = range.to - range.from;
  const put = chars(replacement).length - chars(text).length + taken;
  return Math.max(taken, put) > 1 ? STRANGE_UP_TO : undefined;
};

/** A particle is hardly ever used in place of another that ends this many times as many clauses. */
const HARDLY_USED = 20;

/** The particles around a place, as one ending: 㗎喇, for either of its characters. */
function endingAt(t: Target, line: LineView, now: string): string {
  const isParticle = (at: number) => PARTICLES.includes(line.chars[at] ?? "\n");
  let [from, to] = [t.start, t.end];
  while (isParticle(from - 1)) from--;
  while (isParticle(to)) to++;
  return [...line.chars.slice(from, t.start), now, ...line.chars.slice(t.end, to)].join("");
}

/**
 * Whether a particle would be written as one that hardly ever ends a clause, such as 嗱 for 喇. Those
 * belong in Last Word, so no fruit holds them.
 */
export function isHardlyUsed(t: Target, now: string, line: LineView, ctx: RuleContext): boolean {
  const counts = ctx.standard.particles?.counts;
  if (!counts || !PARTICLES.includes(t.text)) return false;
  const isFewer = (is: string, was: string) => (counts[is] ?? 0) * HARDLY_USED < (counts[was] ?? 0);
  // By itself, and as part of its ending: 𠺢 is only said in 𠺢嘛, and not every ending is counted.
  return isFewer(now, t.text) || isFewer(endingAt(t, line, now), endingAt(t, line, t.text));
}

/** A particle is rare when it ends fewer than one clause in this many. */
const RARE = 200;

/** The characters that are only ever heard in rare endings, by a standard's counts. */
const rareIn = new WeakMap<object, Set<string>>();

/**
 * Whether a character is a rare particle, such as 嗬. Nobody who hears 可 thinks of one, however alike
 * they sound.
 */
export function isRareParticle(ch: string, ctx: RuleContext): boolean {
  const counts = ctx.standard.particles?.counts;
  if (!counts) return false;
  let rare = rareIn.get(counts);
  if (!rare) {
    const all = Object.values(counts).reduce((sum, n) => sum + n, 0);
    const heard = Object.keys(counts).flatMap(chars);
    rare = new Set(heard.filter((ending) => (counts[ending] ?? 0) * RARE < all));
    rareIn.set(counts, rare);
  }
  return rare.has(ch);
}

/**
 * Whether a place is in a cry, such as 嘿 or 哎吔. People write those as they like, so they get no
 * typos of sound or shape. The dictionary's own are often words as well (唔, 頂), so they count only
 * where they stand by themselves.
 */
export function isCry(t: Target, line: LineView): boolean {
  const token = line.tokenAt(t.start);
  if (!token || !line.clauseStartsAt(token.start)) return false;
  if (CRIES.includes(token.text)) return true;
  return line.clauseEndsAt(token.end) && line.lexicon.hasTag(token.text, "interjection");
}
