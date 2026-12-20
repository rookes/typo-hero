# @typo-hero/pack-cantonese

The Cantonese language pack for Typo Hero. It reads subtitles in written Cantonese and in standard written Chinese, in Traditional or Simplified characters, with English words mixed in.

This release holds the language layer, `@typo-hero/pack-cantonese/language`:

- **A dictionary** of about 96,000 words, with Jyutping readings, parts of speech and variant forms, from words.hk and rime-cantonese. How common each word is comes from the CantoCaptions subtitles.
- **Words** found by taking the longest dictionary word at each place, since Chinese has no spaces.
- **A sound measure** over Jyutping, where easily confused syllables (n and l, tones 3 and 6) cost less.
- **A sight measure** where lookalike characters (己 and 已, 未 and 末) cost less.
- **Simplified writing**, converted with OpenCC, with the dictionary choosing Cantonese forms (系 → 係).

The CantoCaptions standard and the game pack come next.

**The data is for non-commercial use only**, because it draws on words.hk. See [data/NOTICE.md](data/NOTICE.md) for every source and how to rebuild it.
