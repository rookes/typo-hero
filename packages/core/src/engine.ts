/**
 * The typo engine: runs a language pack's rules over a line, rates every edit they suggest,
 * and picks one at random, leaning toward the kinds and difficulty the player asked for.
 */
import type {
  DifficultyAmount,
  Edit,
  GamePack,
  KindMix,
  LineView,
  RawEdit,
  Rule,
  RuleContext,
} from "./api/game-pack";
import type { Script } from "./api/language";
import type { Level } from "./api/fruit";
import { levelOf } from "./difficulty";
import { applyEdit, type Change, changedRange, isValid, tighten } from "./edits";
import type { PackSetup } from "./load";
import { namesIn, readNames, touchesName } from "./names";
import { changesEnding } from "./particles";
import { buildCorpus, readLine } from "./parse";
import { createRandom, type Rng, weightedPick } from "./random";
import { originalWord, shownWord } from "./rulekit";
import { rateEdit, runRule } from "./rules";
import { markUnitOf } from "./spots";
import { scriptOf } from "./standards";
import type { Cue } from "./subtitles";
import { chars, clamp, isLetter } from "./text";
import type { LineVariety } from "./variety";
import type { ReadingLoad, ReadingShares } from "./reading";

/** Letters and digits per second. */
export function readingSpeed(cue: Cue): number {
  const n = chars(cue.text).filter((ch) => isLetter(ch)).length;
  return n / Math.max(0.5, cue.end - cue.start);
}

/** What rules see besides the line, minus the random source, worked out once per track. */
export interface TrackContext extends Omit<RuleContext, "rng"> {
  /**
   * The script the track is written in, when it is not the dictionary's. Rules then see
   * each line in the dictionary's script, and every typo is written back in this one.
   */
  script: Script | null;
  /** The names in it, as rules read its lines (see `Track.names`). */
  names: readonly string[];
}

const allText = (cues: readonly Pick<Cue, "text">[]) => cues.map((c) => c.text).join("\n");

/**
 * A track's lines as they will play. When the standard does not accept the script they are
 * written in, but does accept the dictionary's, they are rewritten in the dictionary's. Their
 * endings are spelled the standard's way.
 */
export function fitScript<C extends Cue>(setup: PackSetup, cues: readonly C[]): readonly C[] {
  return inOneScript(setup, cues).map((cue) => {
    const text = setup.standard.respell(cue.text);
    return text === cue.text ? cue : { ...cue, text };
  });
}

function inOneScript<C extends Cue>(setup: PackSetup, cues: readonly C[]): readonly C[] {
  const accepted = setup.standard.scripts;
  if (!accepted || !accepted.includes(setup.language.script ?? "")) return cues;
  const script = scriptOf(allText(cues), setup.scripts);
  if (!script || accepted.includes(script.id)) return cues;
  return cues.map((cue) => ({ ...cue, text: script.toLexicon(cue.text) }));
}

/**
 * Work shared by every rule, done once per track: its script, corpus and usual reading
 * speed. Pass the lines `fitScript` returns, and the track's names if it lists them.
 */
export function prepareTrack(
  setup: PackSetup,
  cues: readonly Cue[],
  names: readonly string[] = [],
): TrackContext {
  const speeds = cues.map(readingSpeed).sort((a, b) => a - b);
  const { pack, language, lexicon, measures, scripts, standard, segment } = setup;
  const script = scriptOf(allText(cues), setup.scripts);
  const read = script ? cues.map((c) => ({ text: script.toLexicon(c.text) })) : cues;
  return {
    pack,
    language,
    lexicon,
    measures,
    scripts,
    standard,
    script,
    names: readNames(names, lexicon, setup.scripts),
    corpus: buildCorpus(read, segment),
    medianSpeed: speeds[Math.floor(speeds.length / 2)] || 1,
  };
}

/**
 * A line of a track, in the dictionary's script. A name is one word in a language written without
 * spaces, or its first character might join the word before it (最 and 多 in 最多啦A夢).
 */
function readTrackLine(cue: Cue, ctx: TrackContext): LineView {
  const { language, lexicon } = ctx;
  const whole = markUnitOf(language) === "word" ? [] : namesIn(cue.text, ctx);
  return readLine(cue, language, lexicon, whole);
}

