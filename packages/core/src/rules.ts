/**
 * Typo rules: checking them when they are written, and running them on a line.
 * A rule describes one kind of mistake; see the `Rule` interface and
 * docs/write-a-language-pack.md.
 */
import type {
  DifficultyAmount,
  DifficultyPart,
  Factor,
  FactorUse,
  GamePack,
  Kind,
  LineView,
  RawEdit,
  Rule,
  RuleContext,
  WordChange,
} from "./api/game-pack";
import { DefinitionError } from "./errors";
import { base, originalWord, shownWord } from "./rulekit";

/** The fields a rule may have. */
export const RULE_FIELDS = [
  "id",
  "kind",
  "about",
  "where",
  "when",
  "change",
  "weight",
  "difficulty",
  "upToLevel",
  "note",
  "examples",
  "never",
] as const;

export { DefinitionError };

/**
 * Check a rule and return it unchanged. Problems are reported straight away, in plain words,
 * instead of surfacing later as odd typos.
 */
export function defineRule(rule: Rule): Rule {
  const fail = (message: string): never => {
    const name = typeof rule?.id === "string" && rule.id ? `Rule "${rule.id}"` : "A rule";
    throw new DefinitionError(`${name}: ${message}`);
  };
  if (!rule || typeof rule !== "object") fail("must be an object.");
  for (const key of Object.keys(rule)) {
    if (!(RULE_FIELDS as readonly string[]).includes(key))
      fail(`has an unknown field "${key}". Rule fields are: ${RULE_FIELDS.join(", ")}.`);
  }
  if (typeof rule.id !== "string" || !rule.id) fail(`needs an "id", such as "their-there".`);
  if (typeof rule.kind !== "string" || !rule.kind) fail(`needs a "kind", such as "spelling".`);
  if (typeof rule.about !== "string" || !rule.about)
    fail(`needs an "about" sentence that says what mistake it makes.`);
  if (typeof rule.where !== "function")
    fail(`"where" must be a function, or a helper such as R.tokens().`);
  if (typeof rule.change !== "function")
    fail(`"change" must be a function, or a helper such as R.swapWithin().`);
  if (rule.when != null && typeof rule.when !== "function")
    fail(`"when" must be a function, such as R.inWord().`);
  if (rule.weight != null && typeof rule.weight !== "number" && typeof rule.weight !== "function")
    fail(`"weight" must be a number or a function.`);
  if (
    rule.upToLevel != null &&
    typeof rule.upToLevel !== "function" &&
    ![1, 2, 3, 4, 5].includes(rule.upToLevel)
  )
    fail(`"upToLevel" must be a level from 1 to 5, or a function.`);
  const problem = partsProblem(rule.difficulty);
  if (problem) fail(problem);
  return rule;
}

/** A difficulty written as one part or a list, as a list; empty when there is none. */
const asParts = (d: DifficultyPart | DifficultyPart[] | undefined): DifficultyPart[] =>
  d == null ? [] : Array.isArray(d) ? d : [d];

/** True when a part is a factor with its settings, made by `R.use`. */
export const isFactorUse = (p: unknown): p is FactorUse =>
  typeof p === "object" && p != null && "factor" in p && "settings" in p;

/** What is wrong with a kind's or rule's `difficulty`, in plain words, or null. */
export function partsProblem(d: DifficultyPart | DifficultyPart[] | undefined): string | null {
  const parts = asParts(d);
  if (!parts.every((p) => typeof p === "number" || typeof p === "function" || isFactorUse(p)))
    return `each "difficulty" part must be a number, a function or a factor, such as R.use(factors.wordLength).`;
  const ids = parts.filter(isFactorUse).map((p) => p.factor.id);
  const twice = ids.find((id, i) => ids.indexOf(id) !== i);
  return twice
    ? `uses the factor "${twice}" twice; use it once, with the settings you want.`
    : null;
}

/**
 * What each factor read, kept for each language's measures and each pair of words, for
 * factors whose reading depends only on those (`byWord`).
 */
const kept = new WeakMap<object, Map<Factor, Map<string, number | null>>>();

