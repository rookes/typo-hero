/**
 * Spelling slips: one letter wrong, doubled, dropped or swapped with its neighbour.
 *
 * Each rule is a plain object. `where` finds the places it could act, `when` adds
 * conditions, and `change` says what it does there. The rules carry no difficulty: every
 * spelling slip is rated the same way, by `spellingDifficulty` below, which the kind uses.
 */
import {
  clamp,
  defineRule,
  type DifficultyAmount,
  type DifficultyPart,
  R,
  type Rule,
  type RuleContext,
} from "@typo-hero/core";
import { NEIGHBOURS } from "../../language";

/** Letters of the English alphabet, in either case. */
const LETTER = (ch: string) => /^[a-z]$/i.test(ch);

/**
 * The weights that rate a spelling slip, from 1 (obvious) to 5 (subtle). Tools such as the
 * play lab pass changed weights to `spellingDifficulty` to try new ratings.
 */
export const SPELLING_DIFFICULTY = {
  /** Where every slip starts. */
  base: 2.5,
  /** Added when the slip leaves a real word ("bust" for "but"): eyes and spell checkers miss these. */
  realWord: 1.5,
  /** Added when it leaves no word ("bdt" for "but"). */
  notAWord: -0.5,
  /** Added when the word left is much rarer than the original ("wold" for "world"). */
  muchRarer: -0.5,
  /**
   * Up to this much for a slip that looks almost the same as the word, by the sight measure,
   * and up to as much off for one that looks very different.
   */
  sight: 1,
  /** The sight distance (0 the same, 1 nothing alike) that adds nothing either way. */
  sightPivot: 0.2,
  /** Like `sight`, for how alike the slip would sound, by the sound key. */
  sound: 0.6,
  /** The sound distance that adds nothing either way. */
  soundPivot: 0.25,
};
export type SpellingWeights = typeof SPELLING_DIFFICULTY;

/** From +1 (distance 0) through 0 (the pivot) to -1 (twice the pivot or more). */
const likeness = (distance: number, pivot: number) => clamp((pivot - distance) / pivot, -1, 1);
const round = (n: number) => Math.round(n * 100) / 100;

/**
 * Rate a spelling slip by the word it leaves: is it plausible (a real word), does it look
 * like the original, and would it sound like it? "bust" for "but" is a real word but looks
 * different; "buut" looks and sounds alike but is no word; "bdt" is neither.
 */
function rateSlip(was: string, now: string, w: SpellingWeights, ctx: RuleContext) {
  const parts: DifficultyAmount[] = [{ why: "base", amount: w.base }];
  if (ctx.lexicon.has(now) || ctx.lexicon.has(now.toLowerCase())) {
    parts.push({ why: "still a real word", amount: w.realWord });
    const rarity = (text: string) => (ctx.measures.encode("rarity", text) as number | null) ?? 1;
    if (rarity(now) - rarity(was) > 0.4)
      parts.push({ why: "much rarer word", amount: w.muchRarer });
  } else parts.push({ why: "not a word", amount: w.notAWord });
  const looks = round(w.sight * likeness(ctx.measures.distance("sight", was, now), w.sightPivot));
  parts.push({ why: looks >= 0 ? "looks alike" : "looks different", amount: looks });
  const sounds = round(
    w.sound * likeness(ctx.measures.distance("sound-key", was, now), w.soundPivot),
  );
  parts.push({ why: sounds >= 0 ? "sounds alike" : "sounds different", amount: sounds });
  return parts;
}

/**
 * The spelling kind's difficulty, with the given weights. A slip's rating depends only on
 * the word before and after, and common words come up again and again, so each rating is
 * kept for next time.
 */
export function spellingDifficulty(w: SpellingWeights = SPELLING_DIFFICULTY): DifficultyPart {
  const kept = new Map<string, DifficultyAmount[]>();
  return (edit, line, ctx) => {
    const was = R.originalWord(edit, line);
    const now = R.shownWord(edit, line);
    if (!was || !now) return { why: "base", amount: w.base };
    const key = `${was}\u0000${now}`;
    let parts = kept.get(key);
    if (!parts) {
      if (kept.size > 20000) kept.clear();
      kept.set(key, (parts = rateSlip(was, now, w, ctx)));
    }
    return parts;
  };
}

export const keyboardSlip: Rule = defineRule({
  id: "keyboard-slip",
  kind: "spelling",
  about: "Hits a key next to the right one, such as 'tge' for 'the'.",
  where: R.eachChar({ is: LETTER }),
  when: R.inWord({ minLength: 3 }),
  // A plain function: one suggestion for each neighbouring key, in the letter's case.
  change: (t) =>
    [...(NEIGHBOURS[t.text.toLowerCase()] ?? "")].map((key) => ({
      replacement: R.matchCase(t.text, key),
      note: `${t.text} typed as ${key}`,
    })),
  // Each letter has several neighbours, so each suggestion is made less likely.
  weight: 0.3,
  examples: { "the cat": ["tge cat", "thw cat"], Hello: ["Jello"] },
  never: ["I am", "No 42!"],
});

export const swappedLetters: Rule = defineRule({
  id: "swapped-letters",
  kind: "spelling",
  about: "Types two neighbouring letters the wrong way round, such as 'teh' for 'the'.",
  where: R.eachChar({ is: LETTER }),
  when: R.inWord({ minLength: 3 }),
  // Capitals stay where they were, so "The" becomes "Teh", not "hTe".
  change: (t, line, ctx) =>
    R.transpose()(t, line, ctx).map((s) => ({
      ...s,
      replacement: [...s.replacement]
        .map((ch, k) => R.matchCase([t.text, t.after ?? ""][k]!, ch))
        .join(""),
    })),
  examples: { "from here": ["form here", "frmo here"], "The end": ["Teh end"] },
  never: ["I am an ox"],
});

export const doubledLetter: Rule = defineRule({
  id: "doubled-letter",
  kind: "spelling",
  about: "Types a letter twice, such as 'whhat'.",
  where: R.eachChar({ is: LETTER }),
  when: R.inWord({ minLength: 3 }),
  change: R.double(),
  examples: { "the end": ["thee end", "the endd"] },
  never: ["I am"],
});

export const droppedLetter: Rule = defineRule({
  id: "dropped-letter",
  kind: "spelling",
  about: "Leaves out a letter, such as 'becuse'.",
  where: R.eachChar({ is: LETTER }),
  when: R.inWord({ minLength: 4 }),
  change: R.drop(),
  examples: { "Hello there": ["Helo there", "Hello thre"] },
  never: ["Go to it"],
});

export const spellingRules = [keyboardSlip, swappedLetters, doubledLetter, droppedLetter];
