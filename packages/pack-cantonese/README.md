# @typo-hero/pack-cantonese

The Cantonese language pack for Typo Hero. It reads subtitles in written Cantonese and in standard written Chinese, in Traditional or Simplified characters, with English words mixed in.

It has three layers.

**Language** (`@typo-hero/pack-cantonese/language`), the facts:

- **A dictionary** of about 96,000 words, with Jyutping readings, parts of speech and variant forms, from words.hk and rime-cantonese. How common each word is comes from the CantoCaptions subtitles.
- **Words** found by taking the longest dictionary word at each place, since Chinese has no spaces.
- **A sound measure** over Jyutping, where easily confused syllables (n and l) cost less. Tones 3 and 6 cost next to nothing, so a swap of them counts as the same sound.
- **A sight measure** where lookalike characters (己 and 已, 未 and 末) cost less, and so do a character and its Simplified form (來 and 来).
- **Words that go together** (淨 and 係, 因 and 為), counted in the CantoCaptions subtitles.
- **Simplified writing**, converted with OpenCC, with the dictionary choosing Cantonese forms (系 → 係).
- **A glossary** for players to look words up in: what 28,000 words mean in English, from words.hk, and how each is read in its line (行 in 行街 and 銀行), from to-jyutping. It loads when first used.

**Standards** (`@typo-hero/pack-cantonese/standards`): **CantoCaptions**, the house style of the CantoCaptions project. It is built from the project's conventions. It uses Traditional characters, its chosen spellings (而家, not 宜家; 畀, not 俾) and a character for each tone of a particle (啦, 喇, 嘞). Its chart of particles, with their Jyutping, is what the Last Word mode plays with. It writes 嘅呢, 㗎啫, 㗎唧 and 㗎喎 one way each, whatever the subtitles say, as 㗎 and 嘅 sound the same there. The project also chooses Hong Kong forms of characters (揾, 説). Those map one to one to their other forms (搵, 說), so find and replace fixes them: either is accepted, and neither is planted. Lines in Simplified play converted to Traditional.

**Game pack** (the main entry), the typos:

- **Same-sound characters:** 系 for 係, 左 for 咗, 比 for 畀, or any common character with the same sound.
- **Misheard words:** a word written as one that sounds close (一路 as 一道).
- **Lookalike characters:** 已 for 己.
- **Dropped words:** a particle, 咗, 都, 嘅 or a measure word left out.
- **Simplified characters:** 来 for 來, one at a time in a Traditional line. The more alike the two look, the harder.
- **Added words:** a short word that often goes with the one beside it (淨 before 係, 咪 after it), or a word typed twice. It is harder to spot where it fits on both sides: 因 in 係因為佢, more than in 我因為佢.
- **Careless slips:** words that neither look nor sound like the right ones, but read just as well, so only the ear can tell. A common word written as another used in the same places (就 as 都, 但係 as 不過), one digit of a number (三十二 as 三十四), 有 for 冇, or 唔 put in or left out. The collocations say which words are used alike, and a swap is harder to spot the better it goes with the words on both sides. The smallest words (係, 就, 我) are slurred, so a swap between two of them is harder than one between words said in full (太, 好).
- **Written Chinese:** the standard Chinese word for a spoken one (一齊 as 一起, 有啲 as 有點, 三個鐘 as 三小時). The pairs are in `src/game/written.ts`.
- **Standardization:** forms the chosen standard does not use (噉 as 咁). With no standard, it plants nothing.
- **English slips** in English words.

The ratings were first set by previewing typos on the CantoCaptions Doraemon subtitles, with `npm run typos -- <file.srt> --pack cantonese [--standard cantocaptions]`.

**The data is for non-commercial use only**, because it draws on words.hk. See [data/NOTICE.md](data/NOTICE.md) for every source and how to rebuild it.
