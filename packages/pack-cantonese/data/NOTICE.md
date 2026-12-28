# Cantonese pack data

The files in this folder are built by `scripts/build-data.ts` from the sources below. They are not covered by this project's MIT license. Because words.hk is one of the sources, **the data as a whole may be used for non-commercial purposes only.** Typo Hero is a non-commercial project.

| Source                                                                                    | Used for                                                                                                                     | Terms                                                                                                                                                      |
| ----------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [words.hk 粵典](https://words.hk)                                                         | Words, Jyutping readings, parts of speech, variant forms and character variants                                              | Used in Typo Hero with the permission of the words.hk creators, for non-commercial use, with credit to words.hk. Any other use needs their own permission. |
| [rime-cantonese](https://github.com/rime/rime-cantonese) (commit 259f0e4)                 | Words of standard written Chinese, and character readings                                                                    | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)                                                                                                  |
| [Unihan](https://www.unicode.org/charts/unihan.html) 18.0.0                               | Readings of rare characters, Simplified and Traditional forms, and variant links                                             | [Unicode License v3](https://www.unicode.org/license.txt)                                                                                                  |
| [Chiron Hei HK](https://github.com/chiron-fonts/chiron-hei-hk) (commit ddb5fd1)           | Drawing characters to find lookalikes, and to compare Simplified forms (the font itself is not included)                     | [SIL Open Font License 1.1](https://openfontlicense.org)                                                                                                   |
| [cjk-decomp](https://github.com/amake/cjk-decomp) (commit c29b391)                        | How characters are built from parts, to find lookalikes                                                                      | Offered under several licenses; used under [Apache 2.0](https://www.apache.org/licenses/LICENSE-2.0) or MIT                                                |
| The [CantoCaptions](https://github.com/notHulK11/CantoCaptions) subtitles                 | How common each word, character and ending is, and which words often stand side by side (counts only; no lines are included) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), as the CantoCaptions project allows                                                             |
| The CantoCaptions conventions (its README and the dataset's `rules/standardization.toml`) | The CantoCaptions standard (`standards.json`), its particle chart (`particles.json`) and the particle groups                 | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), as the CantoCaptions project allows                                                             |

The syllable confusion costs in `src/language/jyutping.ts` come from cantocaptions-proofread, by the same author as this project.

At run time the pack also uses [OpenCC](https://github.com/BYVoid/OpenCC), through the `opencc-js` library (MIT and Apache 2.0), to convert Simplified Chinese. The list of Simplified forms (`forms.json`) was made with it too.

To rebuild the data, put local copies of the words.hk CSV export, the CantoCaptions repo and the cantocaptions-dataset repo beside this repo, then run:

```
npm run build:data -w @typo-hero/pack-cantonese
```

`--wordshk`, `--subtitles`, `--manifest`, `--grades`, `--readme` and `--rules` give other paths. Words are counted in the episodes the dataset grades `strict`, its most carefully written ones; `--grades` is the file that holds the grades. `--only-particles` writes just the particle chart, which needs the subtitles and the convention files but no dictionaries. `--only-forms` and `--only-collocations` write just the Simplified forms and the pairs of words, from the dictionary as it is. The other sources are downloaded and checked against fixed checksums.
