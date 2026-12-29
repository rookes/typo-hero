/**
 * Comma slips. A comma stands before most words that open a new clause (че, който, но), and
 * leaving it out is among the commonest mistakes in Bulgarian. The opposite one is a comma
 * inside a linking phrase, such as "въпреки, че", where it seems to belong.
 */
import {
  defineRule,
  type DifficultyPart,
  type LineView,
  R,
  type Rule,
  type Target,
} from "@typo-hero/core";
import { AFTER_COMMA, NO_COMMA_BEFORE, NO_COMMA_INSIDE } from "../data";

/** The words on both sides of a gap, in small letters, with one space or line break between. */
function around(t: Target, line: LineView): [string, string] | null {
  const left = line.tokenAt(t.start - 1);
  const right = line.tokenAt(t.end + 1);
  if (!left || !right || left.tags.has("punctuation") || !/\s/.test(line.chars[t.end] ?? ""))
    return null;
  return [left.text.toLowerCase(), right.text.toLowerCase()];
}

export const lostComma: Rule = defineRule({
  id: "lost-comma",
  kind: "commas",
  about: "Leaves out the comma before a new clause, such as 'Знам че' for 'Знам, че'.",
  where: R.eachChar({ is: "," }),
  when: (t, line) => {
    const words = around(t, line);
    return !!words && AFTER_COMMA.includes(words[1]);
  },
  change: () => [{ replacement: "", note: "the comma left out" }],
  examples: {
    "Знам, че си тук.": ["Знам че си тук."],
    "Искам, но не мога.": ["Искам но не мога."],
  },
  never: ["Ела, Иване!"],
});

export const extraComma: Rule = defineRule({
  id: "extra-comma",
  kind: "commas",
  about: "Puts a comma where none belongs, such as 'въпреки, че' for 'въпреки че'.",
  where: R.gaps({ before: (ch) => /\s/.test(ch) }),
  when: (t, line) => {
    const words = around(t, line);
    if (!words) return false;
    return NO_COMMA_INSIDE.includes(words.join(" ")) || NO_COMMA_BEFORE.includes(words[1]);
  },
  change: (t, line) => [
    {
      replacement: ",",
      note: "a comma added",
      // Inside a linking phrase it is a mistake people make all the time.
      weight: NO_COMMA_INSIDE.includes(around(t, line)!.join(" ")) ? 2 : 0.15,
    },
  ],
  examples: {
    "Въпреки че вали": ["Въпреки, че вали"],
    "Бял като сняг": ["Бял, като сняг"],
  },
  never: ["Знам, че вали", "Иван дойде"],
});

export const commaRules = [lostComma, extraComma];

/** How hard a comma slip is to spot: hard, since every word is right and a comma is small. */
export const commaDifficulty: DifficultyPart[] = [3.5];
