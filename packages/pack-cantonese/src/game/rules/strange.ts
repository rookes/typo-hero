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

/** Particles that are everyday words as well: 呢 in 呢度, 咩 in 做咩, and 嘅 between two words. */
const WORDS_TOO = [..."嘅呢咩"];

/** Whether a word or character is a particle and nothing else, such as 喇. */
export const onlyParticle = (word: string) => PARTICLES.includes(word) && !WORDS_TOO.includes(word);

/**
 * Whether the character at a place is a particle, as both are in 嚟啦嚟啦. One with more of its word
 * after it is not (啦啦聲, 喇叭), though 嘅 always is (嘅嘢).
 */
export function isParticle(at: number, line: LineView): boolean {
  if (!PARTICLES.includes(line.chars[at]!)) return false;
  const rest = line.chars.slice(at, line.tokenAt(at)?.end ?? at);
  return line.chars[at] === "嘅" || rest.every((ch) => PARTICLES.includes(ch));
}

type ChangeFn = Parameters<typeof R.believable>[0];

/**
 * A change without what would write a word as a particle. Those belong to Last Word, and nobody who
 * hears 攞 thinks of 囖, or takes 過 for 喎, however alike they sound or look.
 */
export const noParticles =
  (change: ChangeFn): ChangeFn =>
  (t, line, ctx) =>
    change(t, line, ctx).filter(({ replacement }) =>
      chars(replacement).every((ch) => !onlyParticle(ch) || t.text.includes(ch)),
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