/**
 * Every valid typo the pack's rules suggest for a line, rated and without duplicates. When
 * two rules make the same change, the earlier rule wins, and a pack may count the later one's
 * kind in its rating (`severalKinds`). A change that leaves the line still correct under the
 * standard, or that corrects a spelling the standard rejects, is not a typo, so it is left out.
 * Pass `rules` to try only some.
 */
export function candidates(
  cue: Cue,
  ctx: TrackContext,
  rng: Rng,
  options: { rules?: readonly Rule[] } = {},
): Edit[] {
  const { line, edits, read } = suggestions(cue, ctx, rng, options);
  return edits.filter((edit) => isTypo(read.get(edit)!, line, ctx));
}

/**
 * Every change the rules suggest, rated and without duplicates, before the standard is
 * asked whether each one is really a typo. That question costs the most, so planting a typo
 * asks it only of the change it picks. `line` is the line as rules read it, in the
 * dictionary's script; `read` gives each edit as it was made to that line.
 */
function suggestions(
  cue: Cue,
  ctx: TrackContext,
  rng: Rng,
  { rules }: { rules?: readonly Rule[] },
): { line: LineView; edits: Edit[]; read: Map<Edit, Edit> } {
  const { pack, script } = ctx;
  const text = script ? script.toLexicon(cue.text) : cue.text;
  const line = readTrackLine(script ? { ...cue, text } : cue, ctx);
  // The line written back in its own script, for comparing each typo against.
  const base = script ? script.fromLexicon(text) : cue.text;
  const shownChars = script ? chars(cue.text) : line.chars;
  const runCtx: RuleContext = { ...ctx, rng };
  const seen = new Map<string, Edit>();
  const edits: Edit[] = [];
  const read = new Map<Edit, Edit>();
  for (const rule of rules ?? pack.rules) {
    for (const { asWritten, ...suggested } of runRule(rule, line, runCtx)) {
      const replacement = asWritten
        ? suggested.replacement
        : restyle(suggested.replacement, line, ctx);
      const raw = { ...suggested, replacement };
      if (!isValid(line.chars, raw)) continue;
      const edit = tighten(line.chars, raw);
      const shown = script ? inScript(cue.text, base, text, edit, script) : edit;
      if (!shown) continue; // the typo is not there in the line's own script
      const key = applyEdit(shownChars, shown);
      const twin = seen.get(key);
      if (twin) {
        // Two routes to the same shown line.
        if (pack.severalKinds && !madeBy(twin, edit.kind)) {
          const merged = merge(twin, { ...edit, ...rating(rule, edit, line, runCtx) }, pack);
          Object.assign(twin, merged);
          Object.assign(read.get(twin)!, merged);
        }
        continue;
      }
      // Difficulty is the game pack's alone: its kind's or rule's parts, plus its `adjust`.
      const rated: Edit = { ...edit, ...rating(rule, edit, line, runCtx) };
      const placed = script ? { ...rated, ...shown } : rated;
      seen.set(key, placed);
      edits.push(placed);
      read.set(placed, rated);
    }
  }
  return { line, edits, read };
}

/**
 * An edit made to a line in the dictionary's script, written back in the line's own: the
 * whole edited line is converted, then compared with the converted original (`base`), so
 * the conversion can use the words around the typo. Null when the typo disappears in the
 * line's script (two characters that are one in Simplified), or cannot be placed.
 */
function inScript(
  original: string,
  base: string,
  text: string,
  edit: Change,
  script: Script,
): Change | null {
  const shown = chars(script.fromLexicon(applyEdit(text, edit)));
  const range = changedRange(base, shown.join(""));
  const length = chars(base).length;
  if (!range || length !== chars(original).length) return null;
  const replacement = shown.slice(range.from, shown.length - (length - range.to)).join("");
  const change = { start: range.from, end: range.to, replacement };
  return applyEdit(original, change) === original ? null : change;
}

/** Whether a rule of this kind has already made a typo. */
const madeBy = (edit: Edit, kind: string) =>
  edit.kind === kind || !!edit.alsoMadeBy?.some((other) => other.kind === kind);

