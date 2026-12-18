# Write a language pack

A language pack teaches Typo Hero which mistakes are realistic in one language. This guide builds one step by step, using the English pack (`packages/pack-english`) as the example. Read [architecture.md](architecture.md) first for how the parts fit together.

## What a pack is

A pack is one object made with `definePack`. It names its language, lists the kinds of typo players can turn on and off, and lists its rules.

```ts
export const english = definePack({
  apiVersion: API_VERSION,
  id: "english",
  name: "English",
  language: "en", // a BCP 47 code
  kinds: [
    { id: "spelling", label: "Spelling slips" },
    { id: "dropped", label: "Dropped words" },
  ],
  rules: [droppedWord /* , … */],
  loadLexicon: loadEnglishLexicon, // optional: your dictionary, loaded on demand
});
```

`definePack` checks everything when the app starts. A mistake, such as a rule using a kind the pack does not list, stops the app with a message that says what to fix.

## Write a rule

A rule describes one kind of mistake. This is the English pack's rule for a dropped word, from `src/rules/words.ts`:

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

`R` is the rule kit: small helpers for common cases. Any field can be your own function instead. The sound-alike rules in `src/rules/sound-alike.ts` wrap `R.swapWithin` in a few lines of their own, to keep curly apostrophes curly.

## Rate the difficulty

A difficulty is a list of parts that add up. Each part has a reason, which the results and the preview tool show. The swapped-letters rule uses three:

```ts
difficulty: [R.base(2), stillAWord, insideLongWord],
```

- `R.base(2)` is the starting point.
- `stillAWord` adds 2 when the typo leaves a real word ("form" for "from"), because spell checkers and eyes both miss those.
- `insideLongWord` is the pack's own part, made with `R.part(reason, fn)`. It adds 0.5 when the swap is inside a long word, where readers skim.

`adjust` on the pack adds parts to every rule. The English pack makes typos in long lines a little harder. The engine also adds up to one point for lines that flash by faster than usual.

Ratings matter: the engine picks typos near the player's level, and a catch rated a level above it counts as a rare find. Aim for the full range from 1 to 5.

## Give it a dictionary

`loadLexicon` returns a lexicon made with `createLexicon`. It tells rules which words exist, how common they are, and any tags, such as "verb". English loads about 74,000 words from SCOWL, using SCOWL's size levels as a rough measure of how common each word is.

The lexicon loads only when a session is first built, so large dictionaries do not slow down the app's start.

## Languages without spaces

Two optional fields handle languages written differently from English.

- `segment` splits a line into words. The default is the built-in word splitter for your language code, which knows many languages. For languages written without spaces, `longestMatch(lexicon)` matches the longest dictionary words.
- `clauseBreaks` lists the characters that end a clause. The default is punctuation and line breaks. Chinese subtitles often use spaces as commas, so a Chinese pack would add `\s`.

## Test and tune

Three checks keep a pack honest.

1. **The pack's tests** run every rule against its `examples` and `never` lines with `checkRule`. Copy `packages/pack-english/test/pack.test.ts` to start.
2. **The preview tool** shows the typos a pack plants in a real subtitle file. `--rule` shows every suggestion one rule makes, and `--explain` shows how each rating adds up:

   ```sh
   npm run typos -- my-subtitles.srt --pack english --level 3 --explain
   ```

3. **Playing it.** Add the pack to `apps/web/src/plugins.ts` and try a few sessions at each level.
