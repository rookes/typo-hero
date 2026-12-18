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
    return [createSoundMeasure(data as SoundData, lexicon.fold)];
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

### Languages written in characters

A few optional fields, and some parts of the rule kit, are there for languages such as Cantonese.

- `segment` splits a line into words. The default is the built-in word splitter for the language code. For text without spaces, `longestMatch(lexicon)` takes the longest dictionary word at each character.
- `clauseBreaks` lists the characters that end a clause; Chinese subtitles often use spaces as commas, so add `\s`. `sentenceBreaks` already includes the full-width `。！？`.
- **Readings.** Give `createLexicon` each character's readings, commonest first, as syllables such as Jyutping `lou6`. The rule kit's `R.sameSound()` then offers common characters with the same sound, and `R.soundAlike()` words whose syllables sound close, with costs your pack sets.
- **Variants.** List characters that only write the same thing another way, such as 着 and 著, in `characterVariants`, and written-only and spoken groups (喇 and 啦, 嚟 and 來) as variant spellings.

Positions always count characters, never UTF-16 units, so rare characters such as 𠻹 are safe everywhere.

### Measures

A measure says how alike two texts are, from 0 (the same) to 1 (nothing alike): `encode` turns a text into the measure's own form, such as its phonemes, and `compare` compares two forms. The core always supplies **spelling** (edit distance) and **rarity** (by rank in the dictionary's frequencies). A language adds its own with `loadMeasures`, made with `defineMeasure`, each with a role such as `"sound"` or `"sight"` so game packs can ask for any measure of that kind. One with the same role as a built-in measure replaces it.

English adds a sound measure (`cmu-phonemes`, in `src/language/sound.ts`). Its data groups words by pronunciation, from the CMU dictionary. Two words are as far apart as their closest pronunciations: "their" and "there" are 0 apart, "then" and "than" a third.

**Looking words up in reverse.** `ctx.measures.similar("there", { sound: 0 })` finds the dictionary words within a distance under each measure named. To answer quickly, a measure may offer `near(form, maxDistance)`, which lists candidates. The core builds two common kinds: `exactIndex` finds equal forms, and `oneEditIndex` finds forms one change away. Without `near`, every word is checked.

## 2. Standards

A standard is one object made with `defineStandard`. It can:

- **prefer** forms: within a variant group, the forms it does not list become mistakes;
- **accept** groups of spoken variants as the same, such as toward and towards;
- **normalize** characters it treats as one, such as curly and straight apostrophes.

Long lists can load on demand through `load`. English has American and British spelling, in `src/standards/index.ts`. Players choose a standard on the setup screen, or play with none. A track may suggest one.

## 3. The game pack

The game pack is one object made with `defineGamePack`. It names its language, lists the kinds of typo players can turn on and off, and lists its rules. `levelNotes` (optional) gives one sentence per level for the setup screen, such as "Clear slips, like swapped or doubled letters."; without it the app shows general notes.

The pack's main entry exports the game pack as its default and its standards as `standards`. The preview tool finds every `packages/pack-*` this way.

```ts
export const english = defineGamePack({
  apiVersion: API_VERSION,
  id: "english",
  name: "English",
  language: englishLanguage,
  kinds: [
    { id: "spelling", label: "Spelling slips" },
    { id: "dropped", label: "Dropped words" },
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
  difficulty: 3.5,
  examples: { "Go to the shop.": ["Go the shop.", "Go to shop."] },
  never: { "The end.": ["end."] },
});
```

Each field answers one question.

- **where:** where in a line could this mistake happen? Here, at each word in the `DROPPABLE` list.
- **when** (optional): when is it not allowed? Here, never at the start of a sentence.
- **change:** what does the mistake do? Here, it removes the word and one space beside it.
- **difficulty:** how hard is the result to spot, from 1 (obvious) to 5 (subtle)?
- **examples** and **never:** lines the rule must be able to change, and lines it must leave alone. The tests check these.

`R` is the rule kit: small helpers for common cases. Any field can be your own function instead. Some helpers use the language's measures: the same-sound rule in `src/game/rules/sound-alike.ts` is `R.similarWords({ by: { sound: 0 }, maxRarity: 0.1 })`, which offers common words that sound the same. The pack lists no homophones; its choice is only which ones make fair typos.

**What counts as a typo.** Subtitles record what was said, so any change to the words is a typo, even when the result is still good grammar: "I think he's right" is wrong if the speaker said "I think that he's right". The engine drops only changes that write the same speech another accepted way, as the language's variant groups and the chosen standard define it (colour to color, with no standard). Rules do not need to check grammar, though a game pack may use it to judge how plausible a typo is.

### Rate the difficulty

A difficulty is a list of parts that add up. Each part has a reason, which the results and the preview tool show. The swapped-letters rule uses four:

```ts
difficulty: [R.base(2), stillAWord, muchRarer, insideLongWord],
```

- `R.base(2)` is the starting point.
- `stillAWord` adds 2 when the typo leaves a real word ("form" for "from"), because spell checkers and eyes both miss those.
- `muchRarer` takes 0.5 off when that word is much rarer than the original ("wold" for "world"), using the rarity measure through `ctx.measures`.
- `insideLongWord` adds 0.5 when the swap is inside a long word, where readers skim.

The last two are the pack's own parts, made with `R.part(reason, fn)`. `R.byMeasure(name, fn)` is a shortcut for a part based on how far the edited word moved under a measure, such as `R.byMeasure("sound", (d) => (d < 0.2 ? 1 : 0))`.

`adjust` on the game pack adds parts to every rule. The English pack makes typos in long lines a little harder, and uses `R.fastLine()` to add up to one point for lines that flash by faster than usual.

Difficulty belongs to the game pack alone. The language and standards never rate typos; they supply facts and measures, such as rarity, that the game pack's parts may use.

Ratings matter: the engine picks typos near the player's level, and a catch rated a level above it counts as a rare find. Aim for the full range from 1 to 5.

## Test and tune

Three checks keep a pack honest.

1. **The pack's tests** run every rule against its `examples` and `never` lines with `checkRule`. Copy `packages/pack-english/test/pack.test.ts` to start.
2. **The preview tool** shows the typos a pack plants in a real subtitle file. `--rule` shows every suggestion one rule makes, `--explain` shows how each rating adds up, and `--standard` plays by a standard:

   ```sh
   npm run typos -- my-subtitles.srt --pack english --level 3 --explain
   ```

3. **Playing it.** List the pack and its standards in `apps/web/src/plugins.ts` and try a few sessions at each level. With two or more packs, the setup screen asks which language a player's own subtitle file is in.
