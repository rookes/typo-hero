# Plain theme

Plain is Typo Hero's first theme, and the base every other theme is measured against. It draws warm fruit colors on a dotted backdrop, chunky buttons that press like keys, and quick bursts of feedback. It follows the device's light or dark setting.

## What it sets

- **Colors** (`src/tokens.ts`), for light and dark. The fruit colors, Mango to Plum, are warm, so mistakes use a cold slate instead of red. Fruit colors are fills, with dark text on them. A test checks the contrast of every pair of colors that meet.
- **Fonts:** Bricolage Grotesque for titles and buttons, and Atkinson Hyperlegible Next, designed for easy reading, for text and subtitles. Both come from [Fontsource](https://fontsource.org/) under the SIL Open Font License and ship with the app.
- **Decorations** (`src/style.ts`): the dotted backdrop, a slow glow of fruit colors behind the title, and the dark plate behind subtitles, which also holds the juice.
- **Feedback** (`src/effects.ts`). Good moments are juicy, in the level's fruit color: a catch drops a bead of juice on the typo and splats it behind the line, with drips; a rare find splats several fruits and glints along the line; a correct fix pops a check mark over the fixed letters. Mistakes are cold and dry, in slate: a scribbled strike through the wrong spot, a head-shake for a false alarm, and a grey sag, with the missed typo struck out, when it is too late. In Rush and Hunt the same marks land on the numbered line, and the difficulty spike shakes the stage and throws embers (`src/embers.ts`). Movement ends within 400 ms and stains fade within 900 ms. With reduced motion, nothing moves and only colors show.

See [docs/write-a-theme.md](../../docs/write-a-theme.md) to write a theme of your own.
