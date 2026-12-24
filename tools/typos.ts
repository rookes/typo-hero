/**
 * Preview the typos a language pack plants in a subtitle file.
 *
 *   npm run typos -- <file.srt> [--pack english] [--standard <id>] [--difficulty normal]
 *                    [--count 20] [--seed 1] [--rule <id>] [--explain] [--list-rules]
 *
 * --difficulty is the player's (easy, normal, hard or expert): it paces the lines, and its
 * middle stage says how hard the typos are. The heading gives the clip's own rating.
 * --rule shows every suggestion one rule makes for each line; --explain shows how each
 * difficulty was worked out; --standard plays by a standard, such as english-us.
 */
import { readdirSync, readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import {
  applyEdit,
  candidates,
  createRandom,
  createReader,
  DIFFICULTIES,
  fitScript,
  formatOf,
  mixFor,
  loadPack,
  parseSubtitles,
  pick,
  prepareTrack,
  rateMaterial,
  readingLevel,
  stageAt,
  type Edit,
  type GamePack,
  type Standard,
  withReading,
} from "@typo-hero/core";

/**
 * Every language pack in packages/, found by name (pack-*). Each exports its game pack as
 * the default and its standards as `standards`, so a new pack needs no change here.
 */
const PACKS: Record<string, GamePack> = {};
const STANDARDS: Standard[] = [];
const packages = new URL("../packages/", import.meta.url);
for (const folder of readdirSync(packages).filter((name) => name.startsWith("pack-"))) {
  const { name } = JSON.parse(readFileSync(new URL(`${folder}/package.json`, packages), "utf8"));
  const found = (await import(name)) as { default?: GamePack; standards?: Standard[] };
  // A pack still being built may have only its language layer so far.
  if (found.default) PACKS[found.default.id] = found.default;
  STANDARDS.push(...(found.standards ?? []));
}

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    pack: { type: "string", default: "english" },
    standard: { type: "string" },
    difficulty: { type: "string", default: "normal" },
    count: { type: "string", default: "20" },
    seed: { type: "string", default: "1" },
    rule: { type: "string" },
    explain: { type: "boolean", default: false },
    "list-rules": { type: "boolean", default: false },
  },
});

const pack = PACKS[values.pack];
if (!pack)
  throw new Error(`No pack called "${values.pack}". Packs: ${Object.keys(PACKS).join(", ")}.`);

const standard = values.standard ? STANDARDS.find((s) => s.id === values.standard) : null;
if (standard === undefined) {
  const ids = STANDARDS.filter((s) => s.language === pack.language.id).map((s) => s.id);
  throw new Error(`No standard called "${values.standard}". Standards: ${ids.join(", ")}.`);
}

if (values["list-rules"]) {
  for (const rule of pack.rules)
    console.log(`${rule.id.padEnd(18)} ${rule.kind.padEnd(12)} ${rule.about}`);
  process.exit(0);
}

const file = positionals[0];
if (!file) throw new Error("Give a subtitle file: npm run typos -- <file.srt>");
const setup = await loadPack(pack, { standard });
// Lines play in a script the standard accepts, as in the app.
const cues = fitScript(
  setup,
  await parseSubtitles(readFileSync(file, "utf8"), formatOf(file) ?? undefined),
);
const ctx = prepareTrack(setup, cues);
const rng = createRandom(Number(values.seed));
const difficulty = DIFFICULTIES.find((d) => d.id === values.difficulty);
if (!difficulty) {
  const ids = DIFFICULTIES.map((d) => d.id).join(", ");
  throw new Error(`No difficulty called "${values.difficulty}". Difficulties: ${ids}.`);
}
const target = stageAt(difficulty.stages, 0.5).rating;
const rules = values.rule ? pack.rules.filter((r) => r.id === values.rule) : undefined;
if (values.rule && !rules?.length) throw new Error(`The pack has no rule "${values.rule}".`);

// A spread of lines through the file, the same for the same seed.
const count = Math.min(Number(values.count), cues.length);
const chosen = new Set<number>();
while (chosen.size < count) chosen.add(Math.floor(rng() * cues.length));

const one = (text: string) => text.replace(/\n/g, " / ");
const explain = (e: Edit) =>
  e.difficultyParts.map((p) => `${p.why} ${p.amount >= 0 ? "+" : ""}${p.amount}`).join(", ");

const by = standard ? `, ${standard.name}` : "";
const clip = rateMaterial(setup, cues);
const parts = clip.parts.map((p) => `${p.why} ${p.amount}`).join(", ");
console.log(`${pack.name} pack${by}, ${difficulty.id}, ${cues.length} lines, showing ${count}.`);
console.log(`The clip itself rates ${clip.rating} of 5: ${parts}.\n`);
const level = readingLevel(setup, cues);
const reader = createReader(pack.reading, setup.words);
for (const i of [...chosen].sort((a, b) => a - b)) {
  const cue = cues[i]!;
  // Paced as a clip of the eight lines around it would be, as the game paces it.
  const pacing = reader.pace(cues.slice(Math.max(0, i - 4), i + 4), difficulty.pace);
  const load = reader.loadAt(cues, i);
  const reading = pack.reading ? { speed: load, level } : null;
  const all = candidates(cue, ctx, rng, rules ? { rules } : {});
  const picked = pick(all, { mix: mixFor(pack, target), target, rng });
  const shown = rules ? all : picked ? [withReading(picked, reading, pack.reading)] : [];
  const pause = reader.pauseAfter(cue, pacing);
  const paced = pause ? `, pause ${pause}s` : pacing.rate > 1 ? `, ${pacing.rate}×` : "";
  console.log(`#${i + 1}  ${one(cue.text)}   (reading load ${load}${paced})`);
  if (!shown.length) console.log("      (no typo fits this line)");
  for (const e of shown) {
    console.log(`   →  ${one(applyEdit(cue.text, e))}`);
    console.log(`      ${e.kind} / ${e.rule}, difficulty ${e.difficulty}: ${e.note}`);
    if (values.explain) console.log(`      ${explain(e)}`);
  }
  console.log();
}
