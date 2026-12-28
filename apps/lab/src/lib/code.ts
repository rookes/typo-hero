/** Changed ratings as code to paste into a pack. */
import type { Bench, ListedFactor, Rating, Tuning } from "./bench";
import { variable } from "./bench";
import { changesOf } from "./saved";

const number = (n: number) => String(Math.round(n * 1000) / 1000);

/** How a pack writes the factor: the core's by `factors`, its own by name. */
const nameOf = ({ factor, origin }: ListedFactor) =>
  origin === "core" ? `factors.${factor.id}` : factor.id;

function partsCode(bench: Bench, { start, factors }: Rating): string {
  const uses = Object.entries(factors).map(([id, settings]) => {
    const listed = bench.factors.get(id)!;
    if (listed.origin === "function")
      return `  // Keep the pack's own function here ("${id}" in the lab).`;
    const changed = Object.entries(settings)
      .filter(([key, value]) => value !== listed.factor.settings[key]!.value)
      .map(([key, value]) => `${key}: ${number(value)}`);
    const options = changed.length ? `, { ${changed.join(", ")} }` : "";
    return `  R.use(${nameOf(listed)}${options}),`;
  });
  return `[\n${[`  ${number(start)},`, ...uses].join("\n")}\n]`;
}

/** A factor made from a measure, as the pack would define it. */
function definition({ factor, measure }: ListedFactor): string {
  const text = (s: string) => JSON.stringify(s);
  return [
    `const ${factor.id} = likeness({`,
    `  id: ${text(factor.id)},`,
    `  measure: ${text(measure!.id)},`,
    ...(measure!.of === "change" ? [`  of: "change",`] : []),
    `  about: ${text(factor.about)},`,
    `  alike: ${text(`alike by ${measure!.id}`)},`,
    `  different: ${text(`unlike by ${measure!.id}`)},`,
    `});`,
  ].join("\n");
}

/** The lists of parts that differ from the pack, or "" when none does. */
export function codeOf(bench: Bench, tuning: Tuning): string {
  const { kinds = {}, rules = {}, adjust } = changesOf(bench, tuning);
  const used = new Set<string>();
  const constant = (name: string, note: string, rating: Rating) => {
    for (const id of Object.keys(rating.factors)) used.add(id);
    return `// ${note}\nconst ${name}: DifficultyPart[] = ${partsCode(bench, rating)};`;
  };
  const lists = [
    ...Object.entries(kinds).map(([id, r]) =>
      constant(`${variable(id)}Difficulty`, `The kind "${id}".`, r),
    ),
    ...Object.entries(rules).map(([id, r]) =>
      r
        ? constant(`${variable(id)}RuleDifficulty`, `The rule "${id}".`, r)
        : `// Remove "difficulty" from the rule "${id}", so its kind rates it.`,
    ),
    ...(adjust ? [constant("adjust", "The pack's `adjust`, for every typo.", adjust)] : []),
  ];
  const made = [...used].map((id) => bench.factors.get(id)!).filter((f) => f.measure);
  return [...made.map(definition), ...lists].join("\n\n");
}
