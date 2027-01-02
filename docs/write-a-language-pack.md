# Write a language pack

A language pack teaches Typo Hero which mistakes are realistic in one language. This guide builds one step by step, using the English pack (`packages/pack-english`) as the example. Read [architecture.md](architecture.md) first for how the parts fit together.

## The three layers

A pack has three layers, so each can be reused or replaced on its own.

1. **The language** holds the facts: the dictionary, how to split a line into words, and measures that say how alike two words are.
2. **Standards** are subtitle house styles, such as American spelling. They decide which spellings count as correct.
3. **The game pack** chooses the mistakes: the kinds of typo, the rules that make them and how hard each one is.

The layers depend one way: the game pack uses the language, and standards may use the language too. A check in CI enforces this. The English pack keeps each layer in its own folder (`src/language`, `src/standards`, `src/game`) and offers each as its own entry, such as `@typo-hero/pack-english/language`. A different English game pack could reuse the language and standards and bring only its own rules.

## 1. The language

The language is one object made with `defineLanguage`. This is English, from `src/language/index.ts`:

```ts
export const englishLanguage = defineLanguage({
  apiVersion: API_VERSION,
  id: "english",
  name: "English",
  code: "en",
  loadLexicon: loadEnglishLexicon,
  async loadMeasures(lexicon) {
    const { default: data } = await import("../../data/sounds.json");
    return [createSoundMeasure(data as SoundData, lexicon.fold), sightMeasure, soundKeyMeasure];
  },
});
```

`code` is a BCP 47 language code. The app sets it as the subtitles' `lang`, so the browser picks fonts and glyph shapes for the script; include the script and region where they matter, such as `yue-Hant-HK`. A library's language matches a pack by the code or its first part (`yue`). Standards name the language by its `id`.

### The dictionary

`loadLexicon` returns a lexicon made with `createLexicon`. It tells rules which words exist, how common they are, any tags (such as "verb"), and which spellings are variants of each other. It loads only when a session is first built, so a large dictionary does not slow the app's start.

