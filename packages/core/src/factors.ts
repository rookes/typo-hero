/**
 * Difficulty factors: named reasons a typo is easier or harder to spot, each with settings
 * that say how much it counts. A factor reads one number from a typo, such as a distance or
 * a length, then rates that number with its settings. Reading never depends on the
 * settings, so tools can re-rate many typos at once while the settings change.
 *
 * The factors here work in any language. A pack can make its own with `defineFactor`.
 */
import type {
  DifficultyAmount,
  Factor,
  FactorSetting,
  FactorUse,
  LineView,
  RawEdit,
  RuleContext,
} from "./api/game-pack";
import { DefinitionError } from "./errors";
import { chars, clamp, isHan, isLetter } from "./text";

/** Factor and setting ids are written like variables: "looksAlike", "maxAmount". */
const VARIABLE = /^[a-z][A-Za-z0-9]*$/;

/** The names in a factor's `formula`, and the ones it may use beside the factor's own. */
const NAMES = /[A-Za-z_][A-Za-z0-9_]*/g;
const FORMULA_WORDS = ["clamp"];

const round = (n: number) => Math.round(n * 100) / 100;

/** One reason with its amount, or null when the amount is zero. */
const reason = (why: string, amount: number): DifficultyAmount | null =>
  amount ? { why, amount: round(amount) } : null;

/** Check a factor and return it unchanged. Problems are reported in plain words. */
export function defineFactor(factor: Factor): Factor {
  const name = typeof factor?.id === "string" && factor.id ? `Factor "${factor.id}"` : "A factor";
  const fail = (message: string): never => {
    throw new DefinitionError(`${name}: ${message}`);
  };
  if (!factor || typeof factor !== "object") fail("must be an object.");
  if (typeof factor.id !== "string" || !VARIABLE.test(factor.id))
    fail(`needs an "id" written like a variable, such as "looksAlike".`);
  if (typeof factor.about !== "string" || !factor.about)
    fail(`needs an "about" sentence that says what it rewards or punishes.`);
  if (typeof factor.read !== "function") fail(`"read" must be a function.`);
  if (typeof factor.rate !== "function") fail(`"rate" must be a function.`);
  if (factor.reads != null && !VARIABLE.test(factor.reads))
    fail(`"reads" must be a name written like a variable, such as "distance".`);
  if (factor.formula != null) {
    if (typeof factor.formula !== "string" || !factor.reads)
      fail(`a "formula" must be text, with "reads" beside it: the name of the number it uses.`);
    const known = [factor.reads!, ...Object.keys(factor.settings ?? {}), ...FORMULA_WORDS];
    const unknown = factor.formula.match(NAMES)?.find((name) => !known.includes(name));
    if (unknown) fail(`"formula" uses "${unknown}", but it may only use: ${known.join(", ")}.`);
  }
  for (const [key, s] of Object.entries(factor.settings ?? {})) {
    if (!VARIABLE.test(key))
      fail(`setting "${key}" needs a name written like a variable, such as "maxAmount".`);
    if (typeof s?.about !== "string" || !s.about)
      fail(`setting "${key}" needs an "about" sentence.`);
    const nums = [s.value, s.min, s.max, s.step];
    if (!nums.every((n) => typeof n === "number" && Number.isFinite(n)) || !(s.step > 0))
      fail(`setting "${key}" needs a number "value", "min", "max" and a "step" above 0.`);
    if (s.min > s.max || s.value < s.min || s.value > s.max)
      fail(`setting "${key}" must have min ≤ value ≤ max.`);
  }
  return factor;
}

/**
 * Use a factor in a `difficulty` list, with any settings changed from its defaults:
 * `R.use(factors.looksAlike, { maxAmount: 1.5 })`.
 */
export function use(factor: Factor, settings: Record<string, number> = {}): FactorUse {
  const all: Record<string, number> = {};
  for (const [key, s] of Object.entries(factor.settings)) all[key] = s.value;
  for (const [key, value] of Object.entries(settings)) {
    if (!(key in all))
      throw new DefinitionError(
        `Factor "${factor.id}" has no setting "${key}". Its settings are: ${Object.keys(all).join(", ") || "none"}.`,
      );
    if (typeof value !== "number" || !Number.isFinite(value))
      throw new DefinitionError(`Factor "${factor.id}": setting "${key}" must be a number.`);
    all[key] = value;
  }
  return { factor, settings: all };
}

