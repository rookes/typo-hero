# Write a theme

A theme decides how Typo Hero looks: its colors, fonts, shapes and motion, and the feedback drawn when something happens in the game. This guide uses the Plain theme (`packages/theme-plain`) as the example. Read [architecture.md](architecture.md) first for how the parts fit together.

## What a theme is

A theme is one object made with `defineTheme`. It has an `id`, a `name`, a style sheet (`css`) and an `attach` function. A theme imports only `@typo-hero/core`, plus any fonts or libraries it needs.

To see a theme at work, open the app at `#/gallery`. The gallery shows every control in light and dark, at every level, and plays each feedback effect on a sample stage.

## Design tokens

The style sheet must set every token in `THEME_TOKENS` on `:root`. `defineTheme` names any that are missing. The screens use only these tokens, so setting them restyles the whole app. Each token's meaning is written beside `THEME_TOKENS` in `packages/core/src/api/theme.ts`. In short:

- **Colors** for the page and panels, text, borders and the focus ring, the main button (`accent`), right and wrong (`good`, `bad`), and the fruit icons' leaves. Use CSS `light-dark()` so each works in both schemes.
- **A fill color for each level**, Mango to Plum (`level-1` to `level-5`), and the text color on each (`on-level-1` to `on-level-5`). The app shows the chosen level's color on its main buttons and highlights.
- **Fonts** for text, headings and subtitles. End each list in a system font, so scripts your fonts lack, such as Chinese, still show. The subtitle line carries its language's `lang`, so the browser picks the right one.
- **Shape and depth:** corner radius, border width, a shadow for raised panels, how far buttons stand up (`depth`) and how far they rise under the pointer (`lift`).
- **Motion:** the length of small movements and their easing. Under `prefers-reduced-motion: reduce`, set `lift` to `0px`.

Keep text readable: at least 4.5:1 for text against what is behind it, and 3:1 for borders and the focus ring. The Plain theme keeps its colors as data in `src/tokens.ts`, so a test can check every pair that meets.

## Decorating the parts

The screens mark the parts a theme may decorate with `data-part`: each screen, the title, the stage, the media area, the subtitle line (one `data-i` span per character), the controls and the progress dots. Rush and Hunt show several subtitle lines at once, each also marked with its number in `data-line`. The list is at the top of `theme.ts`. The page also carries `data-level` while a level is chosen.

A theme's style sheet may add backdrops, glows and plates to these parts. Layout belongs to the screens, so leave sizes and positions alone. Plain draws a dotted backdrop, a slow glow of fruit colors behind the title, and a dark plate behind subtitles.

## Feedback

`attach(events, stage)` starts drawing feedback on the play stage and returns a function that stops it. Listen to the game events in `events.ts` (`catch`, `miss`, `wrong-spot` and the rest), and draw on the stage's parts.

- Feedback must never block input: anything drawn over the stage must ignore the pointer.
- Movement should end within 400 ms. A stain or color change may fade for up to a second.
- With reduced motion, move nothing; color changes are fine.
- The stop function must cancel running effects and remove everything added.
- Make good and bad plainly different, and aim at the text: the events say which characters the typo or the wrong spot covers (`hitZone` turns a typo into characters), and each character is a `data-i` span.
- In Rush and Hunt, the events `hit`, `wrong-tap` and `line-missed` name a line by number and give ranges of the characters it shows; find the line by its `data-line`. `level-up` says when a run gets harder, and `spike` marks the first level with several typos a line.

Plain uses the browser's own animations (`element.animate`) and draws with SVG. Good moments are juicy, in the level's fruit color: a catch drops a bead of juice on the typo and splats it behind the line, with drips; a rare find splats several fruits and glints; a correct fix pops a check mark. Mistakes are cold and dry, in slate: a scribbled strike through the wrong spot, a head-shake for a false alarm, a grey sag when it is too late. At the difficulty spike, the stage shakes and embers fly out, then a few keep drifting up while the level stays that hard.

## Testing

Test that every token is set, that colors that meet have enough contrast, and that each event draws where it should, keeps to its time limits and clears away. Plain's effect tests run in Chromium (`test/effects.browser.test.ts`), since they need real animations.
