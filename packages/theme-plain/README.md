# Plain theme

Plain is Typo Hero's first theme, and the base every other theme is measured against. It draws warm fruit colors on a dotted backdrop, chunky buttons that press like keys, and quick bursts of feedback. It follows the device's light or dark setting.

## What it sets

- **Colors** (`src/tokens.ts`), for light and dark. The fruit colors, Mango to Plum, are warm, so mistakes use a cold slate instead of red. Fruit colors are fills, with dark text on them. A test checks the contrast of every pair of colors that meet.
- **Fonts:** Bricolage Grotesque for titles and buttons, and Atkinson Hyperlegible Next, designed for easy reading, for text and subtitles. Both come from [Fontsource](https://fontsource.org/) under the SIL Open Font License and ship with the app. Chinese is drawn in [Chiron Hei HK](https://github.com/chiron-fonts/chiron-hei-hk) (SIL Open Font License, `fonts/OFL.md`), which CantoCaptions recommends for subtitles: `fonts/chiron-hei-hk-bold.woff2` is a 2 MB subset of its Bold weight with every character the game can show, built by `uv run tools/build_font.py`. Pages with no Chinese never load it.
- **Decorations** (`src/style.ts`): the dotted backdrop, a slow glow of fruit colors behind the title, and the dark plate behind subtitles, which also holds the juice.
- **Feedback** (`src/effects.ts`). Good moments are juicy, in the typo's fruit color: a catch splats juice on the typo's words, which hop, and the stage's glow flares; a rare find splats several fruits and glints along the line; a correct fix pops a check mark over the fixed letters. Mistakes are cold and dry, in slate: a scribble through the wrong words, which shake, and a grey sag, with the missed typo struck out, when it is too late. In Rush and Hunt the same marks land on the numbered line, and the frenzy at the end of a run shakes the glow and throws embers (`src/embers.ts`). Movement ends within 400 ms and splashes fade within 900 ms. With reduced motion, nothing moves and only colors show.
- **Marks** (`src/style.ts`). Subtitles are bold, on a dark plate. A word the app marks as found sits on a juice splotch; one marked missed gets a slate wavy line.
- **Sound** (`src/sounds.ts`). Short sounds made with Web Audio, with no files: a pop for a catch that climbs in pitch with a streak, a buzz for a mistake, a falling note for a miss, an arpeggio for a new stage, a rumble for the frenzy, a chime for a cleared page. Last Word has its own soft set (`src/night.ts`), all in one key: struck glass, a low hum and a little echo. Silent while the page has `data-sound="off"`.
- **The way to Last Word** (`src/trip.ts`): a walk down a street of neon signs, which a tap or a key skips, and a short dawn on the way out. With reduced motion both are fades.

See [docs/write-a-theme.md](../../docs/write-a-theme.md) to write a theme of your own.
