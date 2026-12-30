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
| `packages/ui`        | The screens any app needs: playing each mode, the trial and the results, with the app text.              |
| `apps/web`           | The web app: the title, setup and settings screens, and offline support.                                 |
| `apps/lab`           | The lab: a page for people building packs, which explains, counts and tunes typo ratings.                |

**Who may use what.** The core uses no plug-in. A plug-in uses only the core. The shared screens use only the core too. Only the app puts plug-ins together, in `apps/web/src/plugins.ts`; the lab uses the same list. `npm run boundaries` checks these rules on every pull request, so they cannot wear down over time.

## From subtitles to results

A game passes through these steps.

1. **A library lists tracks.** Each track has media and subtitle text (`ContentLibrary`, `Track`).
2. **The core reads the subtitles** into lines with start and end times (`parseSubtitles`).
3. **The session builder picks clips** and asks the typo engine for typos (`buildSession`). The engine runs the language pack's rules on each line, rates what they suggest, and picks one near the rating its stage aims at, passing over any change that is still correct under the chosen standard.
4. **The game runs the session** (`createGame`). Proof and the daily climb use `createPlanter` and `createProof` instead, Rush `createPlanter` and `createRush`, Hunt `createHunt`, and Last Word `buildLastWord` and `createLastWord`; each works the same way, with its own actions. On every frame the screen calls `game.tick(time)` with the media's time. When the player stops, edits or jumps, the screen calls `stopAt`, `submit`, `resume` or `jumpTo`. The game decides what each action means, keeps time, and records what happened.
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

**Version.** Each interface carries `apiVersion: 3`. Each plug-in is created with a `define…` function (`defineLanguage`, `defineStandard`, `defineGamePack`, `defineMeasure`, `defineLibrary`, `definePlayer`, `defineTheme`). These check the plug-in when the app starts and explain any problem in plain words. A change to an interface that could break existing plug-ins raises the version.

**Browser types.** The core has no browser types, so it runs in Node and in tests. Players and themes need a page element to draw into, so their interfaces take the element's type as a parameter (`PlayerPlugin<HTMLElement>`). Media reaches players as URLs; the app turns a player's own file into an object URL first.

## Adding a plug-in

1. Create a package in `packages/`, named for its kind, such as `pack-french`.
2. Depend on `@typo-hero/core` only. A language pack keeps its three layers in `src/language`, `src/standards` and `src/game`; the boundary check keeps them depending one way.
3. Export the plug-in, made with the matching `define…` function, as the package's default. A language pack also exports its standards as `standards`.
4. Add tests next to it. For a language pack, the shared tests check every rule's `examples` and `never` lines.
5. List it in `apps/web/src/plugins.ts`.

Each kind of plug-in has a guide: [write-a-language-pack.md](write-a-language-pack.md), [add-a-library.md](add-a-library.md), [write-a-player.md](write-a-player.md) and [write-a-theme.md](write-a-theme.md). [draw-a-fruit.md](draw-a-fruit.md) is the style of the fruits.

## Building another app

Another app can use the same screens with its own plug-ins and its own way in. `apps/web/src/main.ts` and `App.svelte` are the example to follow.

1. **Set up once,** before drawing anything: call `setUpApp` with the lists of packs, standards, libraries, players and themes, then `applyTheme` and `applySound`. Load `@typo-hero/ui/base.css`.
2. **Get a game ready** with `prepare`, or `prepareDaily`, `prepareParticleDaily` or `prepareTrial`. Each gives a `Prepared` game.
3. **Show its screen,** such as `ProofScreen` for the daily climb, and then `ResultsScreen` with a report (`proofReport` and the like).

An app can bring back a game that was left. Keep the player's moves, prepare the same game again, and make those moves on it before you show its screen. In Proof these are `mark`, `giveUp`, `lock` and `next` on `prepared.proof`, and in Last Word `guess`, `reveal` and `next` on `prepared.round`. In Proof, `care` says which bonuses a segment can still earn, and the event `bonus-lost` when one is given up.

`setUpApp` also takes three optional things, for an app that does them its own way:

- `report` sends reports of subtitles somewhere, instead of copying them for the player to paste: `send` gets the lines picked, each with the parts that are wrong, and `note` tells the player what will happen once they confirm;
- `share` shares a game's results, instead of the share sheet or the clipboard;
- `site` is the address shown on shared pictures.

If `report` or `share` fails, the usual way is used, so nothing is lost.

The app text is compiled by Paraglide when the app is built. Point its Vite plug-in at `packages/ui/project.inlang`, as `apps/web/vite.config.ts` does.
