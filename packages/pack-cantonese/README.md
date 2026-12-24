# @typo-hero/pack-cantonese

The Cantonese language pack for Typo Hero. It reads subtitles in written Cantonese and in standard written Chinese, in Traditional or Simplified characters, with English words mixed in.

It has three layers.

**Language** (`@typo-hero/pack-cantonese/language`), the facts:

- **A dictionary** of about 96,000 words, with Jyutping readings, parts of speech and variant forms, from words.hk and rime-cantonese. How common each word is comes from the CantoCaptions subtitles.
- **Words** found by taking the longest dictionary word at each place, since Chinese has no spaces.
- **A sound measure** over Jyutping, where easily confused syllables (n and l, tones 3 and 6) cost less.
- **A sight measure** where lookalike characters (己 and 已, 未 and 末) cost less.
- **Simplified writing**, converted with OpenCC, with the dictionary choosing Cantonese forms (系 → 係).

**Standards** (`@typo-hero/pack-cantonese/standards`): **CantoCaptions**, the house style of the CantoCaptions project. It is built from the project's conventions. It uses Traditional characters in their Hong Kong forms (説, 裏), its chosen spellings (而家, not 宜家; 畀, not 俾) and a character for each tone of a particle (啦, 喇, 嘞). Its chart of particles, with their Jyutping, is what the Last Word mode plays with. Lines in Simplified play converted to Traditional.

**Game pack** (the main entry), the typos:

- **Same-sound characters:** 系 for 係, 左 for 咗, 比 for 畀, or any common character with the same sound.
- **Misheard words:** a word written as one that sounds close (一路 as 一道).
- **Lookalike characters:** 已 for 己.
- **Dropped words:** a particle, 咗, 都, 嘅 or a measure word left out.
- **Added words:** a marker or adverb added (去咗, 我都去), or a word typed twice.
- **Written Chinese:** the standard Chinese word for a spoken one (一齊 as 一起, 有啲 as 有點, 三個鐘 as 三小時). The pairs are in `src/game/written.ts`.
- **Standardization:** forms the chosen standard does not use (噉 as 咁). With no standard, it plants nothing.
- **English slips** in English words.

The ratings were first set by previewing typos on the CantoCaptions Doraemon subtitles, with `npm run typos -- <file.srt> --pack cantonese [--standard cantocaptions]`.

**The data is for non-commercial use only**, because it draws on words.hk. See [data/NOTICE.md](data/NOTICE.md) for every source and how to rebuild it.