const SEVERAL = "several kinds";

/**
 * A typo that a rule of another kind makes too: the hardest rating, and a little for each kind. A
 * first rule with a `difficulty` of its own was rated on purpose, so that one stands.
 */
function merge(first: Edit, other: Edit, { severalKinds = 0, rules }: GamePack): Partial<Edit> {
  const alsoMadeBy = [
    ...(first.alsoMadeBy ?? []),
    { kind: other.kind, rule: other.rule, factorValues: other.factorValues },
  ];
  const own = first.difficultyParts.filter((p) => p.why !== SEVERAL);
  const stands = rules.some((rule) => rule.id === first.rule && rule.difficulty != null);
  const harder = !stands && totalOf(other.difficultyParts) > totalOf(own);
  const parts = harder ? other.difficultyParts : own;
  const difficultyParts = [...parts, { why: SEVERAL, amount: severalKinds * alsoMadeBy.length }];
  return { alsoMadeBy, difficultyParts, difficulty: toTenths(totalOf(difficultyParts)) };
}

const totalOf = (parts: readonly DifficultyAmount[]) => parts.reduce((sum, p) => sum + p.amount, 0);

/** A rating within its scale, from 1 to 5 in tenths. */
const toTenths = (total: number) => Math.round(clamp(total, 1, 5) * 10) / 10;

/** An edit's rating, from 1 to 5 in tenths, with the parts that add up to it. */
function rating(rule: Rule | null, edit: RawEdit, line: LineView, ctx: RuleContext) {
  const { parts, factorValues } = rateEdit(rule, ctx.pack, edit, line, ctx);
  return {
    difficulty: toTenths(totalOf(parts)),
    difficultyParts: parts,
    factorValues,
  };
}

/**
 * Rate any change to a line as the pack would rate a typo of that kind, whether or not a
 * rule would make it: for tools that compare ratings, such as "bust" and "bdt" for "but".
 * Name a rule to use its own parts, if it has any, and give any `features` it would (see
 * `Suggestion`). Like rules, it takes a line and a change in the dictionary's script.
 */
export function rateChange(
  cue: Cue,
  change: Change & { kind: string; rule?: string; features?: Record<string, number> },
  ctx: TrackContext,
): Pick<Edit, "difficulty" | "difficultyParts" | "factorValues"> {
  const line = readTrackLine(cue, ctx);
  const rule = (change.rule && ctx.pack.rules.find((r) => r.id === change.rule)) || null;
  return rating(rule, asEdit(change), line, { ...ctx, rng: createRandom(1) });
}

/** A change no rule made, as an edit. */
const asEdit = (change: Change & Partial<RawEdit>): RawEdit => ({
  start: change.start,
  end: change.end,
  replacement: change.replacement,
  kind: change.kind ?? "",
  rule: change.rule ?? "",
  note: "",
  weight: 1,
  features: change.features ?? {},
});

/**
 * Why a change is no typo: the standard counts both lines as the same, it corrects a spelling
 * the standard rejects, or it changes a name or the particles that end a clause.
 */
export type NoTypo = "same" | "correction" | "name" | "particle" | "spelling";

function noTypo(edit: RawEdit, line: LineView, ctx: TrackContext): NoTypo | null {
  const now = applyEdit(line.text, edit);
  if (ctx.standard.same(line.text, now)) return "same";
  // An ending in a spelling the standard does not use never shows, even within a typo.
  if (ctx.standard.respell(now) !== now) return "spelling";
  if (correctsTheLine(edit, line, ctx)) return "correction";
  if (touchesName(edit, line, ctx)) return "name";
  // Particles are for Last Word, where the ear is asked about nothing else.
  const chart = ctx.standard.particles;
  return chart && changesEnding(line.text, now, chart, ctx.language.clauseBreaks)
    ? "particle"
    : null;
}

const isTypo = (edit: Edit, line: LineView, ctx: TrackContext): boolean => !noTypo(edit, line, ctx);

/**
 * Why the game would never plant a change, or null when it could, if a rule made it. For tools.
 * Like `rateChange`, it takes a line and a change in the dictionary's script.
 */
