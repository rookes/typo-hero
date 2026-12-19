/**
 * The typo engine: runs a language pack's rules over a line, rates every edit they suggest,
 * and picks one at random, leaning toward the kinds and difficulty the player asked for.
 */
import type { Edit, LineView, RawEdit, Rule, RuleContext } from "./api/game-pack";
import { applyEdit, type Change, isValid, tighten } from "./edits";
import type { PackSetup } from "./load";
import { buildCorpus, readLine, segmentWords } from "./parse";
import { createRandom, type Rng, weightedPick } from "./random";
import { originalWord, shownWord } from "./rulekit";
import { rateEdit, runRule } from "./rules";
import type { Cue } from "./subtitles";
import { chars, clamp, isLetter } from "./text";

/** Letters and digits per second. */
export function readingSpeed(cue: Cue): number {
  const n = chars(cue.text).filter((ch) => isLetter(ch)).length;
  return n / Math.max(0.5, cue.end - cue.start);
}

/** What rules see besides the line, minus the random source, worked out once per track. */
export type TrackContext = Omit<RuleContext, "rng">;

/** Work shared by every rule, done once per track: its corpus and usual reading speed. */
export function prepareTrack(setup: PackSetup, cues: readonly Cue[]): TrackContext {
  const speeds = cues.map(readingSpeed).sort((a, b) => a - b);
  const { pack, language, lexicon, measures, standard } = setup;
  return {
    pack,
    language,
    lexicon,
    measures,
    standard,
    corpus: buildCorpus(
      cues,
      (text) => language.segment?.(text) ?? segmentWords(text, language.code),
    ),
    medianSpeed: speeds[Math.floor(speeds.length / 2)] || 1,
  };
}

/**
 * Every valid typo the pack's rules suggest for a line, rated and without duplicates. When
 * two rules make the same change, the earlier rule wins. A change that leaves the line still
 * correct under the standard, or that corrects a spelling the standard rejects, is not a
 * typo, so it is left out. Pass `rules` to try only some.
 */
export function candidates(
  cue: Cue,
  ctx: TrackContext,
  rng: Rng,
  options: { rules?: readonly Rule[] } = {},
): Edit[] {
  const { line, edits } = suggestions(cue, ctx, rng, options);
  return edits.filter((edit) => isTypo(edit, line, ctx));
}

/**
 * Every change the rules suggest, rated and without duplicates, before the standard is
 * asked whether each one is really a typo. That question costs the most, so planting a typo
 * asks it only of the change it picks.
 */
function suggestions(
  cue: Cue,
  ctx: TrackContext,
  rng: Rng,
  { rules }: { rules?: readonly Rule[] },
): { line: LineView; edits: Edit[] } {
  const { pack } = ctx;
  const line = readLine(cue, ctx.language, ctx.lexicon);
  const runCtx: RuleContext = { ...ctx, rng };
  const seen = new Set<string>();
  const edits: Edit[] = [];
  for (const rule of rules ?? pack.rules) {
    for (const suggested of runRule(rule, line, runCtx)) {
      const raw = { ...suggested, replacement: restyle(suggested.replacement, line) };
      if (!isValid(cue.text, raw)) continue;
      const edit = tighten(cue.text, raw);
      const key = applyEdit(cue.text, edit);
      if (seen.has(key)) continue; // two routes to the same shown line
      seen.add(key);
      // Difficulty is the game pack's alone: its kind's or rule's parts, plus its `adjust`.
      edits.push({ ...edit, ...rating(rule, edit, line, runCtx) });
    }
  }
  return { line, edits };
}

/** An edit's rating, from 1 to 5 in tenths, with the parts that add up to it. */
function rating(rule: Rule | null, edit: RawEdit, line: LineView, ctx: RuleContext) {
  const { parts, factorValues } = rateEdit(rule, ctx.pack, edit, line, ctx);
  const total = parts.reduce((sum, p) => sum + p.amount, 0);
  return {
    difficulty: Math.round(clamp(total, 1, 5) * 10) / 10,
    difficultyParts: parts,
    factorValues,
  };
}

/**
 * Rate any change to a line as the pack would rate a typo of that kind, whether or not a
 * rule would make it: for tools that compare ratings, such as "bust" and "bdt" for "but".
 * Name a rule to use its own parts, if it has any.
 */
export function rateChange(
  cue: Cue,
  change: Change & { kind: string; rule?: string },
  ctx: TrackContext,
): Pick<Edit, "difficulty" | "difficultyParts" | "factorValues"> {
  const line = readLine(cue, ctx.language, ctx.lexicon);
  const rule = (change.rule && ctx.pack.rules.find((r) => r.id === change.rule)) || null;
  const edit: RawEdit = {
    start: change.start,
    end: change.end,
    replacement: change.replacement,
    kind: change.kind,
    rule: change.rule ?? "",
    note: "",
    weight: 1,
    features: {},
  };
  return rating(rule, edit, line, { ...ctx, rng: createRandom(1) });
}