English loads about 127,000 words from SCOWL, using SCOWL's size levels as a rough measure of how common each word is. It includes possessives (dog's), contractions (I'm), abbreviations (TV) and words written with a capital (I, English, names). Lookups match the case written, so "english" is not a word; rules that ignore case look up the lowercase form too. Rarity takes the commoner of a word and its lowercase form, since a capital may only start a sentence. `npm run build:data -w @typo-hero/pack-english` rebuilds the data files.

**Character variants.** Some characters are only different ways to write the same thing. English lists straight and curly apostrophes (`characterVariants: ["'’"]`), so "it’s" is found as "it's", rules match either, and a typo keeps the style the line already uses.

**Variant spellings.** A variant group lists forms of one word that are all accepted, and says whether they sound the same:

- `"same"`: written-only variants, such as color and colour. With no standard chosen, these count as one word, so the engine never plants one as a typo for the other.
- `"different"`: accepted rewrites that sound different, such as learned and learnt. These count as different words unless a standard says otherwise.

English takes its groups from SCOWL, and the build asks its sound measure whether each sounds the same. Where the measure does not know a word, the core's `classifySpeech` learns from the groups it does know: colour and color sound the same, and so do many other pairs that differ by a "u", so a "u" like that is taken as silent. When nothing can tell, the forms are kept apart, which is the safe choice.

**Real misspellings.** If you know which mistakes people really make, give `createLexicon` a list of `misspellings`, each `[right, wrong, count]`. `R.misspelled()` plants them, the commonest most often. The right form may be several words, so `R.misspelled({ words: 2 })` writes "a lot" as "alot". The Bulgarian pack finds its list in word counts from subtitles, as unlisted words that sound like common ones.

### Languages written in characters

A few optional fields, and some parts of the rule kit, are there for languages such as Cantonese. The Cantonese pack's language layer (`packages/pack-cantonese/src/language`) uses each of them.

- `segment` splits a line into words, and is given the loaded dictionary. The default is the built-in word splitter for the language code. For text without spaces, `segment: (text, lexicon) => longestMatch(lexicon)(text)` takes the longest dictionary word at each character.
- `wordBreaks: "segmenter"` makes the words a player taps in Rush and Hunt, and the words a theme moves as one, come from `segment`. The default, `"spaces"`, takes the runs between spaces, which suits languages written with them. It also sets what Proof counts: words with `"spaces"`, so marking all of a misspelled word is right, and single characters with `"segmenter"`.
- `clauseBreaks` lists the characters that end a clause; Chinese subtitles often use spaces as commas, so add `\s`. `sentenceBreaks` already includes the full-width `。！？`.
- **Readings.** Give `createLexicon` each character's readings, commonest first, as syllables such as Jyutping `lou6`. The rule kit's `R.sameSound()` then offers common characters with the same sound, and `R.soundAlike()` words whose syllables sound close, with costs your pack sets. Give both the same `sameWithin` if some syllables are written apart but sound the same: `sameSound` then offers those too, and `soundAlike` leaves them to it. Cantonese does this for tones 3 and 6. `soundAlike` takes a word in the line by its own readings in the dictionary, where it has any, so give those too.
- **How words are used.** Give `createLexicon` a `collocations` function that returns counts from real text: `words` (how often each word comes before another, and after one), `pairs` (how often two stand side by side, commonest first) and, if you like, `alike` (the words used most like each word). `""` stands for the start or end of a phrase, and `"*"` for all the words too rare to count. Forms that `characterVariants` takes for one are still counted apart, and given back as you wrote them. `R.readsWell(change, { min })` then keeps only the changes after which a line still reads naturally, from 0 to 1, where 0.5 is chance. Wrap it round `R.drop()`, `R.collocates()` (adds a word that goes with a neighbor), `R.usedAlike()` (冇 for 有), or `R.longer()` and `R.shorter()` (我哋 for 我, and back), and rate the result with `factors.readsNaturally`. A change that reads better is also likelier; pass `likely: false` for slips of the ear, which people make either way. No other typo then changes the words on either side. A rule of your own can ask for the same with `keeps`, the range of text that its suggestion relies on. The counts are read as the dictionary loads, while the player is still choosing, so the first game builds quickly.
- **Variants.** List characters that only write the same thing another way in `characterVariants`, the form your dictionary uses first, and written-only and spoken groups (喇 and 啦, 嚟 and 來) as variant spellings. A standard can still prefer one character of a group (see Standards).

Positions always count characters, never UTF-16 units, so rare characters such as 𠻹 are safe everywhere.

**Scripts.** A language may be written in more than one script, such as Traditional and Simplified Chinese. Name your dictionary's script with `script` (such as `"hant"`), and return the others from `loadScripts`, which is given the loaded dictionary. Each `Script` says how surely a text is written in it (`share`) and converts a text to the dictionary's script and back. A track takes the script most of its text is in. Rules then see every line in the dictionary's script, so they need nothing of their own for it; each typo is written back in the line's script, and a typo that disappears there, such as 髮 for 發 (both are 发 in Simplified), is never planted. To plant characters from the wrong script on purpose, list the forms people really write in the script's `forms` (來 with 来) and use `R.otherScript()`. With no standard, a fix typed in either script counts.

**A glossary.** A language may offer players a dictionary to look words up in, with `loadGlossary`. Proof then shows a magnifying glass. A `Glossary` names its `source`, to give credit, and has one function: `lookUp(text, at)` finds the word at a character of a line, how it is read there, and what it means, each way it can be read. It gets texts in the dictionary's script. It loads when a player first looks a word up, so it may be large. `likeliestWords` splits text without spaces by how common the words are together; it is slower than `longestMatch` and cuts fewer words in two, which suits looking up one at a time.

### Measures

A measure says how alike two texts are, from 0 (the same) to 1 (nothing alike): `encode` turns a text into the measure's own form, such as its phonemes, and `compare` compares two forms. The core always supplies **spelling** (edit distance) and **rarity** (how uncommon a word is in the dictionary). A language adds its own with `loadMeasures`, made with `defineMeasure`, each with a role such as `"sound"` or `"sight"` so game packs can ask for any measure of that kind. One with the same role as a built-in measure replaces it.

**How rarity is counted.** Rarity runs from 0, the commonest word, to 1, a word not listed. It goes by rank unless you say otherwise, which suits rough frequencies like English's size levels. If your dictionary holds real counts, return `rarityMeasure(lexicon, segment, { by: "count" })` from `loadMeasures`, as Cantonese and Bulgarian do. Each time a word is ten times rarer then adds the same, so everyday words are told apart. Count them in text like the subtitles people will play, as well written as you can find.

English adds three measures:

- **Sound** (`cmu-phonemes`, in `src/language/sound.ts`). Its data groups words by pronunciation, from the CMU dictionary. Two words are as far apart as their closest pronunciations: "their" and "there" are 0 apart, "then" and "than" a third.
- **Sight** (`src/language/sight.ts`): how alike two spellings look. It is an edit distance where a lookalike letter ("e" for "c"), a letter of the same height, a doubled letter and a swap cost less than other changes. It is the core's `sightMeasure`, given English's lookalikes and tall and low letters, so a language in any alphabet can have one.
- **Sound key** (`src/language/sound-key.ts`): how alike any two spellings would sound, made-up words included, which the CMU dictionary cannot read. It uses the `double-metaphone` library for consonant sounds and counts vowel sounds, so "buut" sounds like "but" and "bdt" does not.

Bulgarian spelling follows its sounds, so its sound measure (`packages/pack-bulgarian/src/language/sound.ts`) works by rule, with no list of pronunciations. It reads any spelling, so the pack needs no sound key.

**Looking words up in reverse.** `ctx.measures.similar("there", { sound: 0 })` finds the dictionary words within a distance under each measure named. To answer quickly, a measure may offer `near(form, maxDistance)`, which lists candidates. The core builds two common kinds: `exactIndex` finds equal forms, and `oneEditIndex` finds forms one change away. Without `near`, every word is checked.

## 2. Standards

A standard is one object made with `defineStandard`. It can:

- **prefer** forms: within a variant group, the forms it does not list become mistakes. A single character from one of the language's `characterVariants` groups works inside every word: preferring 説 makes 說 a mistake in 小說 too;
- **accept** groups of spoken variants as the same, such as toward and towards;
- **distinguish** groups of forms the language counts as one, such as 啦, 喇 and 嘞 for a style that gives each tone of a particle its own character;
- add **variants**, groups the language does not have, for `prefer` to choose among: with `variants: [["而家", "宜家"]]` and 而家 preferred, 宜家 becomes a mistake;
- accept only some **scripts**, by id: `scripts: ["hant"]` makes Simplified characters mistakes, and lines written in Simplified play converted to Traditional;
- **normalize** characters it treats as one, such as curly and straight apostrophes;
- give a chart of sentence-final **particles**, for a style that writes each one its own way. This is what offers the Last Word mode. Each particle has its `text`, its `syllable` and its `tone` (喇, `laa`, `3`), and may list other spellings players type (`also: ["la3"]`). `compounds` lists runs used as one, such as 下哇, `contours` says how each tone's pitch moves from 1 (low) to 5 (high), which the app draws under the particle, and `counts` says how often each ending appears in real subtitles, so what a player types lists the commonest first. Mark a particle `onlyInCompounds` when its character is another word elsewhere (下 in 睇下), `alwaysLast` when none can follow it (咩, so that 做咩啊 ends in 啊 alone), and `asks` when it only ends questions. `notAfter` lists text it is a word after, such as 做 for 咩. `respell` gives endings that sound the same one spelling: with `{ 嘅啫: "㗎啫" }`, a line or a guess that ends in 嘅啫 is shown as 㗎啫, in every mode. `alikeAtEnd` groups particles, or runs of them, that count as the same when nothing follows: with `[["喇", "嘞"], ["嗄", "啊吓"]]`, a guess of either is right, and shows the one that was said.

A rule can ask the standard for a word's other forms with `ctx.standard.formsOf(word)`, then keep those it `rejects`, to plant a mistake by that standard. Put these in a kind of their own (Cantonese calls it Standardization): with no standard every form is right, so the kind plants nothing. Long lists can load on demand through `load`. English has American and British spelling, in `src/standards/index.ts`. Players choose a standard on the setup screen, or play with none; set `byDefault: true` on a language's main house style to start them on it (Cantonese does, with CantoCaptions), and they can still change it. A track may suggest one.

## 3. The game pack

The game pack is one object made with `defineGamePack`. It names its language, lists the kinds of typo players can turn on and off, and lists its rules. The rest of its fields are optional.

**Which kinds go where.** `levelMix` sets how much of each kind of typo there is at each rating, from the easiest (1) to the hardest (5), as percentages by kind id, easiest first: `{ "same-sound": 20, written: 24, … }`. A kind left out of a rating is not planted when a game aims there. Most of a typo's difficulty is in the reading, so give every level every kind and shift only the balance; a level with one or two kinds soon feels repetitive. Keep the mix out of the kinds: a kind only says how hard its typos are. The mix chooses a typo's kind, among the kinds a line has a typo for; its difficulty then picks among that kind's typos. Without `levelMix`, kinds are chosen by how close their typos come to the rating a game aims at.

**Reading speed.** `reading` says how much reading adds to a typo's difficulty: a typo is harder to find when there is more to read, faster. Its speeds also rate how fast Proof's segments are said: there only the time in which someone speaks counts, so the part starts halfway from `easy` to `hard` and grows as far past `hard`. `easy` is the reading speed that adds nothing and `hard` the speed that adds the most (`most`, default 3.5); `unit` counts speed in `"letters"` (the default) or `"words"`. `weights` says how much a letter of each Unicode script counts, with `other` for the rest. English uses `{ unit: "words", easy: 2.5, hard: 4.5 }`, and Cantonese `{ easy: 3.5, hard: 6.5, weights: { Han: 1, other: 0.5 } }`, in characters, with English letters at half a character. In Rush and Clips a typo then rates 1, plus `typoShare` (default 0.4) of its own difficulty above 1, plus the load of its lines, plus `levelShare` (default 0.5) of what variety and rare words add to its clip's rating. The same two speeds are the scale for the player's own reading speed, which starts at `easy`. At Normal, a line that goes by faster than the player reads is followed by a pause (from `minPause` to `maxPause`, 1 to 6 seconds; a line that needs less than half of `minPause` is left alone). Easy waits for the player after every line and Hard never pauses, so neither uses it. Set the speeds from your own subtitles: half of them should add about 1.

**Clip ratings.** The app rates how hard each clip is to read, from its reading load and its words. `material` tunes the second part, as ranges from easy to hard: `variety` (default `[0.6, 0.76]`) is the share of different words in every hundred, and `rareWords` (default `[0.05, 0.3]`) the share of words that are rare in your dictionary. A word is rare from `rareFrom` on the rarity measure (default 0.1, which suits rarity by rank; Cantonese, by count, uses 0.64). `rarity` (default `[0, 0.35]`) is for a few lines at a time, and rates Proof's segments: how rare their words are on average, where 1 is a word at `rareFrom` or rarer. The defaults suit English and Cantonese; `npm run typos` prints a file's rating, so you can compare shows you know.

**Density.** `density` sets how many typos fit in a line in Rush, Hunt and Proof, which plants them more thickly: `lettersPerTypo` (default 100), `lettersPerExtraTypo` (12), `fewestLetters` (6) and `fewestToTopUp` (10), all counted in letters and digits. A segment of Proof rates a little harder the more text it has, from 0.8 to 2 times `lettersPerTypo` (`segments.length`, below).

**Fruits.** Players see the five levels as fruits, and `fruits` lists yours, easiest first. Choose five from `FRUITS` that people know where your language is spoken. The first three are drawn about the same size, and the last two larger, so end with large ones, and keep the colors far apart: Cantonese goes from a kumquat to a durian. Without it, a pack gets a cherry, a plum, a lemon, an orange and a watermelon. To add a fruit, see [draw-a-fruit.md](draw-a-fruit.md).

**Proof's segments.** `segments` says how Proof and the daily climb fill a few lines played together, and what makes them easy or hard. The defaults suit English and Chinese, so most packs leave it out. `crowd` (default `[2.4, 3.6]`) is how many typos a segment gets for each one `density` gives, from the easiest to the hardest. `fewest` (2) and `mostInLine` (4) limit them, `aim` (0.4) is how closely each keeps to its rating, and `beside` (0.3) is the chance that one goes near another, though never in the same word. `ratings` (`[1, 4.7]`) is what a game's segments are spread over, and `lowest` (1.5) keeps hard lines from being made easy: a segment aims for at least that many times what reading its lines adds. A segment's rating is `start` (0.5), plus up to `mostTypos` (3.5) as its typos' mean rating goes over the range `typos` (`[1.3, 3.3]`), plus up to `mostSpeed` (1.2) for fast speech, `mostOverlap` (1) for people talking at once, `mostLength` (0.5) for much text and `mostRarity` (0.5) for rare words. Of typos side by side, the hardest counts `mostBeside` (0.5) more. Text in a name counts only `nameShare` (0.2) as much. A track that says its speech is hard to hear adds up to `mostHearing` (0.8), and its segments are up to `relief` (0.2) shorter, with as much taken off their typos. To make typos subtler without changing how much there is of each fruit, move `typos` and the hard end of `ratings` up together, as Cantonese does. Each field is described in `packages/core/src/api/game-pack.ts`.

Tools can find all of these numbers, with their defaults, ranges and what each does, in the core's `packSettings`; the lab makes its sliders from it.

The pack's main entry exports the game pack as its default and its standards as `standards`. The preview tool finds every `packages/pack-*` this way.

```ts
export const english = defineGamePack({
  apiVersion: API_VERSION,
  id: "english",
  name: "English",
  language: englishLanguage,
  kinds: [
    { id: "spelling", label: "Spelling slips", difficulty: spellingDifficulty },
    { id: "added", label: "Repeated words", difficulty: [3, R.use(factors.acrossLineBreak)] },
  ],
  rules: [droppedWord /* , … */],
  needs: ["sound"], // optional: measures the rules rely on
});
```

`defineGamePack` checks everything when the app starts. A mistake, such as a rule using a kind the pack does not list, stops the app with a message that says what to fix. When the language lacks a measure listed in `needs`, a warning is logged and edit distance stands in, so the game still runs.

### Write a rule

A rule describes one kind of mistake. This is the English pack's rule for a dropped word, from `src/game/rules/words.ts`:

```ts
export const droppedWord: Rule = defineRule({
  id: "dropped-word",
  kind: "dropped",
  about: "Leaves out a short word, such as 'the' or 'to'.",
  where: R.tokens({ is: DROPPABLE, ignoreCase: true }),
  // Not the first word of a sentence: dropping it would leave a lower-case start, which is
  // too easy to spot.
  when: (t, line) => !line.clauseStartsAt(t.start),
  change: R.dropWord(),
  examples: { "Go to the shop.": ["Go the shop.", "Go to shop."] },
  never: { "The end.": ["end."] },
});
```

Each field answers one question.

- **where:** where in a line could this mistake happen? Here, at each word in the `DROPPABLE` list.
- **when** (optional): when is it not allowed? Here, never at the start of a sentence.
- **change:** what does the mistake do? Here, it removes the word and one space beside it.
- **examples** and **never:** lines the rule must be able to change, and lines it must leave alone. The tests check these.

The rule says nothing about how hard its typos are to spot: its kind rates them (see below). To keep a slip for beginners, give `upToLevel`, the hardest fruit it may be planted in: Cantonese writes 男 for 果, which look only somewhat alike, only in the two easiest (`upToLevel: 2`). It may also be a function, for a rule where only some typos are so plain. Put such a rule last, so that a typo another rule makes too may be in any fruit.

`R` is the rule kit: small helpers for common cases. Any field can be your own function instead. Some helpers use the language's measures: the same-sound rule in `src/game/rules/sound-alike.ts` is `R.similarWords({ by: { sound: 0 }, maxRarity: 0.1 })`, which offers common words that sound the same. The pack lists no homophones; its choice is only which ones make fair typos.

**Keyboard slips.** `keyNeighbours(rows)` gives the keys next to each letter from a layout's rows, for a rule that hits the wrong key. Where people use more than one layout, join their neighbours, as Bulgarian does.

**Keep it believable.** A rule that looks words up can find ones nobody would write by mistake. Wrap its change in `R.believable(change, { maxGap: 0.33 })` to drop any that are much rarer than the commonest word they replace, on the rarity measure. Cantonese does this, so the everyday 噉 is never written as the uncommon 禁.

**What counts as a typo.** Subtitles record what was said, so any change to the words is a typo, even when the result is still good grammar: "I think he's right" is wrong if the speaker said "I think that he's right". The engine drops only changes that write the same speech another accepted way, as the language's variant groups and the chosen standard define it (colour to color, with no standard). Rules do not need to check grammar, though a game pack may use it to judge how plausible a typo is.

### Rate the difficulty

Each kind rates its own typos, from 1 (obvious) to 5 (subtle), so every typo of a kind is judged the same way, whichever rule made it. A kind's `difficulty` is a list of parts that add up: usually a number to start from, then **factors**. The reasons appear in the results and the preview tool.

A factor is one reason a typo is easier or harder to spot, with settings that say how much it counts. This is the English spelling slips' list, from `src/game/rules/spelling.ts`:

```ts
export const spellingDifficulty: DifficultyPart[] = [
  2.5,
  R.use(factors.stillAWord, { ifWord: 0.6, ifNotAWord: -0.5 }),
  R.use(factors.muchRarer, { amount: -0.5, rarityGap: 0.4 }),
  R.use(factors.looksAlike, { maxAmount: 1.5, neutralDistance: 0.2 }),
  R.use(soundsAlike, { maxAmount: 0.5, neutralDistance: 0.25 }),
  R.use(factors.wordEdge, { atFirstLetter: -0.5, atLastLetter: -0.25 }),
  R.use(factors.wordLength, { amountPerLetter: 0 }),
];
```

`R.use(factor, settings)` puts a factor in the list; any setting you leave out keeps the factor's default. Here "bust" for "but" gains for still being a word but loses for looking different; "buut" looks and sounds alike but is no word; "bdt" loses on every count.

The core's `factors` work in any language:

- **stillAWord** and **muchRarer:** does the typo leave a word, and a much rarer one?
- **looksAlike** and **soundsAlike:** how close the typo's word stays under the sight or sound measure. `likeness` makes more of these; with `of: "change"` it compares only the text that changed.
- **wordLength** and **wordEdge:** how long the word is, and whether the typo changes its first or last letter.
- **rarerText:** how much rarer the new text is than the text it replaces. It suits languages whose typos swap whole characters.
- **lineStart** and **lineEnd:** how near the typo is to either end of its line, in words, or in characters for Chinese. Eyes rest there, so these make a typo easier: by default a lot at the start and a little at the end. `nearby` says how many more places count as near.
- **commonWord:** how often the word appears in the subtitles being played.
- **familiarForm:** how common the form the typo writes is. A form readers see all the time passes as right, so it is harder to catch.
- **everydayWord:** how common the right word is. Everyone knows an everyday word by sight, so writing it as another is easy to spot. Text only added or left out does not count.
- **readsNaturally:** how well the line still reads after a change that `R.readsWell()` let through. It says nothing of other typos.
- **biggerChange:** how many characters the change covers. More than one is easier to see.
- **phraseStart** and **shortPhrase:** whether the typo comes right after punctuation, and how little else its phrase holds. Both make it easier.
- **acrossLineBreak**, **longLine** and **fastLine:** where the typo sits and how fast its line goes by.

**Write your own factor** with `defineFactor`. It **reads** one number from the typo, then **rates** that number with its settings. Reading must not depend on the settings, so tools can re-rate typos quickly; set `byWord` when reading depends only on the word before and after, so each result is kept. English adds this one, from `src/game/factors.ts`:

```ts
export const soundsTheSame = defineFactor({
  id: "soundsTheSame",
  about:
    "Whether the typo sounds exactly like the word, by the dictionary's pronunciations, such as 'there' for 'their'.",
  byWord: true,
  reads: "same",
  formula: "same ? amount : 0",
  settings: {
    amount: {
      value: 0.5,
      min: -2,
      max: 2,
      step: 0.05,
      about: "Added when the two words sound exactly the same.",
    },
  },
  read: (_edit, _line, ctx, { was, now }) =>
    was && now ? (ctx.measures.distance("sound", was, now) === 0 ? 1 : 0) : null,
  rate: (same, s) => (same && s.amount ? { why: "sounds the same", amount: s.amount } : null),
});
```

Write ids and setting names like variables, and give each a one-sentence `about`: tools show them as they are. `reads` names the number the factor reads, and `formula` writes out what `rate` does with it. Both are optional and only for showing; `tools/formulas.test.ts` checks that each formula agrees with its `rate`. List your own factors in the pack's `factors`, so tools can offer them; one with a core factor's id takes its place. English replaces `soundsAlike` with one that reads its sound key, which knows made-up words.

A part can also be a plain number or a function of the edit, for a one-off rule. A rule may carry its own `difficulty`, which replaces its kind's. `adjust` on the game pack adds parts to every typo: both packs use `lineStart` and `lineEnd`.

Rules of several kinds may make the same typo, such as one that both sounds and looks right. The first rule's kind rates it, unless the pack sets `severalKinds`: then it takes the hardest of their ratings, plus this number for each further kind. If the first rule has its own `difficulty`, that stands in place of the hardest.

`rateChange(cue, change, ctx)` rates any change the way the pack would, even one no rule makes, and `pickChances(candidates, options)` gives the chance that each typo of a line is the one planted. Every rated typo also carries `factorValues`, what each factor read, so a tool can re-rate it with other settings at once; the lab does this.

Difficulty belongs to the game pack alone. The language and standards never rate typos; they supply the facts and measures that factors read.

Ratings matter: the engine picks typos near the rating a game's stage aims at, a rating is the fruit players see, and a catch rated a full 5 counts as a rare find. Aim for the full range from 1 to 5. How hard a player wants the game is not the pack's concern: those settings live in the core and suit every language.

## Test and tune

Four checks keep a pack honest.

1. **The pack's tests** run every rule against its `examples` and `never` lines with `checkRule`. Copy `packages/pack-english/test/pack.test.ts` to start.
2. **The preview tool** shows the typos a pack plants in a real subtitle file. `--rule` shows every suggestion one rule makes, `--explain` shows how each rating adds up, and `--standard` plays by a standard:

   ```sh
   npm run typos -- my-subtitles.srt --pack english --difficulty hard --explain
   ```

3. **The lab** (`npm run lab`, or [on the web](https://rookes.github.io/typo-hero/lab/) for the packs that are in the app) is a page for tuning ratings. Type a line and a typo to see how every kind rates it, step by step, or type some lines to see every typo they can get and how likely each is. See how ratings spread over a whole story, play it on your settings, or time yourself on typos of every level. Change any setting, try any measure, and copy the result as code. It takes its packs from `apps/web/src/plugins.ts`.
4. **Playing it.** List the pack and its standards in `apps/web/src/plugins.ts` and try a few sessions at each difficulty. With two or more packs, the title screen offers each language that has a sample library, and a player's own subtitle files are read in the one chosen.
