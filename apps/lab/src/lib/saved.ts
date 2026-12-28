/**
 * Settings as text, to keep or to send to someone. Only what differs from the pack is written,
 * so settings left alone follow the pack when it changes.
 */
import type { Bench, Rating, Tuning } from "./bench";
import { differing, fits, sameValue, type Values } from "./values";

/** What differs from the pack. A rule set to null goes back to its kind's rating. */
export interface Changes {
  kinds?: Record<string, Rating>;
  rules?: Record<string, Rating | null>;
  adjust?: Rating;
  /** Whole, since a level's shares only mean something together. */
  mix?: Record<string, number>[];
  /** By the pack's field: only the numbers that differ. */
  numbers?: Record<string, Values>;
}

const inOrder = (record: Record<string, unknown>) =>
  Object.entries(record).sort(([a], [b]) => (a < b ? -1 : 1));

/** Whether two ratings add up the same: the order of their factors does not matter. */
export function sameRating(a: Rating | undefined, b: Rating | undefined): boolean {
  const text = (r: Rating | undefined) =>
    r && JSON.stringify([r.start, inOrder(r.factors).map(([id, s]) => [id, inOrder(s as never)])]);
  return text(a) === text(b);
}

export function changesOf(bench: Bench, tuning: Tuning): Changes {
  const { own } = bench;
  const kinds = Object.entries(tuning.kinds).filter(([id, r]) => !sameRating(r, own.kinds[id]));
  const ids = new Set([...Object.keys(own.rules), ...Object.keys(tuning.rules)]);
  const rules = [...ids]
    .filter((id) => !sameRating(tuning.rules[id], own.rules[id]))
    .map((id) => [id, tuning.rules[id] ?? null] as const);
  const numbers = Object.entries(tuning.numbers).flatMap(([field, values]) => {
    const from = own.numbers[field];
    const changed = values && from && differing(values, from);
    return changed ? [[field, changed] as const] : [];
  });
  return {
    ...(kinds.length && { kinds: Object.fromEntries(kinds) }),
    ...(rules.length && { rules: Object.fromEntries(rules) }),
    ...(!sameRating(tuning.adjust, own.adjust) && { adjust: tuning.adjust }),
    ...(tuning.mix && !sameValue(tuning.mix, own.mix) && { mix: tuning.mix }),
    ...(numbers.length && { numbers: Object.fromEntries(numbers) }),
  };
}

const isRecord = (x: unknown): x is Record<string, unknown> =>
  typeof x === "object" && x != null && !Array.isArray(x);
const isNumber = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);

/**
 * The pack's ratings with these changes made. Anything that does not fit the pack, such as a
 * factor it no longer has, is left out and named in `problems`.
 */
export function withChanges(
  bench: Bench,
  changes: unknown,
): { tuning: Tuning; problems: string[] } {
  const tuning = structuredClone(bench.own);
  const problems: string[] = [];
  if (!isRecord(changes)) {
    if (changes != null) problems.push("The settings are not an object.");
    return { tuning, problems };
  }

  function rating(data: unknown, name: string): Rating | null {
    if (!isRecord(data) || !isNumber(data.start) || !isRecord(data.factors)) {
      problems.push(`${name} needs a number "start" and an object "factors".`);
      return null;
    }
    const factors: Rating["factors"] = {};
    for (const [id, settings] of Object.entries(data.factors)) {
      const found = bench.factors.get(id);
      if (!found || !isRecord(settings)) {
        problems.push(`${name}: there is no factor "${id}" here.`);
        continue;
      }
      factors[id] = Object.fromEntries(
        Object.entries(found.factor.settings).map(([key, { value }]) => {
          const given = settings[key];
          return [key, isNumber(given) ? given : value];
        }),
      );
    }
    return { start: data.start, factors };
  }

  const each = (part: unknown) => (isRecord(part) ? Object.entries(part) : []);
  for (const [id, data] of each(changes.kinds)) {
    if (!tuning.kinds[id]) problems.push(`There is no kind "${id}" here.`);
    else tuning.kinds[id] = rating(data, `Kind "${id}"`) ?? tuning.kinds[id];
  }
  for (const [id, data] of each(changes.rules)) {
    if (!bench.pack.rules.some((r) => r.id === id)) problems.push(`There is no rule "${id}" here.`);
    else if (data === null) delete tuning.rules[id];
    else {
      const found = rating(data, `Rule "${id}"`);
      if (found) tuning.rules[id] = found;
    }
  }
  if (changes.adjust != null) tuning.adjust = rating(changes.adjust, "adjust") ?? tuning.adjust;
  if (changes.mix != null) {
    const { mix } = changes;
    const ids = bench.pack.kinds.map((k) => k.id);
    if (Array.isArray(mix) && mix.length === 5 && mix.every(isRecord))
      tuning.mix = mix.map((level) =>
        Object.fromEntries(
          ids.map((id) => [id, isNumber(level[id]) ? Math.min(100, Math.max(0, level[id])) : 0]),
        ),
      );
    else problems.push(`"mix" needs a list of five levels.`);
  }
  for (const [field, data] of each(changes.numbers))
    for (const [key, value] of each(data)) {
      const values = tuning.numbers[field];
      if (values && fits(value, values[key])) values[key] = value;
      else problems.push(`"${field}.${key}" does not fit this pack.`);
    }
  return { tuning, problems };
}
