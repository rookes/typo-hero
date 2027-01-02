/**
 * Strange typos: ones that a person is unlikely to make. Some are a fair check for a beginner, and a
 * nuisance to anyone else, so they belong only in the two easiest fruits (see `Rule.upToLevel`).
 * Others are for nobody, and are never planted. The signs here come from typos that someone who reads
 * Cantonese subtitles called strange; see docs/rating-plan.md, Strange typos.
 */
import {
  changedRange,
  chars,
  type Level,
  type LineView,
  R,
  type Rule,
  type RuleContext,
  type Target,
} from "@typo-hero/core";
import { CRIES } from "../data";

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

/** A particle is rare when it ends fewer than one clause in this many. */
const RARE = 200;

/** The characters that are only ever heard in rare endings, by a standard's counts. */
const rareIn = new WeakMap<object, Set<string>>();

/** Whether a character is a rare particle, such as 嗬. */
function isRareParticle(ch: string, ctx: RuleContext): boolean {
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

type ChangeFn = Parameters<typeof R.believable>[0];

/**
 * A change without what would put a rare particle in the line. Nobody who hears 可 thinks of 嗬, or
 * takes 家 for 𠺢, however alike they sound or look.
 */
export const noRareParticles =
  (change: ChangeFn): ChangeFn =>
  (t, line, ctx) =>
    change(t, line, ctx).filter(
      ({ replacement }) =>
        !chars(replacement).some((ch) => isRareParticle(ch, ctx) && !t.text.includes(ch)),
    );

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
