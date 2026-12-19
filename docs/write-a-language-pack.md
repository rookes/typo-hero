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

### Languages written in characters

A few optional fields, and some parts of the rule kit, are there for languages such as Cantonese.

- `segment` splits a line into words. The default is the built-in word splitter for the language code. For text without spaces, `longestMatch(lexicon)` takes the longest dictionary word at each character.
- `clauseBreaks` lists the characters that end a clause; Chinese subtitles often use spaces as commas, so add `\s`. `sentenceBreaks` already includes the full-width `。！？`.
- **Readings.** Give `createLexicon` each character's readings, commonest first, as syllables such as Jyutping `lou6`. The rule kit's `R.sameSound()` then offers common characters with the same sound, and `R.soundAlike()` words whose syllables sound close, with costs your pack sets.
- **Variants.** List characters that only write the same thing another way, such as 着 and 著, in `characterVariants`, and written-only and spoken groups (喇 and 啦, 嚟 and 來) as variant spellings.

Positions always count characters, never UTF-16 units, so rare characters such as 𠻹 are safe everywhere.

### Measures

A measure says how alike two texts are, from 0 (the same) to 1 (nothing alike): `encode` turns a text into the measure's own form, such as its phonemes, and `compare` compares two forms. The core always supplies **spelling** (edit distance) and **rarity** (by rank in the dictionary's frequencies). A language adds its own with `loadMeasures`, made with `defineMeasure`, each with a role such as `"sound"` or `"sight"` so game packs can ask for any measure of that kind. One with the same role as a built-in measure replaces it.

English adds three measures:

- **Sound** (`cmu-phonemes`, in `src/language/sound.ts`). Its data groups words by pronunciation, from the CMU dictionary. Two words are as far apart as their closest pronunciations: "their" and "there" are 0 apart, "then" and "than" a third.
- **Sight** (`src/language/sight.ts`): how alike two spellings look. It is an edit distance where a lookalike letter ("e" for "c"), a letter of the same height, a doubled letter and a swap cost less than other changes. The core's `editDistance` takes these costs as an optional argument.
- **Sound key** (`src/language/sound-key.ts`): how alike any two spellings would sound, made-up words included, which the CMU dictionary cannot read. It uses the `double-metaphone` library for consonant sounds and counts vowel sounds, so "buut" sounds like "but" and "bdt" does not.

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
    { id: "spelling", label: "Spelling slips", difficulty: spellingDifficulty() },
    { id: "dropped", label: "Dropped words", difficulty: 3.5 },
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

The rule says nothing about how hard its typos are to spot: its kind rates them (see below).

`R` is the rule kit: small helpers for common cases. Any field can be your own function instead. Some helpers use the language's measures: the same-sound rule in `src/game/rules/sound-alike.ts` is `R.similarWords({ by: { sound: 0 }, maxRarity: 0.1 })`, which offers common words that sound the same. The pack lists no homophones; its choice is only which ones make fair typos.

**What counts as a typo.** Subtitles record what was said, so any change to the words is a typo, even when the result is still good grammar: "I think he's right" is wrong if the speaker said "I think that he's right". The engine drops only changes that write the same speech another accepted way, as the language's variant groups and the chosen standard define it (colour to color, with no standard). Rules do not need to check grammar, though a game pack may use it to judge how plausible a typo is.

### Rate the difficulty

Each kind rates its own typos, from 1 (obvious) to 5 (subtle), so every typo of a kind is judged the same way, whichever rule made it. A kind's `difficulty` is one part or a list of parts that add up. A part is a number, or a function of the edit that returns a number, one reason with its amount, or several reasons. The reasons appear in the results and the preview tool.

The simplest rating is a number: dropped words are always 3.5. Spelling slips use one function, from `src/game/rules/spelling.ts`, that asks three questions about the word a slip leaves (`spellingDifficulty` wraps it, keeping each rating for words that come up again):

````ts
function rateSlip(was: string, now: string, w: SpellingWeights, ctx: RuleContext) {
  const parts: DifficultyAmount[] = [{ why: "base", amount: w.base }];
  if (ctx.lexicon.has(now) || ctx.lexicon.has(now.toLowerCase())) {
    parts.push({ why: "still a real word", amount: w.realWord });
    const rarity = (text: string) => (ctx.measures.encode("rarity", text) as number | null) ?? 1;
    if (rarity(now) - rarity(was) > 0.4)
      parts.push({ why: "much rarer word", amount: w.muchRarer });
  } else parts.push({ why: "not a word", amount: w.notAWord });
  const looks = round(w.sight * likeness(ctx.measures.distance("sight", was, now), w.sightPivot));
  parts.push({ why: looks >= 0 ? "looks alike" : "looks different", amount: looks });
  const sounds = round(
    w.sound * likeness(ctx.measures.distance("sound-key", was, now), w.soundPivot),
  );
  parts.push({ why: sounds >= 0 ? "sounds alike" : "sounds different", amount: sounds });
  return parts;
}```

- **Is it plausible?** A real word ("bust" for "but") is hard to notice, unless it is much rarer than the original; a non-word ("bdt") is easier.
- **Does it look like the original?** The sight measure gives a distance from 0 to 1. `likeness` turns it into a number from +1 (looks the same) to -1 (looks very different), passing 0 at the pivot.
- **Would it sound like it?** The same, using the sound key.

The weights live in `SPELLING_DIFFICULTY`. Pass other weights to `spellingDifficulty` to try new ratings without editing the pack; the play lab does this. `rateChange(cue, change, ctx)` rates any change the way the pack would, even one no rule makes, which helps when comparing ratings.

The rule kit has helpers for parts: `R.base(n)`, `R.part(reason, fn)`, `R.ifShownIsWord(yes, no)`, and `R.byMeasure(name, fn)` for how far the edited word moved under a measure. Sound-alikes use `R.byMeasure("sound", (d) => (d === 0 ? 0.5 : 0), "sounds the same")` to rate words that sound exactly the same as harder.

A rule may carry its own `difficulty`, which replaces its kind's, for typos that need rating differently. `adjust` on the game pack adds parts to every typo. The English pack makes typos in long lines a little harder, and uses `R.fastLine()` to add up to one point for lines that flash by faster than usual.

Difficulty belongs to the game pack alone. The language and standards never rate typos; they supply facts and measures, such as rarity, that the game pack's parts may use.

Ratings matter: the engine picks typos near the player's level, and a catch rated a level above it counts as a rare find. Aim for the full range from 1 to 5.

## Test and tune

Three checks keep a pack honest.

1. **The pack's tests** run every rule against its `examples` and `never` lines with `checkRule`. Copy `packages/pack-english/test/pack.test.ts` to start.
2. **The preview tool** shows the typos a pack plants in a real subtitle file. `--rule` shows every suggestion one rule makes, `--explain` shows how each rating adds up, and `--standard` plays by a standard:

   ```sh
   npm run typos -- my-subtitles.srt --pack english --level 3 --explain
````

3. **Playing it.** List the pack and its standards in `apps/web/src/plugins.ts` and try a few sessions at each level. With two or more packs, the setup screen asks which language a player's own subtitle file is in.
