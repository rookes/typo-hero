/**
 * Sound-alikes: a word swapped for one that sounds the same or close, such as "their" for
 * "there". Spell checkers miss these, so proofreaders must catch them.
 */
import {
  defineRule,
  R,
  type LineView,
  type Rule,
  type RuleContext,
  type Target,
} from "@typo-hero/core";
import { CONFUSED, SAME_SOUND } from "../data";

const words = (sets: string[][]) => sets.flat();

/**
 * Swap a word for another in its set, keeping the line's own style of apostrophe. Subtitles
 * may use a straight ' or a curly ’, and the lists use straight ones.
 *
 * This shows how a rule can wrap a kit helper in its own code.
 */
const swapKeepingApostrophes = (sets: string[][]) => {
  const swap = R.swapWithin(sets, { ignoreCase: true });
  return (t: Target, line: LineView, ctx: RuleContext) => {
    const found = swap({ ...t, text: t.text.replace(/’/g, "'") }, line, ctx);
    if (!line.text.includes("’")) return found;
    return found.map((s) => ({ ...s, replacement: s.replacement.replace(/'/g, "’") }));
  };
};

/** Words the tokens are compared with: both apostrophe styles. */
const withCurly = (list: string[]) => [...list, ...list.map((w) => w.replace(/'/g, "’"))];

export const sameSound: Rule = defineRule({
  id: "same-sound",
  kind: "sound-alike",
  about: "Swaps a word for one that sounds the same, such as 'their' for 'there'.",
  where: R.tokens({ is: withCurly(words(SAME_SOUND)), ignoreCase: true }),
  change: swapKeepingApostrophes(SAME_SOUND),
  difficulty: 3.5,
  examples: {
    "Put it there.": ["Put it their.", "Put it they're."],
    "It’s fine.": ["Its fine."],
    "Your turn.": ["You're turn."],
  },
  never: { "It’s fine.": ["It's fine."] },
});

export const confusedWords: Rule = defineRule({
  id: "confused-words",
  kind: "sound-alike",
  about: "Swaps a word for one that is often confused with it, such as 'then' for 'than'.",
  where: R.tokens({ is: withCurly(words(CONFUSED)), ignoreCase: true }),
  change: swapKeepingApostrophes(CONFUSED),
  difficulty: 3,
  examples: { "Bigger than me.": ["Bigger then me."], "Don't lose it": ["Don't loose it"] },
});

export const soundAlikeRules = [sameSound, confusedWords];
