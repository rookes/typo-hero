/**
 * Simplified Chinese, the other script Cantonese subtitles are written in. The dictionary
 * is in Hong Kong Traditional characters, so a Simplified line is read through this script:
 * converted to Traditional for the rules, with each typo written back in Simplified.
 *
 * Conversion uses OpenCC (the `opencc-js` library), which converts whole phrases, so 头发
 * becomes 頭髮 and 发财 becomes 發財. OpenCC knows standard Chinese, not Cantonese: alone,
 * it writes 系 as 系 even in 我系学生 (我係學生, "I am a student"). So where a Simplified
 * character has several Traditional forms and OpenCC used no phrase for it, the dictionary
 * chooses: the form that makes the longest, then commonest, word around it, or else the
 * commonest character. A track's script is told by its characters that are written only
 * one way. Both tables (data/scripts.json) come from Unihan.
 *
 * A second file (data/forms.json) lists the Simplified form of each everyday character, for
 * typos that leave one in a Traditional line. The sight measure reads how alike the two look
 * from it.
 */
import { chars, type Lexicon, type Script } from "@typo-hero/core";
import { LONGEST_WORD } from "./lexicon";

/** The script tables, as scripts/build-data.ts writes them. */
export interface ScriptData {
  /** Characters written only in Traditional writing. */
  hant: string;
  /** Characters written only in Simplified writing. */
  hans: string;
  /** One Simplified character a line, followed by the Traditional forms it can stand for. */
  choices: string;
}

/** The Simplified forms, as scripts/build-data.ts writes them. */
export interface FormData {
  /** One character a line: the character, its form, and how unlike they look in hundredths. */
  forms: string;
}

/** Each character in the file with its form and how unlike they look, from 0 to 1. */
export const readForms = (data: FormData): [ch: string, form: string, unlike: number][] =>
  data.forms.split("\n").map((line) => {
    const [ch, form] = chars(line) as [string, string];
    return [ch, form, Number(line.slice(ch.length + form.length)) / 100];
  });

/** The share of a text's telling characters that are Simplified, or 0 when it has none. */
export function simplifiedShare(data: Pick<ScriptData, "hant" | "hans">): (text: string) => number {
  const hans = new Set(data.hans);
  const hant = new Set(data.hant);
  return (text) => {
    let simplified = 0;
    let traditional = 0;
    for (const ch of text) {
      if (hans.has(ch)) simplified++;
      else if (hant.has(ch)) traditional++;
    }
    return simplified + traditional ? simplified / (simplified + traditional) : 0;
  };
}

/**
 * A converter to Traditional that lets the dictionary choose between a character's forms
 * where `convert` used no phrase. `convert` must keep a text's length, as OpenCC does for
 * Chinese; a text whose length changes is left as `convert` wrote it.
 */
export function chooseForms(
  convert: (text: string) => string,
  choices: string,
  lexicon: Lexicon,
): (text: string) => string {
  const formsOf = new Map<string, string[]>();
  for (const line of choices.split("\n")) {
    const [ch, ...forms] = chars(line);
    if (ch) formsOf.set(ch, forms);
  }
  // What `convert` writes for a character alone, with no phrase around it.
  const alone = new Map<string, string>();
  const plain = (ch: string) => {
    let out = alone.get(ch);
    if (out === undefined) alone.set(ch, (out = convert(ch)));
    return out;
  };
  /** The longest, then commonest, dictionary word over place `i`, as [length, count]. */
  const bestWord = (line: string[], i: number): [number, number] => {
    for (let n = Math.min(LONGEST_WORD, line.length); n > 1; n--) {
      let count = -1;
      for (let from = Math.max(0, i - n + 1); from <= i && from + n <= line.length; from++) {
        const word = line.slice(from, from + n).join("");
        if (lexicon.has(word)) count = Math.max(count, lexicon.freq(word));
      }
      if (count >= 0) return [n, count];
    }
    return [1, 0];
  };
  return (text) => {
    const converted = convert(text);
    const before = chars(text);
    const line = chars(converted);
    if (line.length !== before.length) return converted;
    let changed = false;
    before.forEach((ch, i) => {
      const forms = formsOf.get(ch);
      if (!forms || line[i] !== plain(ch)) return;
      let best = line[i]!;
      let bestScore = [...bestWord(line, i), lexicon.freq(best)];
      for (const form of forms) {
        if (form === best) continue;
        const trial = line.slice();
        trial[i] = form;
        const score = [...bestWord(trial, i), lexicon.freq(form)];
        // Longer word, then commoner word, then commoner character.
        const better = score.findIndex((x, k) => x !== bestScore[k]!);
        if (better >= 0 && score[better]! > bestScore[better]!) {
          best = form;
          bestScore = score;
        }
      }
      if (best !== line[i]) {
        line[i] = best;
        changed = true;
      }
    });
    return changed ? line.join("") : converted;
  };
}

/** OpenCC, fetched once. Start it early with the dictionary, since the two load together. */
let opencc: Promise<[typeof import("opencc-js/core"), typeof import("opencc-js/preset")]> | null =
  null;
export const fetchOpenCC = () =>
  (opencc ??= Promise.all([import("opencc-js/core"), import("opencc-js/preset")]));

export async function loadCantoneseScripts(lexicon: Lexicon): Promise<Script[]> {
  const [{ default: data }, { default: forms }, [{ ConverterBuilder }, preset]] = await Promise.all(
    [import("../../data/scripts.json"), import("../../data/forms.json"), fetchOpenCC()],
  );
  const convert = ConverterBuilder(preset);
  return [
    {
      id: "hans",
      name: "Simplified",
      share: simplifiedShare(data),
      toLexicon: chooseForms(convert({ from: "cn", to: "hk" }), data.choices, lexicon),
      fromLexicon: convert({ from: "hk", to: "cn" }),
      forms: new Map(readForms(forms).map(([ch, form]) => [ch, form])),
    },
  ];
}
