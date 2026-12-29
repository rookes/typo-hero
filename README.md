# Typo Hero

Typo Hero is a game that trains you to read and correct subtitles quickly. It plays short clips and quietly plants realistic typos in some of the subtitles. Stop the clip when you spot one, tap it, and type the fix. In Proof, a few lines play and wait while you mark every wrong character, and the daily climb gives everyone the same ones each day. Rush and Hunt are faster ways to play.

**Play it at [rookes.github.io/typo-hero](https://rookes.github.io/typo-hero/).** It installs on your phone or computer and plays offline.

The game works with any language. Everything specific to one language, such as which mistakes are realistic, lives in a language pack that anyone can write. The [lab](https://rookes.github.io/typo-hero/lab/) shows how a pack rates its typos, and lets you try other settings.

## Status

[![Latest release](https://img.shields.io/github/v/release/rookes/typo-hero?label=release)](https://github.com/rookes/typo-hero/releases)
![CantoCaptions dailies](https://img.shields.io/endpoint?url=https%3A%2F%2Fcantocaptions-daily-app.cantocaptions.workers.dev%2Fbadge.json)

The first release is live, with four ways to play, in three languages: English, Bulgarian (with short films in Bulgarian and English, mostly from YouTube) and Cantonese (written in the [CantoCaptions](https://github.com/notHulK11/CantoCaptions) style, with Doraemon samples, also from YouTube). [DESIGN.md](DESIGN.md) describes how the app works and what is planned, and [docs/](docs/architecture.md) explains how to extend it.

The second badge is an app built on this one, the CantoCaptions dailies. It turns orange when that app is behind the latest release.

## Developing

You need Node.js 22.12 or later.

```sh
npm install
npx playwright install chromium   # the browser used by the tests
npm run dev                       # run the app locally
```

Other commands:

| Command         | What it does                                            |
| --------------- | ------------------------------------------------------- |
| `npm run check` | Type checks, lint, formatting and module-boundary rules |
| `npm test`      | Unit tests (some run in Chromium)                       |
| `npm run e2e`   | Browser tests on desktop and an emulated Android phone  |
| `npm run build` | Build the app and the lab into `apps/web/dist`          |
| `npm run lab`   | Run the lab locally, for tuning a language pack         |

## Project layout

| Folder          | What it holds                                                                              |
| --------------- | ------------------------------------------------------------------------------------------ |
| `packages/core` | The language-neutral logic and the plug-in interfaces                                      |
| `packages/ui`   | The screens any app needs, and the app text                                                |
| Other packages  | Plug-ins: language packs, content libraries, players and themes                            |
| `apps/web`      | The web app                                                                                |
| `apps/lab`      | The lab, for people building language packs                                                |
| `docs/`         | Guides for people extending the app, starting with [architecture.md](docs/architecture.md) |

## Licence

The code is under the MIT licence (see [LICENSE](LICENSE)). Content in the sample libraries, the language packs' data and the fonts has its own credits and licence notes in each package's folder.
