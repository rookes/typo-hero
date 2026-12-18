# English language pack

This pack plants realistic English typos: spelling slips, sound-alikes such as "their" for "there", dropped words, repeated words and missing capitals. It is also the worked example in [docs/write-a-language-pack.md](../../docs/write-a-language-pack.md).

## Layers

The pack has three layers. Each is its own entry, so another pack can reuse one without the others.

| Entry                                  | Folder           | What it holds                                                                |
| -------------------------------------- | ---------------- | ---------------------------------------------------------------------------- |
| `@typo-hero/pack-english/language`     | `src/language/`  | The dictionary, variant spellings, the sound measure and the keyboard layout |
| `@typo-hero/pack-english/standards`    | `src/standards/` | American and British spelling                                                |
| `@typo-hero/pack-english` (or `/game`) | `src/game/`      | The game pack: kinds, rules (`rules/`) and the word lists they use           |

## Data

The files in `data/` are built by `npm run build:data -w @typo-hero/pack-english` (see `scripts/build-data.ts`).

| File             | What it holds                                                                                                                                      | Source                                 |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| `words.json`     | About 127,000 words by how common: every regional spelling, possessives, contractions, abbreviations, and words with a capital (I, English, names) | SCOWL's word lists                     |
| `sounds.json`    | How about 49,000 of the words sound, grouped by pronunciation                                                                                      | CMU dictionary                         |
| `variants.json`  | Groups of variant spellings, and whether each group sounds alike                                                                                   | SCOWL's newer database, CMU dictionary |
| `standards.json` | The spellings American and British English prefer                                                                                                  | SCOWL's newer database                 |

**Credits.** SCOWL (Spell Checker Oriented Word Lists) and its newer database (ESDB) are by Kevin Atkinson. They are free to use, copy and change, as long as their copyright notices are kept: see [data/SCOWL-LICENSE.txt](data/SCOWL-LICENSE.txt) and [data/ESDB-LICENSE.txt](data/ESDB-LICENSE.txt). The CMU Pronouncing Dictionary is by Carnegie Mellon University, read through the `cmu-pronouncing-dictionary` package. It may be shared and changed as long as its copyright notice is kept: see [data/CMUDICT-LICENSE.txt](data/CMUDICT-LICENSE.txt).