/** A setting, written briefly. */
const setting = (value: number, min: number, max: number, step: number, about: string) =>
  ({ value, min, max, step, about }) satisfies FactorSetting;

const isWord = (word: string, line: LineView) =>
  line.lexicon.has(word) || line.lexicon.has(word.toLowerCase());

/**
 * A factor from how close the typo's word stays to the original under a measure: up to
 * `maxAmount` for no change at all, nothing at `neutralDistance`, and `maxAmount` off at
 * twice that or more. Name the measure by id or role, such as "sight".
 */
export function likeness(options: {
  id: string;
  measure: string;
  about: string;
  alike: string;
  different: string;
  maxAmount?: number;
  neutralDistance?: number;
  /**
   * What to compare: the whole word the typo is in (the default), or only the text it changes,
   * where one wrong character shows as much in a long word as in a short one.
   */
  of?: "word" | "change";
}): Factor {
  const byWord = options.of !== "change";
  return defineFactor({
    id: options.id,
    about: options.about,
    byWord,
    reads: "distance",
    formula: "maxAmount * clamp((neutralDistance - distance) / neutralDistance, -1, 1)",
    settings: {
      maxAmount: setting(
        options.maxAmount ?? 1,
        0,
        3,
        0.05,
        `Added when the typo is the same as the word under the ${options.measure} measure, and taken off when it is twice neutralDistance or more away.`,
      ),
      neutralDistance: setting(
        options.neutralDistance ?? 0.2,
        0.02,
        0.8,
        0.01,
        `The ${options.measure} distance (0 the same, 1 nothing alike) that adds nothing either way.`,
      ),
    },
    read: (edit, line, ctx, word) => {
      const { was, now } = byWord
        ? word
        : { was: line.chars.slice(edit.start, edit.end).join(""), now: edit.replacement };
      return !was || !now ? null : ctx.measures.distance(options.measure, was, now);
    },
    rate: (distance, s) => {
      const near = clamp((s.neutralDistance! - distance) / s.neutralDistance!, -1, 1);
      const amount = s.maxAmount! * near;
      return reason(amount >= 0 ? options.alike : options.different, amount);
    },
  });
}

/** Is the typo's result still a word? Eyes and spell checkers both miss real words. */
const stillAWord = defineFactor({
  id: "stillAWord",
  about:
    "Whether the typo leaves a real word, such as 'bust' for 'but', or no word, such as 'bdt'.",
  byWord: true,
  reads: "isWord",
  formula: "isWord ? ifWord : ifNotAWord",
  settings: {
    ifWord: setting(0.5, -2, 3, 0.05, "Added when the typo leaves a real word."),
    ifNotAWord: setting(-0.5, -2, 2, 0.05, "Added when the typo leaves no word."),
  },
  read: (_edit, line, _ctx, { now }) =>
    now == null || !now || /\s/.test(now) ? null : isWord(now, line) ? 1 : 0,
  rate: (value, s) =>
    value ? reason("still a real word", s.ifWord!) : reason("not a word", s.ifNotAWord!),
});

/** A real word that is much rarer than the original stands out. */
const muchRarer = defineFactor({
  id: "muchRarer",
  about:
    "Whether a typo that leaves a real word leaves a much rarer one, such as 'wold' for 'world'.",
  byWord: true,
  reads: "gap",
  formula: "gap > rarityGap ? amount : 0",
  settings: {
    amount: setting(-0.5, -2, 2, 0.05, "Added when the word left is much rarer than the original."),
    rarityGap: setting(
      0.4,
      0.05,
      1,
      0.05,
      "How much rarer it must be, on the rarity measure from 0 (commonest) to 1 (unknown).",
    ),
  },
  read: (_edit, line, ctx, { was, now }) => {
    if (was == null || now == null || !now || !isWord(now, line)) return null;
    const rarity = (text: string) => (ctx.measures.encode("rarity", text) as number | null) ?? 1;
    return round(rarity(now) - rarity(was));
  },
  rate: (gap, s) => (gap > s.rarityGap! ? reason("much rarer word", s.amount!) : null),
});