/**
 * Whether a change makes a typo: the line no longer counts as the same under the standard,
 * and the change does not correct a spelling the standard rejects.
 */
const isTypo = (edit: Edit, line: LineView, ctx: TrackContext): boolean =>
  !ctx.standard.same(line.text, applyEdit(line.text, edit)) && !correctsTheLine(edit, line, ctx);

/**
 * Write a replacement in the line's own style: a character with variants (such as a straight
 * or curly apostrophe) becomes the variant the line already uses, if it uses one.
 */
function restyle(replacement: string, line: LineView): string {
  if (!replacement) return replacement;
  let out = "";
  for (const ch of chars(replacement)) {
    const group = line.lexicon.characterVariantsOf(ch);
    const keep = !group || line.chars.includes(ch);
    out += (!keep && line.chars.find((c) => group.includes(c))) || ch;
  }
  return out;
}

/**
 * True when an edit turns a word the standard rejects into its accepted spelling, which
 * corrects the line instead of breaking it.
 */
function correctsTheLine(edit: RawEdit, line: LineView, ctx: TrackContext): boolean {
  const was = originalWord(edit, line);
  const now = shownWord(edit, line);
  return !!was && !!now && ctx.standard.corrects(was, now);
}

/** How well a difficulty fits the target: 1 on target, falling off on either side. */
export const fit = (difficulty: number, target: number | null): number =>
  target == null ? 1 : Math.exp(-((difficulty - target) ** 2) / (2 * 0.8 * 0.8));

export interface PickOptions {
  /** Only these kinds; all kinds when left out. */
  kinds?: readonly string[] | null;
  /** The difficulty to aim for. */
  target?: number | null;
  rng: Rng;
}

/**
 * Choose one edit. A kind is chosen first, so a kind with many candidates (such as dropping
 * any letter) does not crowd out the rest. Then an edit of that kind is chosen.
 */
export function pick(
  cands: readonly Edit[],
  { kinds = null, target = null, rng }: PickOptions,
): Edit | null {
  const allowed = kinds ? cands.filter((c) => kinds.includes(c.kind)) : cands;
  const byKind = new Map<string, Edit[]>();
  for (const c of allowed) {
    const group = byKind.get(c.kind);
    if (group) group.push(c);
    else byKind.set(c.kind, [c]);
  }
  // A kind whose best candidate is implausible or off-target is chosen less often.
  const group = weightedPick(
    [...byKind.values()],
    (g) => Math.max(...g.map((c) => Math.min(1, c.weight) * fit(c.difficulty, target))),
    rng,
  );
  return group ? weightedPick(group, (c) => c.weight * fit(c.difficulty, target), rng) : null;
}

/**
 * Plant one typo in a line, or return null if no rule applies. A picked change that turns out
 * not to be a typo is set aside and the pick made again, which gives each real typo the same
 * chance as picking among real typos only.
 */
export function plantTypo(cue: Cue, ctx: TrackContext, options: PickOptions): Edit | null {
  const { line, edits } = suggestions(cue, ctx, options.rng, {});
  let left = edits;
  for (;;) {
    const edit = pick(left, options);
    if (!edit || isTypo(edit, line, ctx)) return edit;
    left = left.filter((e) => e !== edit);
  }
}

/**
 * Check a rule against its own `examples` and `never` lines. Returns a list of problems in
 * plain words, empty when all is well. The tests run this for every rule in every pack.
 */
export function checkRule(rule: Rule, ctx: TrackContext): string[] {
  const problems: string[] = [];
  const shownFor = (text: string) =>
    candidates({ text, start: 0, end: 3 }, ctx, createRandom(1), { rules: [rule] }).map((e) =>
      applyEdit(text, e),
    );
  const list = (x: string | string[]) => (Array.isArray(x) ? x : [x]);
  for (const [input, outputs] of Object.entries(rule.examples ?? {})) {
    const shown = shownFor(input);
    for (const out of list(outputs)) {
      if (!shown.includes(out))
        problems.push(
          `"${input}" should be able to become "${out}", but the rule offered: ${shown.slice(0, 8).join(" / ") || "nothing"}`,
        );
    }
  }
  const never = rule.never ?? [];
  const pairs: [string, string[] | null][] = Array.isArray(never)
    ? never.map((input) => [input, null])
    : Object.entries(never).map(([input, banned]) => [input, list(banned)]);
  for (const [input, banned] of pairs) {
    const shown = shownFor(input);
    if (banned == null && shown.length)
      problems.push(
        `"${input}" should be left alone, but the rule offered: ${shown.slice(0, 8).join(" / ")}`,
      );
    for (const out of banned ?? [])
      if (shown.includes(out)) problems.push(`"${input}" must never become "${out}"`);
  }
  return problems;
}
