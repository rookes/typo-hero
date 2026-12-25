# How Typo Hero fits together

This guide is for people who want to change Typo Hero or extend it. It explains how the parts connect. [DESIGN.md](../DESIGN.md) explains what the app does.

## The parts

Typo Hero is a set of small packages in one repository. Each kind of plug-in has a package of its own, and they all depend on the core.

| Package              | What it does                                                                                             |
| -------------------- | -------------------------------------------------------------------------------------------------------- |
| `packages/core`      | Reads subtitles, plants typos, builds sessions, runs the game and adds up the results. It has no screen. |
| `packages/pack-*`    | Language packs: which mistakes are realistic in one language.                                            |
| `packages/library-*` | Content libraries: tracks of media with subtitles.                                                       |
| `packages/player-*`  | Players: play one kind of media.                                                                         |
| `packages/theme-*`   | Themes: how the game looks and sounds.                                                                   |
| `apps/web`           | The web app: the screens, settings and offline support.                                                  |

**Who may use what.** The core uses no plug-in. A plug-in uses only the core. Only the app puts plug-ins together, in `apps/web/src/plugins.ts`. `npm run boundaries` checks these rules on every pull request, so they cannot wear down over time.

## From subtitles to results

A game passes through these steps.

1. **A library lists tracks.** Each track has media and subtitle text (`ContentLibrary`, `Track`).
2. **The core reads the subtitles** into lines with start and end times (`parseSubtitles`).
3. **The session builder picks clips** and asks the typo engine for typos (`buildSession`). The engine runs the language pack's rules on each line, rates what they suggest, and picks one near the rating its stage aims at, passing over any change that is still correct under the chosen standard.
4. **The game runs the session** (`createGame`). Rush and the daily climb use `createPlanter` and `createRush` instead, Hunt `createHunt`, and Last Word `buildLastWord` and `createLastWord`; each works the same way, with its own actions. On every frame the app calls `game.tick(time)` with the media's time. When the player stops, edits or jumps, the app calls `stopAt`, `submit`, `resume` or `jumpTo`. The game decides what each action means, keeps time, and records what happened.
5. **Events announce what happened.** The game emits events such as `catch` and `miss` on a typed event bus (`GameEvents`). The theme and the screens listen; nothing calls the theme directly.
6. **The results add up the log** (`summarize`). The full log can be exported for tuning.

## The interfaces

Every plug-in interface is in `packages/core/src/api/`, with comments on each field.

- A language pack's three layers: `Language` in `language.ts`, `Standard` in `standard.ts`, and `GamePack` and `Rule` in `game-pack.ts`
- `Measure` and `Measures` in `measure.ts`
- `ContentLibrary`, `Track` and `MediaRef` in `library.ts`
- `PlayerPlugin` and `Player` in `player.ts`
- `Theme` and its design tokens in `theme.ts`
- `GameEventMap` in `events.ts`
- `Session`, `PlayLine`, `LogEntry` and `Summary` in `session.ts`

**Version.** Each interface carries `apiVersion: 2`. Each plug-in is created with a `define…` function (`defineLanguage`, `defineStandard`, `defineGamePack`, `defineMeasure`, `defineLibrary`, `definePlayer`, `defineTheme`). These check the plug-in when the app starts and explain any problem in plain words. A change to an interface that could break existing plug-ins raises the version.

**Browser types.** The core has no browser types, so it runs in Node and in tests. Players and themes need a page element to draw into, so their interfaces take the element's type as a parameter (`PlayerPlugin<HTMLElement>`). Media reaches players as URLs; the app turns a player's own file into an object URL first.

## Adding a plug-in

1. Create a package in `packages/`, named for its kind, such as `pack-french`.
2. Depend on `@typo-hero/core` only. A language pack keeps its three layers in `src/language`, `src/standards` and `src/game`; the boundary check keeps them depending one way.
3. Export the plug-in, made with the matching `define…` function, as the package's default. A language pack also exports its standards as `standards`.
4. Add tests next to it. For a language pack, the shared tests check every rule's `examples` and `never` lines.
5. List it in `apps/web/src/plugins.ts`.

Each kind of plug-in has a guide: [write-a-language-pack.md](write-a-language-pack.md), [add-a-library.md](add-a-library.md), [write-a-player.md](write-a-player.md) and [write-a-theme.md](write-a-theme.md).