/** New text much rarer than the text it replaces stands out, whatever word it is in. */
const rarerText = defineFactor({
  id: "rarerText",
  about:
    "How much rarer the new text is than the text it replaces, such as 禁 in place of the everyday 噉. Suits languages whose typos swap whole characters or words.",
  reads: "gap",
  formula: "amount * clamp((gap - noGap) / (fullGap - noGap), 0, 1)",
  settings: {
    amount: setting(-1, -3, 2, 0.05, "Added when the new text is rarer by fullGap or more."),
    noGap: setting(
      0.1,
      0,
      1,
      0.05,
      "The gap on the rarity measure, from 0 (commonest) to 1 (unknown), up to which nothing is added.",
    ),
    fullGap: setting(0.4, 0.05, 1, 0.05, "The gap that adds all of amount."),
  },
  read: (edit, line, ctx) => rarityGap(edit, edit.replacement, line, ctx),
  rate: (gap, s) => {
    const room = Math.max(0.01, s.fullGap! - s.noGap!);
    return reason("rarer text", s.amount! * clamp((gap - s.noGap!) / room, 0, 1));
  },
});

/**
 * How much rarer a replacement is than the text it replaces, on the rarity measure: above 0
 * when it is rarer. Text of several words is as common as its commonest one, since losing an
 * everyday word is what readers notice. Null when text was only added or dropped.
 */
export function rarityGap(
  { start, end }: { start: number; end: number },
  replacement: string,
  line: LineView,
  { measures }: Pick<RuleContext, "measures">,
): number | null {
  const was = line.chars.slice(start, end).join("");
  if (!was.trim() || !replacement.trim()) return null;
  const rarity = (text: string) => (measures.encode("rarity", text) as number | null) ?? 1;
  const words = line.tokens.filter((t) => t.start >= start && t.end <= end).map((t) => t.text);
  return round(rarity(replacement) - Math.min(rarity(was), ...words.map(rarity)));
}

/** How alike the typo looks, by the language's sight measure. */
const looksAlike = likeness({
  id: "looksAlike",
  measure: "sight",
  about: "How alike the typo looks to the word, by the language's sight measure.",
  alike: "looks alike",
  different: "looks different",
});

/** How alike the typo sounds, by the language's sound measure. */
const soundsAlike = likeness({
  id: "soundsAlike",
  measure: "sound",
  about: "How alike the typo sounds to the word, by the language's sound measure.",
  alike: "sounds alike",
  different: "sounds different",
});

/** Letters and digits in a word. */
const letters = (word: string) => chars(word).filter((ch) => isLetter(ch)).length;

/** Long or short words: a typo in a short, common word may slip by, or the other way round. */
const wordLength = defineFactor({
  id: "wordLength",
  about: "How long the word is, in letters: longer or shorter than usualLength.",
  byWord: true,
  reads: "length",
  formula: "clamp(amountPerLetter * (length - usualLength), -maxAmount, maxAmount)",
  settings: {
    amountPerLetter: setting(
      0,
      -0.5,
      0.5,
      0.05,
      "Added for each letter the word is longer than usualLength, and taken off for each letter shorter.",
    ),
    usualLength: setting(5, 1, 12, 1, "The length, in letters, that adds nothing."),
    maxAmount: setting(1, 0, 3, 0.05, "The most this factor can add or take off."),
  },
  read: (_edit, _line, _ctx, { was }) => (was ? letters(was) : null),
  rate: (length, s) => {
    const amount = clamp(
      s.amountPerLetter! * (length - s.usualLength!),
      -s.maxAmount!,
      s.maxAmount!,
    );
    return reason(length > s.usualLength! ? "longer word" : "shorter word", amount);
  },
});

