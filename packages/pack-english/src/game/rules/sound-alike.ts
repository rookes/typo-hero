/**
 * Sound-alikes: a word swapped for one that sounds the same or close, such as "their" for
 * "there". Spell checkers miss these, so proofreaders must catch them.
 */
import { type DifficultyPart, defineRule, R, type Rule } from "@typo-hero/core";
import { CONFUSED } from "../data";

/**
 * Words that sound the same come from the language's sound measure, so this pack needs no
 * list of them. The game's choice is which ones make fair typos: only common words, since
 * "their" for "there" is a slip anyone could make, but "thur" for "there" is not.
 */
export const sameSound: Rule = defineRule({
  id: "same-sound",
  kind: "sound-alike",
  about: "Swaps a word for a common one that sounds the same, such as 'their' for 'there'.",
  where: R.tokens({ words: true }),
  change: R.similarWords({ by: { sound: 0 }, maxRarity: 0.1 }),
  examples: {
    "Put it there.": ["Put it their.", "Put it they're."],
    "It’s fine.": ["Its fine."],
    "Your turn.": ["You're turn."],
  },
  never: { "It’s fine.": ["It's fine."] },
});

/** Words that are often confused but do not sound the same come from a list. */
export const confusedWords: Rule = defineRule({
  id: "confused-words",
  kind: "sound-alike",
  about: "Swaps a word for one that is often confused with it, such as 'then' for 'than'.",
  where: R.tokens({ is: CONFUSED.flat(), ignoreCase: true }),
  change: R.swapWithin(CONFUSED, { ignoreCase: true }),
  examples: { "Bigger than me.": ["Bigger then me."], "Don't lose it": ["Don't loose it"] },
});

export const soundAlikeRules = [sameSound, confusedWords];

/** How hard a sound-alike is to spot: harder still when it sounds exactly the same. */
export const soundAlikeDifficulty: DifficultyPart[] = [
  R.base(3),
  R.byMeasure("sound", (distance) => (distance === 0 ? 0.5 : 0), "sounds the same"),
];
