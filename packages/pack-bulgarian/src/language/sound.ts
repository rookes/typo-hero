/**
 * The Bulgarian sound measure: how alike two spellings sound, for any spelling, made-up words
 * included. Bulgarian is written almost as it is spoken, so a few rules turn letters into
 * sounds: щ is "шт", ю and я are "у" and "а" after a soft consonant or "й", and consonants
 * harden or soften to match the next one and at a word's end (град sounds like грат).
 *
 * What the letters cannot say is where the stress falls, which matters because unstressed
 * vowels blur: а with ъ, о with у and, less so, е with и. The stress of listed words comes
 * from Wiktionary (data/wiktionary.json).
 *
 * It is hand-written because no light library does this. See DESIGN.md, Measures.
 */
import { defineMeasure, editDistance, type EditCosts, type Measure } from "@typo-hero/core";
import { BLURRED_PAIRS, VOICE_PAIRS, VOICELESS } from "./letters";

/** How far apart two sounds are, from 0 (the same) to 1 (nothing alike). */
export const SOUND_COSTS = {
  /** Two vowels that blur, where the stress is known to fall elsewhere. */
  blurred: { аъ: 0.2, оу: 0.25, еи: 0.4 } as Readonly<Record<string, number>>,
  /** What is added when nobody knows whether the vowel is stressed. */
  stressUnknown: 0.25,
  /** Two vowels that blur, when the stress falls on one of them. */
  stressed: 0.9,
  /** A voiced consonant for its voiceless partner, where both can be heard. */
  voice: 0.6,
  /** A consonant said once or twice: "рана" and "ранна". */
  doubled: 0.1,
  /** The т or д that nobody says in "честно" or "празник". */
  silent: 0.1,
  /** A soft consonant for a hard one: "синьо" and "сино". */
  soft: 0.5,
};

/** Where a vowel stands: under the stress, away from it, or nobody knows. */
const STRESSED = "́";
const UNSTRESSED = "̆";

const isVowel = (sound: string | undefined) => !!sound && "аъоуеи".includes(sound[0]!);
const partner = new Map(VOICE_PAIRS.flatMap(([a, b]) => [[a, b] as const, [b, a] as const]));
const harden = new Map(VOICE_PAIRS.map(([voiced, voiceless]) => [voiced, voiceless]));
const voice = new Map(VOICE_PAIRS.map(([voiced, voiceless]) => [voiceless, voiced]));
const blurs = new Set(BLURRED_PAIRS.flatMap(([a, b]) => [a + b, b + a]));

/** The letters that are not sounds of their own. */
const SPELLED: Record<string, string> = { щ: "шт", ѝ: "и" };

/**
 * A word as a list of sounds, each written with the letter usually used for it. Vowels carry
 * a mark for the stress: `stress` is the number of the stressed vowel, from 0, or null when
 * unknown.
 */
function wordSounds(word: string, stress: number | null): string[] {
  const letters = [...word].flatMap((ch) => [...(SPELLED[ch] ?? ch)]);
  const vowels = letters.filter((ch) => "аъоуеиюя".includes(ch)).length;
  // A word's only vowel has the stress.
  const at = vowels === 1 ? 0 : stress;
  const out: string[] = [];
  let vowel = 0;
  const addVowel = (sound: string) => {
    out.push(sound + (at === null ? "" : vowel === at ? STRESSED : UNSTRESSED));
    vowel++;
  };
  letters.forEach((ch) => {
    if (ch === "ю" || ch === "я") {
      out.push("й");
      addVowel(ch === "ю" ? "у" : "а");
    } else if (ch === "ь") out.push("й");
    else if (isVowel(ch)) addVowel(ch);
    else out.push(ch);
  });
  // From the end back, each consonant matches the voice of the next: сграда as зграда,
  // изток as исток. At the end of a word it is voiceless. Before в nothing changes.
  for (let i = out.length - 1; i >= 0; i--) {
    const sound = out[i]!;
    const next = out[i + 1];
    if (next === undefined || VOICELESS.includes(next)) out[i] = harden.get(sound) ?? sound;
    else if (harden.has(next) && next !== "в") out[i] = voice.get(sound) ?? sound;
  }
  return out;
}

/** The cost of saying `to` in place of `from`. */
function changeCost(from: string, to: string): number {
  const [a, b] = [from[0]!, to[0]!];
  if (a === b) return 0;
  if (blurs.has(a + b)) {
    if (from.endsWith(STRESSED) || to.endsWith(STRESSED)) return SOUND_COSTS.stressed;
    const near = SOUND_COSTS.blurred[a + b] ?? SOUND_COSTS.blurred[b + a]!;
    return from.endsWith(UNSTRESSED) || to.endsWith(UNSTRESSED)
      ? near
      : near + SOUND_COSTS.stressUnknown;
  }
  return partner.get(a) === b ? SOUND_COSTS.voice : 1;
}

/** The cost of a sound being there or not, given the sounds around it. */
function extraCost(sound: string, i: number, all: readonly string[]): number {
  if (!isVowel(sound) && (all[i - 1] === sound || all[i + 1] === sound)) return SOUND_COSTS.doubled;
  const between = "сзшж".includes(all[i - 1] ?? "-") && "нлсц".includes(all[i + 1] ?? "-");
  if ((sound === "т" || sound === "д") && between) return SOUND_COSTS.silent;
  return sound === "й" ? SOUND_COSTS.soft : 1;
}

const costs: EditCosts = { change: changeCost, add: extraCost, remove: extraCost };

/**
 * A sound form with everything that sounds nearly alike written one way, so words that could
 * be mistaken for each other share it. Looking words up starts from it.
 */
const outline = (sounds: readonly string[]) =>
  sounds
    .filter((s, i) => isVowel(s) || sounds[i - 1] !== s)
    .filter((s, i, once) => extraCost(s, i, once) !== SOUND_COSTS.silent)
    .map((s) => ({ ъ: "а", у: "о", и: "е" })[s[0]!] ?? s[0]!)
    .join("");

/** What the sound measure needs to know about words. */
export interface SoundOptions {
  /** The number of a word's stressed vowel, from 0, or null when unknown. */
  stressOf?: (word: string) => number | null;
  /** The words a lookup may find. Common ones are enough, and keep it quick. */
  words?: () => Iterable<string>;
}

export function createSoundMeasure({
  stressOf = () => null,
  words = () => [],
}: SoundOptions = {}): Measure<string[]> {
  const encode = (text: string): string[] | null => {
    const list = text.toLowerCase().match(/[а-яѝ]+/g);
    return list && list.flatMap((word) => wordSounds(word, stressOf(word)));
  };
  // Words by their outline, gathered the first time a word is looked up.
  let groups: Map<string, string[]> | null = null;
  const grouped = () => {
    if (groups) return groups;
    groups = new Map();
    for (const word of words()) {
      const form = encode(word);
      if (!form) continue;
      const key = outline(form);
      const list = groups.get(key);
      if (list) list.push(word);
      else groups.set(key, [word]);
    }
    return groups;
  };
  return defineMeasure<string[]>({
    id: "bulgarian-sound",
    role: "sound",
    about:
      "How alike two spellings sound, by Bulgarian's spelling rules, made-up words included. Unstressed vowels that blur count as close.",
    encode,
    compare: (a, b) => Math.min(1, editDistance(a, b, costs) / Math.max(a.length, b.length, 1)),
    /** Words that differ only by sounds that blur, double or fall silent. */
    near: (form) => grouped().get(outline(form)) ?? [],
  });
}
