# Write a theme

A theme decides how Typo Hero looks: its colors, fonts, shapes and motion, and the feedback drawn when something happens in the game. This guide uses the Plain theme (`packages/theme-plain`) as the example. Read [architecture.md](architecture.md) first for how the parts fit together.

## What a theme is

A theme is one object made with `defineTheme`. It has an `id`, a `name`, a style sheet (`css`) and an `attach` function. A theme imports only `@typo-hero/core`, plus any fonts or libraries it needs.

To see a theme at work, open the app at `#/gallery`. The gallery shows every control in light and dark, in every fruit color, and plays each feedback effect on a sample stage.

## Design tokens

The style sheet must set every token in `THEME_TOKENS` on `:root`. `defineTheme` names any that are missing. The screens use only these tokens, so setting them restyles the whole app. Each token's meaning is written beside `THEME_TOKENS` in `packages/core/src/api/theme.ts`. In short:

- **Colors** for the page and panels, text, borders and the focus ring, the main button (`accent`), right and wrong (`good`, `bad`), and the fruit icons' leaves. Use CSS `light-dark()` so each works in both schemes.
- **A fill color for each fruit** in `FRUITS` (`fruit-cherry` and the rest), and the text color on each (`on-fruit-cherry`). A pack uses five of them, and the app points `level-1` to `level-5` and `on-level-1` to `on-level-5` at those, easiest first. Read these in your style sheet, and never set them. A fruit says how hard a typo is to spot, and nothing else. In a game, the main buttons and highlights take the color of the typo last caught.
- **A color for each tone** (`tone-1` to `tone-6`, listed in `TONE_TOKENS`), which is optional. Last Word draws particles in them, on the dark `bg`, `surface` and `raised`. Keep them apart from the fruits.
- **Fonts** for text, headings and subtitles. End each list in a system font, so scripts your fonts lack, such as Chinese, still show. The subtitle line carries its language's `lang`, so the browser picks the right one.
- **Shape and depth:** corner radius, border width, a shadow for raised panels, how far buttons stand up (`depth`) and how far they rise under the pointer (`lift`).
- **Motion:** the length of small movements and their easing. Under `prefers-reduced-motion: reduce`, set `lift` to `0px`.

Keep text readable: at least 4.5:1 for text against what is behind it, and 3:1 for borders and the focus ring. The Plain theme keeps its colors as data in `src/tokens.ts`, so a test can check every pair that meets.

## Decorating the parts

The screens mark the parts a theme may decorate with `data-part`: each screen, the title, the title screen's five fruits (`title-fruit`, with `data-level`, each in a button that shows how many the player has), the stage, the media area, the subtitle line, the controls, the prompt to go on when a line or a scene's end waits for the player (`next-line`), the bars that fill in while media loads (`loader`) and the progress dots. In a subtitle, each character is a `data-i` span, and each word's characters sit in a `data-word` span, so a word can hop as one. A word marked `data-mark="found"` had a typo the player caught and now reads as it should; `data-mark="missed"` marks one they missed. Rush and Hunt show several subtitle lines at once, each also marked with its number in `data-line`. The list is at the top of `theme.ts`.

The page carries `data-level` during a game, set to the fruit of the typo last caught, and each found word carries its typo's own. The page carries `data-sound="off"` when the player has turned sound off.

In Last Word and its results, the page carries `data-scene="last-word"`, so a theme can give the mode a look of its own. A particle is drawn as a sign (`data-part="sign"`), whose `data-lit` says whether it was named at once (`on`), named later or only typed (`dim`), or not named (`off`). `data-tone`, on each character and on the page, says which tone color it takes. Plain makes it night whatever the device's scheme, and the signs neon.

A button that leads to a scene has `data-part="gate"`, with the scene's name in `data-to`, so it can hint at where it goes. `data-going` marks one that was pressed. In Plain, dusk falls on the page while the pointer is on a gate, and the button lights as a sign.

A theme's style sheet may add backdrops, glows and plates to these parts, set the subtitle type, and style marked words. Layout belongs to the screens, so leave sizes and positions alone. Plain draws a dotted backdrop, a slow glow of fruit colors behind the title, a dark stage lit by the last fruit caught, bold subtitles on a dark plate, a juice splotch under each found word and a slate wavy line under each missed one.

