# Typo Hero

An open-source web app that trains people to read and correct subtitles quickly. It plants realistic typos in real subtitles while a clip plays, and the player catches them.

## How we work

- **Plan, then build.** Nothing is implemented without tests, and tests must pass before work is called done.
- **DESIGN.md comes first.** It is the single outline of the app. Update it before changing how the app behaves. Keep each section to 300 words or fewer; trim old text when adding new text.
- **Use proven tools.** Prefer well-tested, widely used libraries over custom code. If you must hand-write a utility, say why in DESIGN.md.
- **Branches and pull requests.** Work on a branch and open a pull request; never push to `main`. CI must pass before merging.
- **Versions.** Raise the version when players would notice a change: `npm version minor -w @typo-hero/web --no-git-tag-version` (or `patch` for a fix). Merging releases it.

## How the code fits together

- `packages/core` is pure TypeScript with no browser or Node features. It never imports a plug-in or the app.
- Plug-ins (`packages/pack-*`, `library-*`, `player-*`, `theme-*`) import only `@typo-hero/core`, never each other.
- `packages/ui` holds the screens any app needs. It imports only the core; the app hands it the plug-ins with `setUpApp`.
- `apps/web/src/plugins.ts` is the one place plug-ins are put together.
- `apps/lab` is the lab, a page for people building packs (see DESIGN.md, Lab). It uses the same plug-ins and the real engine.
- Interfaces live in `packages/core/src/api/` and carry an `apiVersion`. Changing one is a breaking change: update the guides in `docs/` too.
- **No hand-written workarounds in the core or the language layers.** Behavior should come from well-defined interfaces and the configuration and data they already offer (dictionaries, variant groups, measures, standards), not from special cases in code. Needing a manual override usually means an interface is missing a field: add the field, with a sensible default, instead.
- `npm run boundaries` enforces these rules.

## How we write

- Code comments, docs and READMEs are read by users. Write short, plain prose and avoid jargon.
- Open each paragraph with a sentence that says what it is about.
- Before each major release, review every doc for length and clarity.

## Scope

- The core must work with any language and any set of subtitles and media.
- Language-specific behavior lives in language packs, in three layers: language (facts and measures), standards (house styles) and game pack (rules). English is the reference pack.
- The earlier prototype lives in the `rookes/snap-sub-trainer` repo, as a reference only.
- Where things stand and what comes next: the top of DESIGN.md.

## Commands

- Install once: `npm install`, then `npx playwright install chromium`
- Run the app while developing: `npm run dev`; the lab: `npm run lab`
- All static checks (types, lint, formatting, module boundaries): `npm run check`
- Fix formatting: `npm run format`
- Unit tests: `npm test`
- Browser tests (desktop and emulated Android): `npm run e2e`
- Build and serve the production app: `npm run build`, then `npm run preview`
- Build the English sample library's audio and subtitles (needs uv and ffmpeg): `uv run tools/build_sample.py`
- Preview typos: `npm run typos -- <file.srt> --pack english [--difficulty hard] [--rule id] [--explain]`
- Rebuild the English data (words, variant spellings, standards): `npm run build:data -w @typo-hero/pack-english`
