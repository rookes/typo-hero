/**
 * Word lists the English rules use. They were written for this pack.
 */

/**
 * Words that are often confused, though they do not sound the same. (Words that do sound the
 * same come from the language's sound measure.)
 */
export const CONFUSED: string[][] = [
  ["then", "than"],
  ["lose", "loose"],
  ["accept", "except"],
  ["affect", "effect"],
  ["quite", "quiet"],
  ["were", "where", "we're"],
  ["of", "off"],
  ["advice", "advise"],
  ["breath", "breathe"],
  ["chose", "choose"],
  ["desert", "dessert"],
  ["later", "latter"],
  ["lead", "led"],
  ["since", "sense"],
  ["though", "through", "thorough"],
  ["want", "won't"],
  ["were", "we're"],
  ["are", "our"],
  ["an", "and"],
  ["in", "on"],
];

/** Short, common words that a quick typist leaves out without noticing. */
// prettier-ignore
export const DROPPABLE = [
  "the", "a", "an", "to", "of", "and", "in", "is", "it", "that", "for", "on", "at", "was", "be",
  "are", "have", "just", "so", "you",
];

/** Short words that get typed twice: "the the". */
export const DOUBLED = ["the", "a", "to", "of", "and", "in", "is", "that", "it", "I", "you"];
