/**
 * Cantonese subtitle standards. With no standard, every accepted way to write a word counts:
 * Traditional or Simplified characters, 説 or 說, 啦 or 喇 for the particle laa.
 *
 * CantoCaptions is the house style of the CantoCaptions project's Cantonese subtitles. It takes
 * one thing more lightly than the project does: the Hong Kong variants of characters (揾, 説)
 * map one to one to their other forms (搵, 說), so find and replace puts them right and nobody
 * needs to spot them. Either form is accepted, and neither is ever planted as a mistake. Its
 * lists are built from the project's conventions (see scripts/conventions.ts) and load only
 * when the standard is first used.
 */
import { API_VERSION, defineStandard, type Standard } from "@typo-hero/core";

export const cantoCaptions: Standard = defineStandard({
  apiVersion: API_VERSION,
  id: "cantocaptions",
  name: "CantoCaptions",
  language: "cantonese",
  // The setup screen starts on it: it is the house style Cantonese subtitles are made in.
  byDefault: true,
  about:
    "Traditional characters, 而家 not 宜家, and each tone of a particle its own character (啦, 喇).",
  // Lines written in Simplified characters play converted to Traditional.
  scripts: ["hant"],
  // Written by hand, from how the project's subtitles write it: 噉 for "like this" (噉樣,
  // 好好噉), where everyday writing often has 咁. Readers meet 咁 all the time, so it is only
  // a mistake by this style, and one of the hardest to spot.
  // Everyday writing takes the two for one word, so the dictionary does too.
  prefer: ["噉"],
  // People choose freely between these, and some readers only know one of them, so neither is a
  // mistake to catch. The dictionary adds the many words it writes in several ways itself.
  accept: [
    ["畀", "俾"],
    ["撳", "㩒"],
    ["瀰漫", "彌漫"],
    ["盡", "儘"],
    ["計劃", "計畫"],
    ["唯一", "惟一"],
  ],
  async load() {
    const [{ default: lists }, { default: particles }] = await Promise.all([
      import("../../data/standards.json"),
      import("../../data/particles.json"),
    ]);
    return { ...lists, particles };
  },
});

export const cantoneseStandards = [cantoCaptions];
