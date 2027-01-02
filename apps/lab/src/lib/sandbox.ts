/**
 * One typo, looked at from every side: which rules would make it, how each kind rates it, and
 * what each of the language's measures says of it.
 */
import {
  applyEdit,
  candidates,
  type Change,
  changedRange,
  chars,
  createRandom,
  createReader,
  type Cue,
  type Edit,
  fitScript,
  type NoTypo,
  R,
  type RawEdit,
  rateChange,
  readLine,
  scriptOf,
  type TrackContext,
  whyNoTypo,
  withReading,
} from "@typo-hero/core";
import type { Story } from "./story";
import type { Tuning } from "./bench";
import { explain, type Worked } from "./rate";

/** A rule that makes the typo, and how likely it is beside the kind's others. */
export interface Maker {
  rule: string;
  note: string;
  weight: number;
}

/** The typo as one kind, or one rule with a rating of its own, would have it. */
export interface Reading {
  kind: string;
  label: string;
  /** The rule rated on its own, or null for the kind's rating. */
  rule: string | null;
  /** The rules that make it and are rated this way; none when only the lab would. */
  makers: Maker[];
  factorValues: Edit["factorValues"];
}

/** One measure's view of two texts. */
export interface Compared {
  was: string;
  now: string;
  distance: number;
  /** The form each was compared in, such as its Jyutping. */
  forms: [string, string];
  /** True when the measure could not read one of them, so the spelling measure stood in. */
  stoodIn: boolean;
}

export interface MeasureView {
  id: string;
  role: string;
  about: string;
  /** Null when the typo touches no word, or only adds or drops text. */
  word: Compared | null;
  change: Compared | null;
}

export interface Look {
  /** What to tell the person about the two lines; empty when all is plain. */
  notes: string[];
  was: string;
  now: string;
  readings: Reading[];
  /** The rule the game would plant it by: the first in the pack that makes it. */
  planted: string | null;
  /** False when the game would never plant the change, whatever rule made it. */
  isTypo: boolean;
  measures: MeasureView[];
  /** The line as it plays, with its time on screen, for working out how fast it is read. */
  cue: Cue;
}

/** The change between two lines, as one edit, or null when they are the same. */
export function changeBetween(right: string, typo: string): Change | null {
  const range = changedRange(right, typo);
  if (!range) return null;
  const now = chars(typo);
  const after = chars(right).length - range.to;
  return {
    start: range.from,
    end: range.to,
    replacement: now.slice(range.from, now.length - after).join(""),
  };
}

const show = (form: unknown): string => {
  if (form == null) return "unknown";
  if (typeof form === "string") return form;
  if (typeof form === "number") return String(Math.round(form * 1000) / 1000);
  if (Array.isArray(form)) return form.map(show).join(" ");
  if (form instanceof Map || form instanceof Set) return show([...form]);
  if (typeof form === "object") return show(Object.values(form));
  return String(form);
};

function compare(ctx: TrackContext, id: string, was: string, now: string): Compared {
  const forms = [ctx.measures.encode(id, was), ctx.measures.encode(id, now)] as const;
  return {
    was,
    now,
    distance: ctx.measures.distance(id, was, now),
    forms: [show(forms[0]), show(forms[1])],
    stoodIn: forms.some((form) => form == null),
  };
}

/** Why the game never plants a change, in words. */
const REFUSED: Record<NoTypo, string> = {
  same: "The house style counts both lines as right, so the game never plants this change.",
  correction: "The house style wants the new spelling, so this change corrects the line.",
  name: "This change touches one of the story's names, and the game never changes those.",
  particle:
    "This changes the particles that end a clause, which are left to Last Word, so the game never plants it.",
  spelling:
    "The house style spells this ending another way that sounds the same, so the game never shows it.",
};