/** Readers look hardest at a word's first and last letters. */
const wordEdge = defineFactor({
  id: "wordEdge",
  about: "Whether the typo changes the word's first or last letter, which readers notice most.",
  byWord: true,
  reads: "edges",
  formula: "(edges & 1 ? atFirstLetter : 0) + (edges & 2 ? atLastLetter : 0)",
  settings: {
    atFirstLetter: setting(-0.5, -2, 2, 0.05, "Added when the typo changes the first letter."),
    atLastLetter: setting(-0.25, -2, 2, 0.05, "Added when the typo changes the last letter."),
  },
  // 1 for the first letter, 2 for the last, 3 for both, 0 for neither.
  read: (_edit, _line, _ctx, { was, now }) => {
    if (!was || !now || was === now) return null;
    const a = chars(was);
    const b = chars(now);
    let start = 0;
    while (start < a.length && start < b.length && a[start] === b[start]) start++;
    let end = 0;
    const room = Math.min(a.length, b.length) - start;
    while (end < room && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
    return (start === 0 ? 1 : 0) + (end === 0 ? 2 : 0);
  },
  rate: (value, s) =>
    [
      value & 1 ? reason("first letter", s.atFirstLetter!) : null,
      value & 2 ? reason("last letter", s.atLastLetter!) : null,
    ].filter((r): r is DifficultyAmount => r != null),
});

/** Readers skim the commonest words, so a typo in one is easy to miss. */
const commonWord = defineFactor({
  id: "commonWord",
  about: "How common the word is in the subtitles being played: readers skim the commonest.",
  reads: "rank",
  formula: "maxAmount * clamp(1 - (rank - 1) / topRanks, 0, 1)",
  settings: {
    maxAmount: setting(
      0.5,
      -2,
      2,
      0.05,
      "Added for the commonest word, and less for each rank down.",
    ),
    topRanks: setting(
      20,
      1,
      200,
      1,
      "How many of the commonest words count: the word at this rank and below adds nothing.",
    ),
  },
  read: (_edit, _line, ctx, { was }) => (was?.trim() ? ctx.corpus.wordRank(was.trim()) : null),
  rate: (rank, s) =>
    reason("common word", s.maxAmount! * Math.max(0, 1 - (rank - 1) / s.topRanks!)),
});

/** A form readers see all the time reads as right, even where a style forbids it. */
const familiarForm = defineFactor({
  id: "familiarForm",
  about:
    "How common the form the typo writes is: readers pass over a form they see all the time, and stop at a rare one.",
  byWord: true,
  reads: "rarity",
  formula: "maxAmount * clamp(1 - rarity / fadesAt, 0, 1)",
  settings: {
    maxAmount: setting(
      1,
      0,
      3,
      0.05,
      "Added when the form is among the commonest, and less the rarer it is.",
    ),
    fadesAt: setting(
      0.5,
      0.05,
      1,
      0.05,
      "The rarity, from 0 (commonest) to 1 (unknown), at which it adds nothing.",
    ),
  },
  read: (_edit, _line, ctx, { now }) =>
    now?.trim() ? ((ctx.measures.encode("rarity", now.trim()) as number | null) ?? 1) : null,
  rate: (rarity, s) => reason("familiar form", s.maxAmount! * clamp(1 - rarity / s.fadesAt!, 0, 1)),
});

/** With time to look, a word everyone knows by sight is where a wrong form shows first. */
const everydayWord = defineFactor({
  id: "everydayWord",
  about:
    "How common the right word is: everyone knows an everyday word by sight, so writing it as another is easy to spot with time to look. Text only added or left out has no such word.",
  reads: "rarity",
  formula: "amount * clamp((fadesAt - rarity) / (fadesAt - knownTo), 0, 1)",
  settings: {
    amount: setting(-1, -3, 1, 0.05, "Added for a word that is no rarer than knownTo."),
    knownTo: setting(
      0.2,
      0,
      1,
      0.05,
      "The rarity, from 0 (commonest) to 1 (unknown), up to which everyone knows a word.",
    ),
    fadesAt: setting(0.5, 0.05, 1, 0.05, "The rarity at which it adds nothing."),
  },
  read: ({ start, end, replacement }, line, ctx, { was }) =>
    was?.trim() && replacement.trim() && line.chars.slice(start, end).join("").trim()
      ? ((ctx.measures.encode("rarity", was.trim()) as number | null) ?? 1)
      : null,
  rate: (rarity, s) => {
    const room = Math.max(0.01, s.fadesAt! - s.knownTo!);
    return reason("everyday word", s.amount! * clamp((s.fadesAt! - rarity) / room, 0, 1));
  },
});

/** The better a line still reads with a typo in it, the less there is to notice. */
const readsNaturally = defineFactor({
  id: "readsNaturally",
  about:
    "How naturally the line still reads where a word was added, left out or swapped, by which words are said side by side (see `R.readsWell`).",
  reads: "reads",
  formula: "ifOddly + (ifWell - ifOddly) * clamp((reads - oddly) / (well - oddly), 0, 1)",
  settings: {
    ifOddly: setting(-0.8, -3, 2, 0.05, "Added when it reads oddly."),
    ifWell: setting(0.5, -2, 3, 0.05, "Added when it reads as well as any line."),
    oddly: setting(0.4, 0, 0.95, 0.01, "What counts as odd: 0.5 is how words fall by chance."),
    well: setting(0.8, 0.05, 1, 0.01, "What counts as reading well."),
  },
  read: (edit) => edit.features.reads ?? null,
  rate: (reads, s) => {
    const range = s.well! - s.oddly! || 1e-6;
    const share = clamp((reads - s.oddly!) / range, 0, 1);
    return reason(
      share >= 0.5 ? "reads well" : "reads oddly",
      s.ifOddly! + (s.ifWell! - s.ifOddly!) * share,
    );
  },
});

/** A typo that sits at a line break, such as a word repeated at the end of one line and the start of the next. */
const acrossLineBreak = defineFactor({
  id: "acrossLineBreak",
  about: "Whether the typo sits at a line break, such as a word repeated across two lines.",
  reads: "atBreak",
  formula: "atBreak ? amount : 0",
  settings: {
    amount: setting(1, -2, 3, 0.05, "Added when the typo sits at a line break."),
  },
  read: (edit, line) => (line.chars[edit.start] === "\n" ? 1 : 0),
  rate: (value, s) => (value ? reason("across a line break", s.amount!) : null),
});

/**
 * The places in a line, counted in words, where each Chinese character is a place of its own:
 * what an eye steps over.
 */
function placesIn(line: LineView, from: number, to: number): number {
  let places = 0;
  for (const token of line.tokens) {
    if (token.end <= from || token.start >= to || token.tags.has("punctuation")) continue;
    const han = line.chars
      .slice(Math.max(from, token.start), Math.min(to, token.end))
      .filter((ch) => isHan(ch)).length;
    // A word of letters counts once it lies wholly on this side.
    places += han || (token.start >= from && token.end <= to ? 1 : 0);
  }
  return places;
}

/** Eyes land on the start of a line, so a typo there is seen at once. */
const lineStart = defineFactor({
  id: "lineStart",
  about:
    "How near the typo is to the start of its line, in words, or in characters for Chinese. Readers' eyes land there, so a typo is easier to spot.",
  reads: "before",
  formula: "before == 0 ? first : before <= nearby ? near : 0",
  settings: {
    first: setting(-1, -3, 1, 0.05, "Added when nothing comes before the typo."),
    near: setting(-0.3, -3, 1, 0.05, "Added when only a few places come before it: up to nearby."),
    nearby: setting(0, 0, 10, 1, "How many places after the first count as near the start."),
  },
  read: (edit, line) => placesIn(line, 0, edit.start),
  rate: (before, s) =>
    before === 0
      ? reason("start of the line", s.first!)
      : before <= s.nearby!
        ? reason("near the start", s.near!)
        : null,
});

/** Eyes rest at the end of a line before they leave it. */
const lineEnd = defineFactor({
  id: "lineEnd",
  about:
    "How near the typo is to the end of its line, in words, or in characters for Chinese. Readers' eyes rest there, so a typo is a little easier to spot.",
  reads: "after",
  formula: "after == 0 ? last : after <= nearby ? near : 0",
  settings: {
    last: setting(-0.3, -3, 1, 0.05, "Added when nothing comes after the typo."),
    near: setting(-0.15, -3, 1, 0.05, "Added when only a few places come after it: up to nearby."),
    nearby: setting(0, 0, 10, 1, "How many places before the last count as near the end."),
  },
  read: (edit, line) => placesIn(line, edit.end, line.chars.length),
  rate: (after, s) =>
    after === 0
      ? reason("end of the line", s.last!)
      : after <= s.nearby!
        ? reason("near the end", s.near!)
        : null,
});

/** How many letters or characters of the typo's phrase it leaves as they were. */
function restOfPhrase(edit: RawEdit, line: LineView): number {
  let [from, to] = [edit.start, edit.end];
  while (from > 0 && !line.clauseStartsAt(from)) from--;
  while (to < line.chars.length && !line.clauseEndsAt(to)) to++;
  const others = [...line.chars.slice(from, edit.start), ...line.chars.slice(edit.end, to)];
  return others.filter((ch) => isLetter(ch)).length;
}

/** In a phrase of two or three words there is hardly anywhere else to look. */
const shortPhrase = defineFactor({
  id: "shortPhrase",
  about:
    "How little else there is in the typo's phrase, in letters, or in characters for Chinese. With hardly anything around it, a typo is easy to spot.",
  reads: "others",
  formula: "amount * clamp((longEnough - others) / (longEnough - 1), 0, 1)",
  settings: {
    amount: setting(-0.6, -4, 1, 0.05, "Added when at most one other stands in the phrase."),
    longEnough: setting(5, 2, 60, 1, "How many others there must be to add nothing."),
  },
  read: restOfPhrase,
  rate: (others, s) =>
    reason("short phrase", s.amount! * clamp((s.longEnough! - others) / (s.longEnough! - 1), 0, 1)),
});

/** Eyes start afresh after a comma or a stop, though less than at a new line. */
const phraseStart = defineFactor({
  id: "phraseStart",
  about: "Whether the typo starts a phrase inside its line, after punctuation.",
  reads: "startsPhrase",
  formula: "startsPhrase ? amount : 0",
  settings: { amount: setting(-0.4, -3, 1, 0.05, "Added when it does.") },
  read: (edit, line) => (edit.start > 0 && line.clauseStartsAt(edit.start) ? 1 : 0),
  rate: (starts, s) => (starts ? reason("start of a phrase", s.amount!) : null),
});

/** A change of more than one character gives the eye more to notice. */
const biggerChange = defineFactor({
  id: "biggerChange",
  about: "How many characters the change covers after the first, in the longer of the two texts.",
  reads: "extra",
  formula: "perCharacter * extra",
  settings: {
    perCharacter: setting(-0.4, -2, 1, 0.05, "Added for each character after the first."),
  },
  read: (edit) => Math.max(1, chars(edit.replacement).length, edit.end - edit.start) - 1,
  rate: (extra, s) => (extra ? reason("bigger change", s.perCharacter! * extra) : null),
});

/** A typo is harder to find in a long line. */
const longLine = defineFactor({
  id: "longLine",
  about: "Whether the line is long, so there is more to read before the typo goes by.",
  reads: "letters",
  formula: "letters >= fromLetters ? amount : 0",
  settings: {
    amount: setting(0.5, -2, 2, 0.05, "Added when the line has at least fromLetters letters."),
    fromLetters: setting(45, 10, 120, 1, "The fewest letters and digits a long line has."),
  },
  read: (_edit, line) => line.spoken,
  rate: (spoken, s) => (spoken >= s.fromLetters! ? reason("long line", s.amount!) : null),
});

/** A line that flashes by faster than usual for its track. */
const fastLine = defineFactor({
  id: "fastLine",
  about: "How much faster the line goes by than the usual line of its subtitles.",
  reads: "speed",
  formula: "maxAmount * clamp((speed - 1) / (fullAtSpeed - 1), 0, 1)",
  settings: {
    maxAmount: setting(
      1,
      0,
      3,
      0.05,
      "Added for a line read at fullAtSpeed times the usual speed or faster.",
    ),
    fullAtSpeed: setting(
      1.5,
      1.1,
      3,
      0.05,
      "How many times the usual speed earns all of maxAmount; at the usual speed it adds nothing.",
    ),
  },
  read: (_edit, line, ctx) => {
    const speed = line.spoken / Math.max(0.5, line.cue.end - line.cue.start);
    return round(speed / ctx.medianSpeed);
  },
  rate: (ratio, s) =>
    reason("fast line", s.maxAmount! * clamp((ratio - 1) / (s.fullAtSpeed! - 1), 0, 1)),
});

/** The core's factors, which work in any language. */
export const factors = {
  stillAWord,
  muchRarer,
  looksAlike,
  soundsAlike,
  wordLength,
  wordEdge,
  commonWord,
  familiarForm,
  everydayWord,
  rarerText,
  lineStart,
  lineEnd,
  phraseStart,
  shortPhrase,
  acrossLineBreak,
  readsNaturally,
  biggerChange,
  longLine,
  fastLine,
};