function readFactor(
  factor: Factor,
  edit: RawEdit,
  line: LineView,
  ctx: RuleContext,
  word: () => WordChange,
): number | null {
  if (!factor.byWord) return factor.read(edit, line, ctx, word());
  let byFactor = kept.get(ctx.measures);
  if (!byFactor) kept.set(ctx.measures, (byFactor = new Map()));
  let byWord = byFactor.get(factor);
  if (!byWord) byFactor.set(factor, (byWord = new Map()));
  const w = word();
  const key = `${w.was}\u0000${w.now}`;
  let value = byWord.get(key);
  if (value === undefined) {
    if (byWord.size > 20000) byWord.clear();
    byWord.set(key, (value = factor.read(edit, line, ctx, w)));
  }
  return value;
}

/** An edit's difficulty parts, and what each factor read from it. */
export interface Rating {
  parts: DifficultyAmount[];
  factorValues: Record<string, number>;
}

/**
 * The difficulty parts for an edit: its rule's own if the rule has any, otherwise its kind's
 * (2.5 when neither has any), then the pack's shared adjustments. Each part has an amount
 * and a reason, so every rating can be explained. Pass no rule to rate a change by its kind
 * alone.
 */
export function rateEdit(
  rule: Rule | null,
  pack: Pick<GamePack, "adjust" | "kinds">,
  edit: RawEdit,
  line: LineView,
  ctx: RuleContext,
): Rating {
  const kind: Kind | undefined = pack.kinds.find((k) => k.id === edit.kind);
  const own = asParts(rule?.difficulty);
  const parts = own.length ? own : asParts(kind?.difficulty);
  const out: DifficultyAmount[] = [];
  const factorValues: Record<string, number> = {};
  let words: WordChange | undefined;
  const word = () => (words ??= { was: originalWord(edit, line), now: shownWord(edit, line) });
  for (const p of [...(parts.length ? parts : [2.5]), ...(pack.adjust ?? [])]) {
    let value: ReturnType<Exclude<DifficultyPart, number | FactorUse>>;
    let why = "rule";
    if (isFactorUse(p)) {
      const read = readFactor(p.factor, edit, line, ctx, word);
      if (read == null) continue;
      factorValues[p.factor.id] = read;
      value = p.factor.rate(read, p.settings);
      why = p.factor.id;
    } else {
      const fn = typeof p === "number" ? base(p) : p;
      value = fn(edit, line, ctx);
      why = fn.why || why;
    }
    if (value == null) continue;
    for (const v of typeof value === "number" ? [value] : "amount" in value ? [value] : value) {
      const amount = typeof v === "number" ? v : v.amount;
      if (amount) out.push({ why: (typeof v === "object" && v.why) || why, amount });
    }
  }
  return { parts: out, factorValues };
}

/** Every raw edit one rule suggests for a line. */
export function runRule(rule: Rule, line: LineView, ctx: RuleContext): RawEdit[] {
  const out: RawEdit[] = [];
  for (const target of rule.where(line, ctx)) {
    if (rule.when && !rule.when(target, line, ctx)) continue;
    for (const s of rule.change(target, line, ctx)) {
      if (s.replacement == null) continue;
      const ruleWeight =
        typeof rule.weight === "function" ? rule.weight(target, s, line, ctx) : (rule.weight ?? 1);
      const upToLevel =
        typeof rule.upToLevel === "function"
          ? rule.upToLevel(target, s, line, ctx)
          : rule.upToLevel;
      out.push({
        start: s.start ?? target.start,
        end: s.end ?? target.end,
        replacement: s.replacement,
        kind: rule.kind,
        rule: rule.id,
        note: rule.note
          ? rule.note(target, s, line)
          : (s.note ?? `${target.text || "(gap)"} → ${s.replacement || "(nothing)"}`),
        weight: (s.weight ?? 1) * ruleWeight,
        features: s.features ?? {},
        ...(s.asWritten && { asWritten: true }),
        ...(s.keeps && { keeps: s.keeps }),
        ...(upToLevel && { upToLevel }),
      });
    }
  }
  return out;
}
