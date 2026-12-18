# Plain theme

Plain is Typo Hero's first theme, and the base every other theme is measured against. It draws warm fruit colors on a dotted backdrop, chunky buttons that press like keys, and quick bursts of feedback. It follows the device's light or dark setting.

## What it sets

- **Colors** (`src/tokens.ts`), for light and dark. The fruit colors, Mango to Plum, are warm, so mistakes use a cold slate instead of red. Fruit colors are fills, with dark text on them. A test checks the contrast of every pair of colors that meet.
- **Fonts:** Bricolage Grotesque for titles and buttons, and Atkinson Hyperlegible Next, designed for easy reading, for text and subtitles. Both come from [Fontsource](https://fontsource.org/) under the SIL Open Font License and ship with the app.
- **Decorations** (`src/style.ts`): the dotted backdrop, a slow glow of fruit colors behind the title, and the dark plate behind subtitles.
- **Feedback** (`src/effects.ts`): a catch bursts in the level's color, and a rare find in every fruit's. A mistake shakes the line, a miss flashes the picture's edge, and a stop flashes it like a shutter. Each lasts at most 400 ms. With reduced motion, nothing moves and only colors change.

See [docs/write-a-theme.md](../../docs/write-a-theme.md) to write a theme of your own.
