/**
 * Whole words left out or added. Readers' eyes fill in small words, so these are among the
 * hardest typos to see. Words are the dictionary's: a character inside a longer word, such
 * as 先 in 先生, is never dropped on its own, and nothing is added inside a word.
 */
import { chars, defineRule, factors, type LineView, R, type Rule } from "@typo-hero/core";
import { SMALL_WORD } from "../../language/lexicon";
import { COUNTERS, DOUBLED, NEVER_ADDED, PARTICLES, PLAIN_TO_ADD, VERB_ENDINGS } from "../data";
import { slipDifficulty } from "../factors";
import { ifSeveral, STRANGE_UP_TO } from "./strange";

/**
 * How naturally the line must still read, from 0 to 1, with a word left out or put in (see
 * `R.reads`). In shows left out of the counts, about half the words people said read this well, and
 * one in twenty common words put there at random.
 */
const STILL_READS = 0.7;
/** A word left out is easier to believe: speech slurs over small words such as 嘅. */
const STILL_READS_WITHOUT = 0.35;

/** A final particle, or a word that ends in one (𠺢啦). */
const isEnding = (word: string) => PARTICLES.includes(chars(word).at(-1)!);

export const droppedWord: Rule = defineRule({
  id: "dropped-word",
  kind: "dropped",
  about: "Leaves out a small word where the line still reads well, such as 嘅, 都, 可以 or 我.",
  where: R.tokens({ tag: SMALL_WORD }),
  // A particle that ends a clause (係我嘅) is never dropped: speakers are often so vague about
  // them that nobody could say one is missing. 唔 has rules of its own (see ./careless.ts).
  when: (t, line) =>
    t.text !== "唔" &&
    (!line.clauseEndsAt(t.end) || !(isEnding(t.text) || line.clauseStartsAt(t.start))),
  change: R.readsWell(R.drop(), { min: STILL_READS_WITHOUT }),
  upToLevel: ifSeveral,
  weight: 0.8,
  examples: { 我都想去: ["我想去"], 佢走咗喇: ["佢走喇"] },
  never: { 先生好: ["生好"], 都: [""], 係我嘅: ["係我"], "係我嘅，走啦": ["係我，走啦"] },
});

/**
 * 嘅, 咗, 緊 and the like lean on the word before them, so hardly any phrase starts with one. Speech
 * slurs over them, and nobody misses one, even where the line needs it.
 */
const leans = (word: string, { lexicon }: LineView) =>
  chars(word).length === 1 && !lexicon.hasTag(word, "noun") && lexicon.collocation("", word) < 0.17;

export const droppedLeaning: Rule = defineRule({
  id: "dropped-leaning",
  kind: "dropped",
  about: "Leaves out a small word that leans on the one before it, such as 嘅 or 咗.",
  where: R.tokens({ tag: SMALL_WORD }),
  when: (t, line) => leans(t.text, line) && !line.clauseEndsAt(t.end),
  change: R.drop(),
  weight: 0.4,
  examples: { 我嘅書: ["我書"], 佢走咗喇: ["佢走喇"] },
  never: { 係我嘅: ["係我"] },
});

export const droppedMeasure: Rule = defineRule({
  id: "dropped-measure",
  kind: "dropped",
  about: "Leaves out a measure word after a number or pointer, such as 隻 in 三隻貓.",
  where: R.eachChar({ is: { tag: "measure", han: true }, after: COUNTERS, before: { han: true } }),
  change: R.drop(),
  weight: 0.5,
  examples: { 三隻貓: ["三貓"] },
});

/** A word that may be added: short, and no particle that would end the clause. 唔 has its own rules. */
const mayAdd = (word: string) =>
  word !== "唔" && !NEVER_ADDED.includes(word) && chars(word).length <= 2 && !isEnding(word);

/** The small words, 嘅 among them since it also joins words, and those often said beside a gap. */
const SMALL = R.insert(({ lexicon }) =>
  [...lexicon.withTag(SMALL_WORD)].filter((word) => mayAdd(word) || word === "嘅"),
);
const COMPANIONS = R.collocates();

/** A word this strongly tied to the end of a phrase (嗬, 𠸏話) is said there or not as one likes. */
const ENDS_PHRASES = 0.8;

const isVerbEnding = (word: string) => VERB_ENDINGS.includes(word);

/** Whether an ending such as 咗 may stand at a place: after a verb (食, 睇下) or an adjective (好). */
const followsVerb = (at: number, { tokenAt, lexicon }: LineView) => {
  const word = tokenAt(at - 1)?.text ?? "";
  const isVerb = lexicon.hasTag(word, "verb") || lexicon.hasTag(chars(word)[0] ?? "", "verb");
  return isVerb || lexicon.hasTag(word, "adjective");
};

export const addedWord: Rule = defineRule({
  id: "added-word",
  kind: "added",
  about: "Adds a short word where it would naturally fall, such as 嘅, 都 or 返.",
  where: R.gaps({ at: "word-edge" }),
  // Particles are left alone where a clause ends, as when words are dropped.
  when: (t, line) => !line.clauseEndsAt(t.end) || !line.clauseStartsAt(t.end),
  change: R.asOftenAsSaid(
    R.readsWell(
      (t, line, ctx) => {
        const small = SMALL(t, line, ctx);
        const others = COMPANIONS(t, line, ctx).filter(
          ({ replacement: word }) => mayAdd(word) && !line.lexicon.hasTag(word, SMALL_WORD),
        );
        const afterVerb = followsVerb(t.start, line);
        // Nothing but another ending parts a verb from its own (食 | 到).
        const partsVerb = afterVerb && isVerbEnding(line.tokenAt(t.end)?.text ?? "");
        return [...small, ...others].filter(({ replacement: word }) => {
          const c = chars(word);
          // A character beside its own copy is a doubled one, which is another mistake.
          const doubles = c[0] === t.before || c.at(-1) === t.after;
          const tags = word === "嘅" || line.lexicon.collocation(word, "") >= ENDS_PHRASES;
          const strays = isVerbEnding(word) ? !afterVerb : partsVerb;
          return !doubles && !strays && !(tags && line.clauseEndsAt(t.end));
        });
      },
      { min: STILL_READS },
    ),
    { limit: 12 },
  ),
  upToLevel: (...typo) =>
    PLAIN_TO_ADD.includes(typo[1].replacement) ? STRANGE_UP_TO : ifSeveral(...typo),
  examples: { 佢係學生: ["佢就係學生"], 係為佢做: ["係因為佢做"] },
  never: { 我哋去: ["我都哋去"], 係我: ["係我嘅", "係我啦"] },
});

export const doubledWord: Rule = defineRule({
  id: "doubled-word",
  kind: "added",
  about: "Types a small word twice, such as 我我.",
  where: R.tokens({ is: DOUBLED }),
  change: R.double(),
  weight: 0.5,
  // A doubled character stands out more than another one put in, but for one on each of two lines.
  difficulty: [-0.8, ...slipDifficulty, R.use(factors.acrossLineBreak, { amount: 1 })],
  examples: { 我想去: ["我我想去"] },
  never: ["我哋"],
});

export const wordRules = [droppedLeaning, droppedMeasure, droppedWord, addedWord, doubledWord];
