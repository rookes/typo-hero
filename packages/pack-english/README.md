# English language pack

This pack plants realistic English typos: spelling slips, sound-alikes such as "their" for "there", dropped words and repeated words. It is also the worked example in [docs/write-a-language-pack.md](../../docs/write-a-language-pack.md).

## Files

| File              | What it holds                                    |
| ----------------- | ------------------------------------------------ |
| `src/index.ts`    | The pack: its kinds, rules and dictionary        |
| `src/rules/`      | The rules, one group per file                    |
| `src/data.ts`     | Word lists and the keyboard layout the rules use |
| `src/lexicon.ts`  | Loads the dictionary                             |
| `data/words.json` | The word list, built from SCOWL                  |

## The word list

`data/words.json` is built from SCOWL (Spell Checker Oriented Word Lists) by Kevin Atkinson, through the `wordlist-english` package. To rebuild it, run `npm run build:words -w @typo-hero/pack-english`.

SCOWL is free to use, copy and change, as long as its copyright notice is kept. The notice is in [data/SCOWL-LICENSE.txt](data/SCOWL-LICENSE.txt).
