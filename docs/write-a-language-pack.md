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
});
```

`code` is a BCP 47 language code. Standards name the language by its `id`.

### The dictionary

`loadLexicon` returns a lexicon made with `createLexicon`. It tells rules which words exist, how common they are, any tags (such as "verb"), and which spellings are variants of each other. It loads only when a session is first built, so a large dictionary does not slow the app's start.

English loads about 80,000 words from SCOWL, using SCOWL's size levels as a rough measure of how common each word is. `npm run build:data -w @typo-hero/pack-english` rebuilds the data files.

**Variant spellings.** A variant group lists forms of one word that are all accepted, and says whether they sound the same:

- `"same"`: written-only variants, such as color and colour. With no standard chosen, these count as one word, so the engine never plants one as a typo for the other.
- `"different"`: accepted rewrites that sound different, such as learned and learnt. These count as different words unless a standard says otherwise.

English takes its groups from SCOWL. The build asks the CMU Pronouncing Dictionary whether each group sounds the same, and falls back on a short list of spelling patterns that are never heard (colour/color, realise/realize). When neither can tell, it keeps the forms apart, which is the safe choice.

### Languages without spaces

Two optional fields handle languages written differently from English.

- `segment` splits a line into words. The default is the built-in word splitter for your language code, which knows many languages. For languages written without spaces, `longestMatch(lexicon)` matches the longest dictionary words.
- `clauseBreaks` lists the characters that end a clause. The default is punctuation and line breaks. Chinese subtitles often use spaces as commas, so a Chinese language would add `\s`.

### Measures

A measure says how alike two texts are, from 0 (the same) to 1 (nothing alike). It has two steps: `encode` turns a text into the measure's own form, such as its phonemes, and `compare` compares two forms.

Every measure is optional. The core always supplies two:

- **spelling** (`edit-distance`): how many characters must change.
- **rarity**: how rare a text is, from 0 (the commonest word) to 1 (unknown), by its rank in the dictionary's frequencies.

A language adds its own with `loadMeasures`, which runs once the dictionary has loaded. Make each with `defineMeasure`, and give it a role, such as `"sound"`, so game packs can ask for "any sound measure". A measure with the same role as a built-in one replaces it.

## 2. Standards

A standard is one object made with `defineStandard`. It can:

- **prefer** forms: within a variant group, the forms it does not list become mistakes;
- **accept** groups of spoken variants as the same, such as toward and towards;
- **normalize** characters it treats as one, such as curly and straight apostrophes.

Long lists can load on demand through `load`. English has American and British spelling, in `src/standards/index.ts`. Players choose a standard on the setup screen, or play with none. A track may suggest one.

## 3. The game pack

The game pack is one object made with `defineGamePack`. It names its language, lists the kinds of typo players can turn on and off, and lists its rules.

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

`R` is the rule kit: small helpers for common cases. Any field can be your own function instead. The sound-alike rules in `src/game/rules/sound-alike.ts` wrap `R.swapWithin` in a few lines of their own, to keep curly apostrophes curly.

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

3. **Playing it.** Add the pack to `apps/web/src/plugins.ts` and try a few sessions at each level.