/** Look at one typo. `seconds` is how long its line is on screen. */
export function look(story: Story, right: string, typed: string, seconds: number): Look | null {
  const { bench, setup } = story;
  const [line, typo] = [right.trim(), typed.trim()];
  if (!line || !typo || line === typo) return null;
  const notes: string[] = [];

  // The script of these lines, which need not be the story's.
  const cueOf = (text: string): Cue => ({ text, start: 0, end: Math.max(0.1, seconds) });
  const fitted = fitScript(setup, [cueOf(line)])[0]!;
  const script = scriptOf(fitted.text, setup.scripts);
  const ctx: TrackContext = { ...story.ctx, script };
  const read = (text: string) => (script ? script.toLexicon(text) : text);
  let now = typo;
  if (fitted.text !== line) {
    now = scriptOf(line, setup.scripts)!.toLexicon(typo);
    notes.push(`The house style does not use this script, so the line plays as "${fitted.text}".`);
  } else if (script)
    notes.push(`Rules and measures read this line in the dictionary's script: "${read(line)}".`);
  const cue = fitted;
  const was = read(cue.text);
  const change = changeBetween(was, read(now));
  if (!change) {
    notes.push("Both lines are the same in the dictionary's script, so there is nothing to rate.");
    return {
      notes,
      was,
      now,
      readings: [],
      planted: null,
      isTypo: false,
      measures: [],
      cue,
    };
  }

  // The rules that make exactly this line. Each says where its change is and what it knows of it.
  const made = bench.reading.rules.flatMap((rule) =>
    candidates(cue, ctx, createRandom(1), { rules: [rule] })
      .filter((edit) => applyEdit(cue.text, edit) === now)
      .map((edit) => ({ rule: rule.id, edit })),
  );
  // A line in another script is judged and rated in the dictionary's, where rules read it.
  const inScript = { ...cue, text: was };
  const refused = whyNoTypo(inScript, change, ctx);
  if (refused) notes.push(REFUSED[refused]);
  else if (!made.length) notes.push("No rule in the pack makes this change.");
  const { severalKinds } = bench.pack;
  const makingKinds = new Set(made.map(({ edit }) => edit.kind)).size;
  if (severalKinds && makingKinds > 1)
    notes.push(
      `${makingKinds} kinds make this typo, so the game takes the hardest of their ratings, or the first rule's own, and adds ${+(severalKinds * (makingKinds - 1)).toFixed(2)}.`,
    );
  const edited = chars(was).slice(change.start, change.end).length;
  if (Math.max(edited, chars(change.replacement).length) > 8)
    notes.push("Everything between the first and last difference counts as one change.");

  const valuesAs = (kind: string, rule: string | null, found: Edit | undefined) => {
    if (found) return found.factorValues;
    return rateChange(inScript, { ...change, kind, ...(rule && { rule }) }, ctx).factorValues;
  };
  const readings = bench.pack.kinds.flatMap(({ id: kind, label }): Reading[] => {
    const own = bench.pack.rules.filter((r) => r.kind === kind).map((r) => r.id);
    const makers = made.filter(({ rule }) => own.includes(rule));
    const asMaker = ({ rule, edit }: (typeof made)[number]): Maker => ({
      rule,
      note: edit.note,
      weight: edit.weight,
    });
    return [
      {
        kind,
        label,
        rule: null,
        makers: makers.map(asMaker),
        factorValues: valuesAs(kind, null, makers[0]?.edit),
      },
      ...own.map((rule) => {
        const mine = makers.filter((m) => m.rule === rule);
        const factorValues = valuesAs(kind, rule, mine[0]?.edit);
        return { kind, label, rule, makers: mine.map(asMaker), factorValues };
      }),
    ];
  });

  const view = readLine(inScript, ctx.language, ctx.lexicon);
  const edit: RawEdit = {
    ...(made[0]?.edit ?? { kind: "", rule: "", note: "", weight: 1, features: {} }),
    ...change,
  };
  const word = [R.originalWord(edit, view), R.shownWord(edit, view)] as const;
  const changed = [view.chars.slice(change.start, change.end).join(""), change.replacement];
  const measures = ctx.measures.list().map(({ id, role, about }) => ({
    id,
    role,
    about,
    word: word[0] && word[1] ? compare(ctx, id, word[0], word[1]) : null,
    change: changed[0] && changed[1] ? compare(ctx, id, changed[0], changed[1]) : null,
  }));

  return {
    notes,
    was,
    now,
    readings,
    planted: refused ? null : (made[0]?.rule ?? null),
    isTypo: !refused,
    measures,
    cue,
  };
}

/** A row of the sandbox: a reading with its rating worked out by these settings. */
export interface Row extends Reading {
  worked: Worked;
  /** Its rating in Rush and Clips, with the reading counted. */
  inPlay: number | null;
}

/** What the reading adds in Rush and Clips, or null when the pack has no `reading`. */
export function loadOf(story: Story, tuning: Tuning, { cue }: Look) {
  const pack = story.bench.tuned(tuning);
  if (!pack.reading) return null;
  const speed = createReader(pack.reading, story.setup.words).loadAt([cue], 0);
  return { speed, level: story.levelBy(pack) };
}

/**
 * Every way the pack could rate the typo, those its rules really make first. A rule has a row
 * of its own only while it has a rating of its own, and its kind's row then leaves it out.
 */
export function rowsOf(story: Story, tuning: Tuning, found: Look): Row[] {
  const { bench } = story;
  const { readings } = found;
  const load = loadOf(story, tuning, found);
  const { reading: shares } = bench.tuned(tuning);
  const rows = readings
    .filter(({ rule }) => rule === null || tuning.rules[rule])
    .map((reading): Row => {
      const makers = reading.rule
        ? reading.makers
        : reading.makers.filter(({ rule }) => !tuning.rules[rule]);
      const worked = explain(bench, tuning, reading);
      const plain = { ...worked, difficultyParts: [] } as unknown as Edit;
      const inPlay = load ? withReading(plain, load, shares).difficulty : null;
      return { ...reading, makers, worked, inPlay };
    });
  return [...rows.filter((r) => r.makers.length), ...rows.filter((r) => !r.makers.length)];
}
