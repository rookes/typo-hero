# Bulgarian language pack

This pack plants the mistakes Bulgarians really make: the full article for the short one, "незнам" for "не знам", lost commas, words spelled as they sound, and slips on either Bulgarian keyboard. Its `kinds` and rules are described in [DESIGN.md](../../DESIGN.md#bulgarian-pack).

## Layers

The pack has three layers. Each is its own entry, so another pack can reuse one without the others.

| Entry                                    | Folder           | What it holds                                                                                                              |
| ---------------------------------------- | ---------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `@typo-hero/pack-bulgarian/language`     | `src/language/`  | The dictionary, real misspellings, the sound and sight measures, both keyboards, and the glossary players look words up in |
| `@typo-hero/pack-bulgarian/standards`    | `src/standards/` | Short titles (г-н, г-жа, д-р), after Netflix's Bulgarian style guide                                                       |
| `@typo-hero/pack-bulgarian` (or `/game`) | `src/game/`      | The game pack: kinds, rules (`rules/`) and the word lists they use (`data.ts`)                                             |

## Data

The files in `data/` are built by `npm run build:data -w @typo-hero/pack-bulgarian` (see `scripts/build-data.ts`). Each holds one source's data, and [data/NOTICE.md](data/NOTICE.md) has their licenses.

| File              | What it holds                                                                                       | Source                    |
| ----------------- | --------------------------------------------------------------------------------------------------- | ------------------------- |
| `words.json`      | About 174,000 words, and which are full articles, short articles and "we" forms                     | Hunspell dictionary       |
| `counts.json`     | How often each word is used in subtitles, and about 1,000 misspellings with how often each was seen | FrequencyWords            |
| `wiktionary.json` | Where the stress falls in about 60,000 words, and words the first list lacks                        | Wiktionary, by kaikki.org |
| `glossary.json`   | What about 12,000 words mean, in English. It loads when a player first looks a word up              | Wiktionary, by kaikki.org |

## What it cannot do

The pack does not parse sentences, so it cannot tell a subject from an object. It trusts the line's own article and swaps it. A Bulgarian word may also be more than one thing: "кола" is a car, and the short form of "кол". The dictionary marks an article only when no other common word is spelled the same, so some, such as "ключа", are left alone.