export const whyNoTypo = (cue: Cue, change: Change, ctx: TrackContext): NoTypo | null =>
  noTypo(asEdit(change), readTrackLine(cue, ctx), ctx);

/**
 * Write a replacement in the line's own style: a character with variants (such as a straight
 * or curly apostrophe) becomes the variant the line already uses, if it uses one. Variants that the
 * standard tells apart (嘅 and 𠸏) are no matter of style, so those stay as they are.
 */
function restyle(replacement: string, line: LineView, { standard }: TrackContext): string {
  if (!replacement) return replacement;
  let out = "";
  for (const ch of chars(replacement)) {
    const group = line.lexicon.characterVariantsOf(ch);
    const keep = !group || line.chars.includes(ch);
    out += (!keep && line.chars.find((c) => group.includes(c) && standard.same(ch, c))) || ch;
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

/**
 * How far from the target a typo's rating may stray, as a standard deviation. Narrow enough
 * that a run's stages feel different, and wide enough that a stage is not all one typo.
 */
const SPREAD = 0.5;

/** How well a difficulty fits the target: 1 on target, falling off on either side. */
export const fit = (difficulty: number, target: number | null, spread: number = SPREAD): number =>
  target == null ? 1 : Math.exp(-((difficulty - target) ** 2) / (2 * spread ** 2));

/** The pack's mix of kinds for a rating (see `GamePack.levelMix`), or null when it has none. */
export const mixFor = (pack: GamePack, rating: number): KindMix | null =>
  pack.levelMix?.[levelOf(rating) - 1] ?? null;

export interface PickOptions {
  /** Only these kinds; all kinds when left out. */
  kinds?: readonly string[] | null;
  /**
   * How likely each kind is, by kind id (see `GamePack.levelMix`); a kind left out is never
   * picked. Default: the target's mix in plantTypo, and otherwise kinds are chosen by fit.
   */
  mix?: KindMix | null;
  /**
   * How closely to keep to the target, as a standard deviation. With a mix, kinds that have
   * something that near are then favored too. Default: 0.5, and kinds go by the mix alone.
   */
  aim?: number;
  /** The rating to aim for, before any reading is counted. */
  target?: number | null;
  /**
   * The fruit being filled, which some rules' typos do not belong in (see `Rule.upToLevel`).
   * Default: the target's, or any fruit without one.
   */
  level?: Level | null;
  /** What was planted before this line, to keep a run varied (see `createVariety`). */
  variety?: LineVariety | null;
  /** Leave out edits this says no to, such as any that would touch another typo. */
  allow?: (edit: Edit) => boolean;
  rng: Rng;
}

/** Whether a fruit may hold a typo (see `Rule.upToLevel`). */
export const belongsIn = ({ upToLevel = 5 }: Pick<Edit, "upToLevel">, level: Level): boolean =>
  level <= upToLevel;

/**
 * How `pick` weighs edits. They are grouped by kind; each group has a weight, and so does each
 * edit in it.
 */
function weigh(
  cands: readonly Edit[],
  {
    kinds = null,
    mix = null,
    aim,
    target = null,
    level = target == null ? null : levelOf(target),
    variety = null,
    allow,
  }: Omit<PickOptions, "rng">,
) {
  const allowed = cands.filter(
    (c) => (!kinds || kinds.includes(c.kind)) && belongsIn(c, level ?? 1) && (!allow || allow(c)),
  );
  const byKind = new Map<string, Edit[]>();
  for (const c of allowed) {
    const group = byKind.get(c.kind);
    if (group) group.push(c);
    else byKind.set(c.kind, [c]);
  }
  const fresh = new Map(allowed.map((c) => [c, variety?.edit(c) ?? 1]));
  return {
    groups: [...byKind.values()],
    // With a mix, each kind has its share, made up over the run, unless all it offers are
    // repeats. Without one, a kind whose best candidate is implausible or off-target is chosen
    // less often.
    ofGroup(g: readonly Edit[]): number {
      if (!mix)
        return Math.max(
          ...g.map((c) => Math.min(1, c.weight) * fit(c.difficulty, target) * fresh.get(c)!),
        );
      const { kind } = g[0]!;
      const share = (mix[kind] ?? 0) * (variety?.kind(kind, mix) ?? 1);
      const best = (c: Edit) => fresh.get(c)! * (aim ? fit(c.difficulty, target, aim) : 1);
      return share * Math.max(...g.map(best));
    },
    ofEdit: (c: Edit): number => c.weight * fit(c.difficulty, target, aim) * fresh.get(c)!,
  };
}

/**
 * Choose one edit. A kind is chosen first, so a kind with many candidates (such as dropping
 * any letter) does not crowd out the rest. Then an edit of that kind is chosen.
 */
export function pick(cands: readonly Edit[], { rng, ...options }: PickOptions): Edit | null {
  const { groups, ofGroup, ofEdit } = weigh(cands, options);
  const group = weightedPick(groups, ofGroup, rng);
  return group ? weightedPick(group, ofEdit, rng) : null;
}

/**
 * The chance that `pick` chooses each edit, for tools that show what a line may get. They add
 * up to 1, or are all 0 when nothing can be picked.
 */
export function pickChances<E extends Edit>(
  cands: readonly E[],
  options: Omit<PickOptions, "rng"> = {},
): Map<E, number> {
  const { groups, ofGroup, ofEdit } = weigh(cands, options);
  const sum = (list: readonly number[]) => list.reduce((total, x) => total + x, 0);
  const total = sum(groups.map(ofGroup));
  const chances = new Map(cands.map((c) => [c, 0]));
  for (const group of groups) {
    const inGroup = sum(group.map(ofEdit));
    if (!(total > 0 && inGroup > 0)) continue;
    const share = ofGroup(group) / total / inGroup;
    for (const c of group) chances.set(c as E, share * ofEdit(c));
  }
  return chances;
}

/**
 * Plant one typo in a line, or return null if no rule applies. With `reading`, how hard its
 * line is to read counts toward the typo's rating (see `withReading`). A picked change that turns out
 * not to be a typo is set aside and the pick made again, which gives each real typo the same
 * chance as picking among real typos only. `confirm` may turn a picked change down too: put
 * tests that take long there, since `allow` is asked about every change.
 */
export function plantTypo(
  cue: Cue,
  ctx: TrackContext,
  {
    reading = null,
    allow,
    confirm = () => true,
    ...options
  }: PickOptions & { reading?: ReadingLoad | null; confirm?: (edit: Edit) => boolean },
): Edit | null {
  const { line, edits, read } = suggestions(cue, ctx, options.rng, {});
  // Each level of rating has its own mix of kinds.
  const mix =
    options.mix !== undefined
      ? options.mix
      : options.target == null
        ? null
        : mixFor(ctx.pack, options.target);
  let left = allow ? edits.filter(allow) : edits;
  for (;;) {
    const edit = pick(left, { ...options, mix });
    if (!edit) return null;
    if (isTypo(read.get(edit)!, line, ctx) && confirm(edit))
      return withReading(edit, reading, ctx.pack.reading);
    left = left.filter((e) => e !== edit);
  }
}

/** How much a typo's own rating counts beside its reading, unless the pack says otherwise. */
export const TYPO_SHARE = 0.4;

/**
 * An edit rated as it is met in play, where most of the difficulty is in the reading: its own
 * rating counts for a share of what it is above 1, and the reading load and the clip's reading
 * level are added, each as one more part. With no reading it is unchanged.
 */
export function withReading(
  edit: Edit,
  reading: ReadingLoad | null,
  { typoShare = TYPO_SHARE }: ReadingShares = {},
): Edit {
  if (!reading) return edit;
  const tenths = (x: number) => Math.round(x * 10) / 10;
  const less = tenths((edit.difficulty - 1) * (typoShare - 1));
  return {
    ...edit,
    difficulty: tenths(clamp(edit.difficulty + less + reading.speed + reading.level, 1, 5)),
    difficultyParts: [
      ...edit.difficultyParts,
      { why: "the reading counts for more", amount: less },
      { why: "reading load", amount: reading.speed },
      { why: "reading level", amount: reading.level },
    ],
  };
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