## Feedback

`attachTitle(screen)` is optional: it decorates the title screen, which holds the title and its five fruits, and returns a function that removes what it added. Plain moves the backdrop's dots and lets the fruits be played with; it stands still for players who prefer reduced motion.

`attachControls(body)` is optional: it gives the app's buttons and choices feedback on every screen, and returns a function that stops it. `data-press` marks buttons that do something special: `start` for one that starts a game or its media, `key` and `erase` for a keypad's, `none` for a button whose touch already has a sound, such as a fruit on the title screen. Plain plays a soft tap for a button, a tick for a choice and a tap with a bubble for a start. Keep these short and quiet, since they are heard most, and add none where the action makes a sound itself.

`enterScene(body, trip, change)` and `leaveScene(body, scene, change)` are optional: they take the player into a scene and back out. Cover the page, call `change` once while it is covered, then uncover it and resolve. `trip` has the name of the place and some things to pass on the way. Entering may take up to three seconds, but a tap or a key must cut it short; leaving should be quick. With reduced motion, only fade. Without these functions the look changes at once. Plain walks the player down a street of neon signs.

`attach(events, stage)` starts drawing feedback and playing sounds on the play stage, and returns a function that stops it. Listen to the game events in `events.ts` (`catch`, `miss`, `wrong-spot` and the rest), and draw on the stage's parts.

- Feedback must never block input: anything drawn over the stage must ignore the pointer.
- Movement should end within 400 ms. A splash or color change may fade for up to a second; marks stay with their words.
- Play no sound when the page has `data-sound="off"`, and keep sounds short and quiet.
- With reduced motion, move nothing; color changes are fine.
- The stop function must cancel running effects and remove everything added.
- Make good and bad plainly different, and aim at the text: the events say which characters the typo or the wrong spot covers (`hitZone` turns a typo into characters), and each character is a `data-i` span.
- In Rush and Hunt, the events `hit`, `wrong-tap` and `line-missed` name a line by number and give ranges of the characters it shows; find the line by its `data-line`. `stage` says when a run gets harder: `hot` marks a stage with several typos a line, and `spike` the first of them. `page-clear` says Hunt's page is done.
- In Proof, `mark` says the player marked something (`on`) or cleared it: they hear it for every character, so make it the quietest sound you have. `bonus-lost` says that they gave up a bonus, by hearing the lines again or looking up a word. `answer` says how a segment went once its marks are locked in, with each typo's and each wrong mark's line and range. A range can be empty, which is the gap before that character. Marks that were astray but forgiven are left out: they only fade. The screen draws the marks itself, each in turn, and puts the text right where they are: a typo's first `data-i` then holds the right characters, and the rest of its own are gone. Show your effects in the same order, typos first, `revealStep(count)` milliseconds apart. `perfect` asks for something special. The screen then forms the segment's fruit from bubbles and sends it to its place in the row at the top, about two seconds later, where `fruit` says it has arrived: a soft sound will do.
- In Last Word, `picked` says the player put particles in a blank, which is not a guess yet, and how the tone of each moves. `named` and `misheard` give a line's number and which of its blanks was guessed; find it by `data-blank` inside the line. Its `data-tone` gives the color of what was picked. Particles have no difficulty, so never use a fruit.

Plain uses the browser's own animations (`element.animate`), draws with SVG and makes its sounds with Web Audio. Good moments are juicy, in the typo's fruit color: a catch splats juice on the typo's words with a pop, the words hop and the stage glows; a rare find splats several fruits and glints; a correct fix pops a check mark. Mistakes are cold and dry, in slate: a scribbled strike through the wrong spot, a head-shake for a false alarm, a grey sag when it is too late. At the difficulty spike, the stage shakes and embers fly out, then a few keep drifting up while the stages stay that hard.

## Testing

Test that every token is set, that colors that meet have enough contrast, and that each event draws where it should, keeps to its time limits and clears away. Plain's effect tests run in Chromium (`test/effects.browser.test.ts`), since they need real animations.
