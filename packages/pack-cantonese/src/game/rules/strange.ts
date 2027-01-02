/**
 * Strange typos: ones that a person is unlikely to make. They are a fair check for a beginner, and a
 * nuisance to anyone else, so they belong only in the two easiest fruits (see `Rule.upToLevel`). The
 * signs here come from typos that someone who reads Cantonese subtitles called strange; see
 * docs/rating-plan.md, Strange typos.
 */
import {
  changedRange,
  chars,
  type Level,
  type LineView,
  type Rule,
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

/** A particle is hardly used in place of another that ends this many times as many clauses. */
const HARDLY_USED = 20;

/** The particles around a place, as one ending: 㗎喇, for either of its characters. */
function endingAt(t: Target, line: LineView, now: string): string {
  const isParticle = (at: number) => PARTICLES.includes(line.chars[at] ?? "\n");
  let [from, to] = [t.start, t.end];
  while (isParticle(from - 1)) from--;
  while (isParticle(to)) to++;
  return [...line.chars.slice(from, t.start), now, ...line.chars.slice(t.end, to)].join("");
}

/** A particle written as one that hardly ever ends a clause, such as 嗱 for 喇. */
export const ifHardlyUsed: Strange = (t, { replacement }, line, ctx) => {
  const counts = ctx.standard.particles?.counts;
  if (!counts || !PARTICLES.includes(t.text)) return undefined;
  const [was, now] = [t.text, replacement].map((ch) => counts[endingAt(t, line, ch)] ?? 0);
  return now! * HARDLY_USED < was! ? STRANGE_UP_TO : undefined;
};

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
