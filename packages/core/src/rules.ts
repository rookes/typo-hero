/**
 * Typo rules: checking them when they are written, and running them on a line.
 * A rule describes one kind of mistake; see the `Rule` interface and
 * docs/write-a-language-pack.md.
 */
import type {
  DifficultyAmount,
  DifficultyPart,
  GamePack,
  Kind,
  LineView,
  RawEdit,
  Rule,
  RuleContext,
} from "./api/game-pack";
import { base } from "./rulekit";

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
  "note",
  "examples",
  "never",
] as const;

/** A mistake in how a rule or pack is written. The message says how to fix it. */
export class DefinitionError extends Error {
  override name = "DefinitionError";
}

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
  const problem = partsProblem(rule.difficulty);
  if (problem) fail(problem);
  return rule;
}

/** A difficulty written as one part or a list, as a list; empty when there is none. */
const asParts = (d: DifficultyPart | DifficultyPart[] | undefined): DifficultyPart[] =>
  d == null ? [] : Array.isArray(d) ? d : [d];

/** What is wrong with a kind's or rule's `difficulty`, in plain words, or null. */
export function partsProblem(d: DifficultyPart | DifficultyPart[] | undefined): string | null {
  return asParts(d).every((p) => typeof p === "number" || typeof p === "function")
    ? null
    : `each "difficulty" part must be a number or a function, such as R.base(3).`;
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
      });
    }
  }
  return out;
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
): DifficultyAmount[] {
  const kind: Kind | undefined = pack.kinds.find((k) => k.id === edit.kind);
  const own = asParts(rule?.difficulty);
  const parts = own.length ? own : asParts(kind?.difficulty);
  const out: DifficultyAmount[] = [];
  for (const p of [...(parts.length ? parts : [2.5]), ...(pack.adjust ?? [])]) {
    const fn = typeof p === "number" ? base(p) : p;
    const value = fn(edit, line, ctx);
    if (value == null) continue;
    for (const v of typeof value === "number" ? [value] : "amount" in value ? [value] : value) {
      const amount = typeof v === "number" ? v : v.amount;
      const why = (typeof v === "object" && v.why) || fn.why || "rule";
      if (amount) out.push({ why, amount });
    }
  }
  return out;
}
