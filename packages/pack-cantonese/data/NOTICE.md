# Cantonese pack data

The files in this folder are built by `scripts/build-data.ts` from the sources below. They are not covered by this project's MIT license. Because words.hk is one of the sources, **the data as a whole may be used for non-commercial purposes only.**

| Source                                                                          | Used for                                                                          | Terms                                                                                         |
| ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| [words.hk 粵典](https://words.hk)                                               | Words, Jyutping readings, parts of speech, variant forms and character variants   | Non-commercial use, with credit to words.hk. Check their current terms before any other use.  |
| [rime-cantonese](https://github.com/rime/rime-cantonese) (commit 259f0e4)       | Words of standard written Chinese, and character readings                         | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)                                     |
| [Unihan](https://www.unicode.org/charts/unihan.html) 18.0.0                     | Readings of rare characters, Simplified and Traditional forms, and variant links  | [Unicode License v3](https://www.unicode.org/license.txt)                                     |
| [Chiron Hei HK](https://github.com/chiron-fonts/chiron-hei-hk) (commit ddb5fd1) | Drawing characters to find lookalikes (the font itself is not included)           | [SIL Open Font License 1.1](https://openfontlicense.org)                                      |
| The [CantoCaptions](https://github.com/CantoCaptions) subtitles                 | How common each word and character is (counts only; no subtitle text is included) | The subtitles have no license yet; this use is to be confirmed with the CantoCaptions project |

The syllable confusion costs in `src/language/jyutping.ts` come from cantocaptions-proofread, by the same author as this project.

At run time the pack also uses [OpenCC](https://github.com/BYVoid/OpenCC), through the `opencc-js` library (MIT and Apache 2.0), to convert Simplified Chinese.

To rebuild the data, put local copies of the words.hk CSV export and of the CantoCaptions subtitles and dataset manifest beside this repo, then run:

```
npm run build:data -w @typo-hero/pack-cantonese
```

`--wordshk`, `--subtitles` and `--manifest` give other paths. The other sources are downloaded and checked against fixed checksums.
