/**
 * Word lists the English rules use. They were written for this pack.
 */

/** Words that sound the same but are spelled differently. Writers mix these up all the time. */
export const SAME_SOUND: string[][] = [
  ["their", "there", "they're"],
  ["your", "you're"],
  ["its", "it's"],
  ["whose", "who's"],
  ["to", "too", "two"],
  ["hear", "here"],
  ["know", "no"],
  ["knew", "new"],
  ["right", "write"],
  ["weather", "whether"],
  ["piece", "peace"],
  ["break", "brake"],
  ["by", "buy", "bye"],
  ["for", "four"],
  ["one", "won"],
  ["wait", "weight"],
  ["week", "weak"],
  ["where", "wear"],
  ["which", "witch"],
  ["whole", "hole"],
  ["would", "wood"],
  ["allowed", "aloud"],
  ["passed", "past"],
  ["meet", "meat"],
  ["see", "sea"],
  ["threw", "through"],
  ["night", "knight"],
  ["plain", "plane"],
  ["road", "rode"],
  ["tail", "tale"],
  ["heard", "herd"],
  ["missed", "mist"],
  ["we'll", "wheel"],
  ["I'll", "aisle"],
];

/** Words that sound alike, or look alike, and are often confused. */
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

/**
 * Short, common words that a quick typist leaves out without noticing. "That" is left out of
 * this list and the next: dropping or doubling it often leaves correct English ("I think
 * he's right", "I knew that that was true"). It can come back once the parser tags parts of
 * speech.
 */
// prettier-ignore
export const DROPPABLE = [
  "the", "a", "an", "to", "of", "and", "in", "is", "it", "for", "on", "at", "was", "be", "are",
  "have", "just", "so", "you",
];

/** Short words that get typed twice: "the the". */
export const DOUBLED = ["the", "a", "to", "of", "and", "in", "is", "it", "I", "you"];
