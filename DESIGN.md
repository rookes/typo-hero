# Design

This is the single outline of Typo Hero. Update it before changing how the app behaves, and keep each section to 300 words or fewer.

**Where things stand.** The first release is live at [rookes.github.io/typo-hero](https://rookes.github.io/typo-hero/): English, two sample stories, the player's own files, and offline play. Four modes are built (see Modes). **In progress** is the Cantonese pack, the real test of the language interfaces: the core reads languages written in characters, and the pack's language layer, CantoCaptions standard and game pack are built. Now coming: its place in the app (a language choice, YouTube and the Doraemon samples), then the play lab in this repository. Sections marked **Later** describe planned work. The earlier prototype ([snap-sub-trainer](https://github.com/rookes/snap-sub-trainer)) tested the game itself; its lessons are written in here.

**The play lab** is a private prototype page, with the real typo engine bundled in, for trying modes and tuning ratings before they reach the app. Its ratings tool is meant to become part of the app for modders (see Difficulty).

## Overview

Typo Hero turns subtitle proofreading into a speed game. It plays short clips with their subtitles and quietly plants realistic typos in some lines. The player stops playback when they see a mistake, taps it, and may type the fix. There are no points: the results show how many typos were caught, the share caught and the time taken.

The app is open and moddable. The core knows nothing about any one language or any one source of videos. Everything specific lives in a plug-in:

- a **language pack** knows which mistakes are realistic in one language;
- a **content library** supplies clips and subtitles;
- a **player** plays one kind of media;
- a **theme** decides how the game looks and sounds.

The app is a static web app with no server. Everything runs on the player's device, and their own files never leave it. It installs on phones and works offline.

## Architecture

The code is one repository with several small packages. Each kind of plug-in has its own package, and the dependencies flow one way.

- `packages/core` holds the logic: subtitles, typo rules, sessions, the rules of play, judging and stats. It uses no browser or Node features, so it runs and is tested anywhere.
- `packages/pack-*`, `library-*`, `player-*` and `theme-*` are plug-ins. Each depends only on the core.
- `apps/web` is the app. It is the only place plug-ins meet, through one file, `apps/web/src/plugins.ts`, which lists them.

A check (dependency-cruiser) runs on every change and fails if the core uses a plug-in, if one plug-in uses another, or if any package uses the app. Inside a language pack, the check also keeps its three layers in order (see Language packs).

Plug-ins are added when the app is built, not downloaded at run time, because running other people's code inside the app is a security question for later. Every plug-in states the interface version it was written for (`apiVersion`), and the app refuses a mismatch.

The tools are TypeScript, Svelte 5 for the screens, Vite to build, Vitest for unit tests and Playwright for browser tests.

**The game** lives in the core with no screen attached. The app calls it with the media's time on every frame and with each thing the player does; the game decides what that means, keeps time and announces events. The screens only draw. The frame loop and the editable subtitle line are plain TypeScript outside Svelte, because they need exact control of timing and the cursor.

## Plug-in interfaces

The interfaces live in `packages/core/src/api/`, and each is documented where it is defined. A guide in `docs/` walks through each one.

- **Language pack**, in three layers: a **Language** (dictionary, parser and measures), any number of **Standards** (house styles), and a **GamePack** (kinds of typo, rules and ratings). See Language packs.
- **ContentLibrary:** a name, a language, credits, and a list of tracks. A track has a title, its media and its subtitle text.
- **Player:** loads one kind of media, then plays, pauses, seeks and reports the time. The app hands a player's own files over as object URLs, so the core needs no browser types.
- **Theme:** a style sheet that sets every design token, and a function that listens to game events. The screens mark the parts a theme may decorate (`data-part`).

**Events.** The game announces what happens on a typed event bus (mitt): session start, clip start, stop, resume, catch, fix, wrong spot, false alarm, too late, nothing chosen, idle stop, miss, clip end and session end. Rush and Hunt, which show several lines, announce hits, wrong taps, missed lines and level-ups by line number; each line on screen is marked `data-line`. The theme and the screens each listen independently, so neither calls the other. Each typo event carries its kind, difficulty and rule, so results can be logged for tuning.

## Content libraries

A library is a set of tracks to play. The app ships with a sample library for each language and also plays the player's own files. The title screen's language choice picks the libraries shown.

**Sample library.** New players can play at once, with no files and no setup. The setup screen opens with sample cards, and one tap starts a short game. The English samples are public-domain short stories read aloud by LibriVox volunteers, with the text from Project Gutenberg: Saki's "The Open Window" and O. Henry's "The Gift of the Magi". A one-off script (`tools/build_sample.py`) times the known text against the recording with stable-ts, groups the words into lines of at most 42 characters and 6 seconds, trims the spoken LibriVox introduction, and checks the timing by transcribing a sample of lines. The audio (mono MP3, 48 kbps, 7 MB for both) and subtitles are stored in the library package. While a story plays, the screen shows its title card with the subtitles over it.

**Cantonese samples.** Doraemon stories dubbed in Cantonese, with the human-made subtitles of the [CantoCaptions](https://github.com/CantoCaptions/CantoCaptions) project (Creative Commons), played from the project's YouTube uploads. A script splits each two-story video at its title cards and drops the theme song; the subtitles are stored, the video is not.

**Own files.** The player can load a subtitle file (`.srt`, `.vtt` and others, read by the media-captions library, which also handles `.ass`) with an optional audio or video file. A subtitle with no media plays on a timer. They are read in the language chosen on the title screen.

**Later:** remembering the player's files between visits, and pairing many files at once by name.

## Session builder

A session is a run of clips picked at random from a track, each of whole lines within set lengths. The builder asks the typo engine for a typo in each line at the typo rate. A clip that drew fewer than its minimum (three with seven lines or more, else one) gets more.

**Pacing.** Each clip is paced as a whole, by its reading load (see Difficulty). When the load leaves too much room for typos at the level (above the pack's typo range, 1.5 to 3.5 by default), the clip plays faster, up to 1.25 times, pitch kept, where the player can. Otherwise each line read faster than the level leaves room for is followed by a pause, and the rest play on, so low levels pause most. A pause lasts as long as the line needs, from 1 to 3 seconds; a line needing under half a second is left alone.

**Level.** Every session has one level from 1 to 5, stored with its results. Players see levels as fruits: Mango, Persimmon, Lychee, Cherry and Plum, easiest first. The picker gives each a short phrase for its feel ("Taking it easy"), since reading speed shapes a level too. The level's color tints the game.

**Settings.** Setup offers the mode (Rush to start), what to play (a sample or own files), the level, the clips (3, 5 or 10) and the house style. More options holds a seed.

**Speed:** a 10-clip session must be ready within 2 seconds of Start on a CPU slowed four times, in every language, which a browser test checks. The pack loads during setup, and the engine asks the standard only about the edit it picks. The builder is async, so it can move to a worker.

## Modes

Four modes, each a core state machine with its own screen, share the engine, the theme's events and the results.

- **Clips:** the stop-and-edit game described under Editing.
- **Rush:** a stretch of a story plays without stopping, its lines taking turns in two fixed slots, so none moves under the pointer. The player taps a typo, or the gap where a word is missing, before its line leaves. Three lives sit on their own plate: a miss or a wrong tap costs one, its fruit dropping away with a shake and a "−1". The level rises every eight lines, each level-up giving a life back (a "+1") and pacing anew. Each level has three typos or more.
- **Hunt:** a page of seven lines with three to four typos, one a line, against a clock. The narration loops; a click over a line's text edits it at the nearest word; clicking its time plays from there; Space pauses. Fixes and cleared pages earn time; wrong edits cost it. Each page is a level harder. A video shows above the page.
- **Daily climb:** Rush from Mango to Plum on the chosen language's samples, the same for everyone that day: its seed hashes the date (FNV-1a, hand-written), so no server is needed. The first play counts; later ones are practice, kept per language.

**Several typos a line.** From Cherry, a line with a typo may get a second (25%, and 40% at Plum) or a third, at least a whole word apart. The pack's `density` sets the letters each typo needs. The level-up into Cherry is a **difficulty spike**: a banner, a shake, and embers (a hand-written canvas) that drift while the level stays that hard.

**Later:** rank titles for streaks of daily climbs, and history across days.

## Typo engine

The typo engine decides what mistakes to plant. Every typo is one **edit** to the original line: a start, an end, the replacement text, a kind, a difficulty from 1 to 5, a note, and the rule that made it. One shape covers changed, added and dropped text. The original line is kept, so the answer is always known.

For each line, the engine:

1. **Reads** the line with the pack's parser.
2. **Gathers** every edit the pack's rules suggest, trimmed to the characters that actually change. When two rules make the same change, the earlier rule wins. Subtitles record speech, so any change to what was said is a typo, even one that leaves correct grammar, unless the standard counts it as the same writing (colour to color).
3. **Rates** each edit by adding up its difficulty parts (see Difficulty).
4. **Picks** a kind first, so a kind with many suggestions cannot crowd out the rest, then one edit of that kind, favoring difficulties near the level. The game pack's level mix, if it has one, sets each level's share of each kind (see Language packs). An edit the standard counts as the same line is set aside, and the pick is made again.

The **hit zone** is what counts as a correct tap: the new text, or for dropped text the characters either side of the gap. Text added as a copy of the text beside it ("我我", "the the") counts on either copy. In Rush, a word dropped at a line's edge can also be tapped on the nearest word of the line beside it.

**Tuning:** `npm run typos -- <file.srt> --pack english` prints sample typos for any subtitle file. `--explain` shows how each difficulty was worked out, and `--rule` tries one rule.

## Rules

A rule describes one mistake in plain terms, so anyone can add one. Each rule is a small object:

- **where:** the places it applies, such as "each short word".
- **when:** optional extra conditions, such as "never split a dictionary word".
- **change:** what it does there: replace, swap within a set, insert, drop, or a sound-alike.
- **weight:** how often it is chosen.
- **difficulty** (optional): a rating of its own, replacing its kind's (see Difficulty).
- **examples** and **never:** lines it must and must not change, checked by the tests.

A helper kit covers common cases. Rules see each line through a **parser**, which splits it into tagged words, and a **lexicon** of words, readings, tags, frequencies and variant spellings. They compare words through **measures**, check forms against the **standard**, and can use the **corpus**: statistics from the subtitles being played.

**Parsing.** The default parser is the browser's word segmenter; a language can supply its own, given the dictionary. Clauses end at punctuation and line breaks, sentences at `. ! ?`; a language can change either. A language written without spaces sets `wordBreaks`, so the words a player taps, and that hop, come from its segmenter.

**Character variants** only write the same thing another way, such as straight and curly apostrophes. The lexicon treats them as one. A typo keeps its line's style, unless its rule plants the other form (`asWritten`), as house-style typos do.

**Scripts.** A language may be written in scripts other than its dictionary's, such as Simplified Chinese. Rules see the dictionary's script; each typo is converted back with its whole line, and one that disappears there (髮 and 發 are both 发) is dropped. The glue is hand-written, about 40 lines.

The syllable sound search is hand-written: no library takes pack-defined costs.

## Difficulty

Every typo is rated from 1 (obvious) to 5 (subtle) by adding up **parts**: those of its kind (or its rule's own), the pack's `adjust` list, and its reading load. Difficulty belongs to the game pack; the language and standards supply the facts it reads.

A part is a number (the start), a function, or a **factor**: a named reason a typo is easier or harder to spot, with **settings**. A factor **reads** a number from the typo (a distance, a length), then **rates** it with its settings, so tools re-rate typos instantly. The core's factors work in any language:

- **stillAWord**, **muchRarer**: is the result a word, and a much rarer one?
- **looksAlike**, **soundsAlike**: how close it is by sight or sound.
- **wordLength**, **wordEdge**: the word's length; does the typo touch its first or last letter?
- **commonWord**, **familiarForm**: how common the word is in these subtitles; how common the form written is.
- **acrossLineBreak**, **longLine**, **fastLine**: where the typo sits; how long and fast its line is. The reading load replaces the last two.

A pack may add its own with `defineFactor`, each described in one sentence.

**Reading load.** A typo is harder to find when there is more to read, faster. A pack's `reading` turns reading speed (letters a second, with English letters at half in Cantonese, or words for English) into difficulty: nothing at its easy speed, up to 3.5 at its hard one. Each typo adds the load of its line and its neighbours, as they play, so a plain slip in fast speech can rate 5. The engine aims each typo at the level minus that load, so any level can use any kind. Hunt has no load: its clock is the pressure.

**Later:** the play lab's ratings tool joins the app.

## Language packs

A language pack teaches the engine which mistakes are realistic in one language, in three layers:

1. **Language:** the facts. The dictionary (words, frequencies, tags and variant spellings), the parser, and any measures.
2. **Standards:** subtitle house styles, such as American spelling or the CantoCaptions conventions.
3. **Game pack:** the choices: kinds of typo, rules, ratings, each level's mix of kinds, and the measures it needs.

One package may ship all three. Dependencies run one way: game pack, standards, language, core.

**English pack.** The reference pack, worked through in `docs/write-a-language-pack.md`. Kinds:

- **Spelling:** a neighbouring key, swapped, doubled or dropped letters.
- **Sound-alike:** a word that sounds the same (their/there) or is often confused (then/than).
- **Dropped:** a short word left out. **Added:** a short word typed twice.
- **Capitals:** a word's capital dropped (i, monday).

Each kind rates its typos from factors: "bust" for "but" is hard, "bdt" easy. Its dictionary has about 127,000 words from SCOWL, whose size levels stand in for frequency; sounds come from the CMU Pronouncing Dictionary. It ships American and British standards.

**Cantonese pack.** It reads written Cantonese and standard Chinese, Traditional or Simplified, with English mixed in. Words and Jyutping come from words.hk (non-commercial use only) and rime-cantonese, frequencies from the CantoCaptions subtitles; OpenCC converts Simplified lines. Its kinds: same-sound characters (系 for 係), misheard words, lookalikes, dropped and added words, house style and English slips. Ratings were set on the Doraemon subtitles, then eased for learners. Its CantoCaptions standard, built from the project's conventions, prefers Hong Kong forms (説), its word choices (而家, not 宜家), 噉 over 咁 and a character per particle tone (啦, 喇). These slips are right in everyday writing, so they rate hard, most of all familiar forms (咁); Mango's mix leaves them out.

## Measures

A measure says how alike two texts are, from 0 (the same) to 1 (nothing alike). It turns a text into its own form (phonemes, a sound code), worked out once, then compares two forms.

Every measure is optional; the core always supplies two:

- **Spelling:** edit distance, where swapping two neighbours counts as one change. It is hand-written (about 20 lines): `fastest-levenshtein` ignores swaps and miscounts rarer Chinese characters; `damerau-levenshtein` gives up past four differences.
- **Rarity:** from 0 (the commonest word) to 1 (unknown), by rank in the dictionary's frequencies. A longer text averages its words.

A language may replace either or add its own. `editDistance` takes optional costs.

English adds a **sight** measure (lookalike letters, doubles and swaps cost less) and a **sound key** (Double Metaphone plus a vowel count), which reads made-up words.

Cantonese adds a **sound** measure over Jyutping, with syllable confusion costs from cantocaptions-proofread (n and l, tones 3 and 6), and a **sight** measure. Characters look alike when they share a large part (喎 and 禍 share 咼; 啊 holds 阿), from cjk-decomp's table of how characters are built, with parts counted by strokes. Close pairs sharing none (貴 and 責) come from drawing common characters in Chiron Hei HK and comparing their ink. Both are hand-written, since no library does either.

A game pack asks for a measure by id (`cmu-phonemes`) or role (`sound`). Without one, spelling stands in and a warning is logged once.

**Reverse lookups.** `similar(text, { sound: 0, rarity: 0.3 })` finds dictionary words within the distance given for each measure. A measure may offer `near` to list candidates quickly; the search takes them from the first measure with it and checks them with the rest. The core builds two indexes: equal forms, and forms one change away.

## Standards

A standard is a subtitle house style. It decides which forms count as correct, so a change that only swaps one accepted form for another, or corrects a rejected one ("colour" to "color" under American spelling), is never planted, and a fix in any accepted form counts.

The language marks each group of variant spellings by speech:

- **Written-only:** sounds the same, spelled differently. Color and colour, 帶 and 带, and 喇 and 啦 in general Cantonese.
- **Spoken:** an accepted rewrite that sounds different. Toward and towards, learned and learnt, 嚟 and 來.

Data states the class where known; otherwise a pack's build uses a sound measure and the core's `classifySpeech`. Anything unknown is kept apart.

With no standard, written-only forms count as the same, spoken ones as different words, and every script as the same. A standard can:

- **prefer** forms, so others in their group become mistakes; a preferred character works inside every word (説 makes 說 a mistake);
- **accept** spoken variants as the same (toward and towards);
- **distinguish** forms the language counts as one (CantoCaptions gives 啦 and 喇 a tone each);
- add **variants** the dictionary does not group, for `prefer` to choose among (而家 over 宜家);
- accept only some **scripts**: lines in another play converted to the dictionary's;
- **normalize** text it treats as the same.

A game pack can ask for a word's other forms (`formsOf`), to plant those the standard rejects.

**Choosing.** A track may suggest a standard; setup lists the language's standards, plus none, starting on the one marked `byDefault` (CantoCaptions, for Cantonese) until the player chooses.

**Later:** checks that depend on context (架 is the particle 㗎 only at a sentence's end), and no false alarm for fixing a line that already broke the standard.

## Player

The player shows each clip with its own subtitle layer instead of the browser's built-in one. This lets the app change the text and edit it in place. The app asks each player in turn, in the order `plugins.ts` lists them, whether it can play a track. There are three:

- **Media** plays audio and video from a URL, including the player's own files. It uses the browser's own media element without its controls, since the app draws them. A track's clips share one loaded file, so moving to the next clip only seeks.
- **YouTube** plays a video on YouTube through its iframe API. The iframe takes no clicks or keys, and YouTube's own captions stay off. It needs a connection.
- **Timer** plays subtitles with no media. Its time is a clock that starts, stops and seeks like media.

**Show, don't tell.** The play screen is a game, so it uses as little text as possible. Controls are icons with spoken labels. Progress is a row of dots, one per clip. Numbers stay off the play screen.

**Clips.** A clip stops at its end and waits, showing a Next button, before the next one starts. The player can skip the rest of a clip at any time, or quit to the results.

**Lines.** The player can jump to the previous or next line. A typo counts as missed once playback has passed its line by a second.

**Speed.** A player may offer `setRate`, to play faster for Pacing; all three do, keeping the pitch. A paced clip pauses after its fast lines while the line stays on screen.

**Later:** audio-track choice for videos with several tracks, automatic advance, and fullscreen and landscape layouts.

## Editing

Editing happens in the subtitle line itself. Space, the Stop button or tapping the subtitle pauses playback, and the line becomes editable. A tapped character is selected for editing, but the player can change any other characters too.

The player finishes with Enter or ✓, or simply moves on: resuming, jumping to another line, skipping or ending with a changed line confirms it. Only then does the app judge the edit.

- A change that touches the typo is a **catch**. One that restores the original line, in any form the standard accepts, is also a **correct fix**.
- Selecting the typo without typing anything also counts as a catch.
- Changing a correct part of the line is a **wrong spot**, and changing a correct line is a **false alarm**.

After a catch, a false alarm or a typo found too late, play carries on by itself. After a wrong spot the line stays open for another try. Enter on an untouched line simply plays on.

**Keys.** Space stops and plays (while not typing), Enter confirms, Esc undoes the edits so far and then plays on, and the up and down arrows move between lines. Enter is ignored while an input method is still composing. The line is a plain-text editable element, so every keyboard and input method works.

**Later:** on-screen keyboards supplied by language packs.

## Stats

There are no points, because point values were arbitrary and meant nothing to players. Each session records simple counts and times instead.

- **Caught** and **missed** typos, and the **percent caught** (caught ÷ typos that played).
- **Time spent** playing (stopped time included, loading and waiting between clips left out), and **time per character**: time spent ÷ characters in the lines that played.
- **Wrong spots**, **false alarms**, **stops with no edit** and **correct fixes**, shown in less detail.

**Time per line.** Time spent is split among the lines. Each line gets the time while it is on screen or stopped on, plus any gap after it, so the parts add up to the total.

A **rare find** is a catch at least one level harder than the session's level (4.8 or more at Plum).

Every event is logged with its typo's kind, difficulty, rule and the reaction time. These logs are how difficulty ratings will be tuned.

**Later:** session history on the device (IndexedDB), to show progress over time.

## Results

Every mode ends on the same results screen. It leads with the headline in the level's color: the percent caught, the level reached, or the pages cleared. A few counts follow (caught, false alarms, time, time per character).

**The typos.** A row of juice splotches per clip (Clips) or per level (Rush, Hunt), one per typo in the order played: full of the level's color when caught, half full when found but not fixed, a dry dashed outline when missed. Each splotch's shape comes from its place in the order, so it looks the same everywhere. Under them, one card per typo, in the same order, shows the line as it should read with the typo's words marked; opened up, it shows the line as the player saw it above that. A splotch and its card light each other up under the pointer, and choosing one selects both and scrolls the card into view. The cards scroll inside their own box. Details, on request, add each typo's kind, change, rating and what the player typed.

**Share.** A small image: the mode, the headline on a big splotch, the title and counts, the rows of splotches, the mistakes and the app's address. Phones share it through the share sheet; elsewhere it is copied, or saved when copying is blocked. It is drawn on a canvas in the theme's light colors and fonts, by hand: the browser's canvas does it all, and emoji squares look different in every app. **Copy as text** gives the same rows as plain marks (● caught, ◐ found, ○ missed); the text is also the image's description.

Clips also shows wrong spots, stops with no edit and correct fixes under Details, with the seed and **Export JSON** for the full log.

## Look and feel

Typo Hero should feel like a game, not a website: uncluttered screens, one main action, large type. Everything pressable rises under the pointer and sinks like a key.

**Title screen.** The title plays its own typo: "Tyop" swaps its letters. A language choice below it (when several have samples) sets `data-language` on the page. The backdrop's dots drift slowly; tapping a fruit plays a soft note and, for a while, tints the page in its color and speeds the dots up. Play goes to setup; Daily climb starts today's climb.

**Themes.** A theme sets design tokens (colors, fonts, shape, depth, motion), decorates the parts screens mark (`data-part`), and plays feedback for game events.

**Plain** is the first theme, with warm fruit colors, Bricolage Grotesque for titles, Atkinson Hyperlegible Next for text and Chiron Hei HK, as CantoCaptions recommends, for Chinese (a subset with every character the game can show). Subtitles are bold, on a dark plate over a stage lit by the level's fruit. A catch splats juice on the typo's words, which hop; fixed words keep their splotch while the line shows. Mistakes are cold slate, never fruit: a scribble, a head-shake, a grey sag. `#/gallery` shows every control and effect.

**Sound.** The theme makes short sounds with Web Audio, with no files: a pop for a catch (climbing with a streak), a buzz for a mistake, a falling note for a miss, an arpeggio for a level-up, a rumble for a spike, a chime for a clear page, a soft note for a title fruit. A speaker button turns sound off (`data-sound="off"`).

**Motion.** Feedback never blocks input and ends within 400 ms (a splash fades within a second). Reduced motion keeps the colors and drops the movement.

**Later:** an **Ink** theme with brush strokes.

## Phones, offline and accessibility

The game must be fully playable on a phone, and every browser test also runs on an emulated Android phone.

**Layout.** Screens are designed for a phone in portrait first. The media spans the width, progress sits above it, and a thumb-sized control bar (Previous line, Stop or Play, Next line, Confirm) sits below it. While editing, the subtitle stays visible above the keyboard.

**Touch.** Tapping the subtitle stops play and selects that character. Tapping the media stops or resumes it. Hints about keys are hidden on devices without a keyboard.

**Offline.** The app is a progressive web app (vite-plugin-pwa), so it installs on a home screen and plays with no connection. The first visit saves the app, pack data and sample subtitles. Sample audio is large, so it is saved once a game with it ends; YouTube videos cannot be saved, so those samples need a connection. The Chinese font (2 MB) is saved when first used; the app loads fonts before a game starts, so no character shows in a stand-in font. The player's own files are never saved: they are opened from the device each time.

Saving audio is hand-written, because a media element asks for pieces of a file, and a piece cannot be saved as the whole. The app fetches the whole file once; later plays cut pieces from that copy.

**Updates.** A new version downloads in the background; the title screen then offers an Update button, so no game is reloaded halfway.

**Accessibility.** Text contrast is at least 4.5:1, every control has a label and a visible focus ring, feedback is announced to screen readers, and keyboard-only play works. An automated check (axe) runs in the browser tests.

**Later:** landscape and fullscreen layouts, swipes to jump lines, and testing on iPhone.

## App text and settings

App text is kept apart from language packs. Language packs describe the subtitles' language; app text is the app's own buttons and messages.

**App text.** Every message lives in a catalog (Paraglide), not in the code, so the app can be translated later without hunting for strings. The core returns data, never sentences, so a typo's change ("their → there") is worded by the app. The first release ships English only.

**Subtitle language.** Subtitles, and lines quoted on the results screen, carry the pack's language code (`lang`), so the browser picks fonts and glyph shapes that suit the script, such as Hong Kong forms for Cantonese.

**Settings.** Choices such as the language, the mode, the level and the number of clips are remembered on the device in local storage. The stored settings carry a version number, so a later release can update old settings instead of losing them.

## Quality

Every change goes through a pull request, and CI must pass before it merges. CI runs:

- type checks, lint and formatting, and the module-boundary check;
- unit tests, including every rule's examples in every pack; the players' and themes' tests run in a real browser (Vitest browser mode), because playback and animation cannot be faked faithfully;
- browser tests on a desktop browser and an emulated Android phone, with the accessibility check and a game played offline;
- the session-building speed budget, on a CPU slowed four times.

Main deploys to GitHub Pages once its checks pass, publishing the same build the browser tests used. The app uses relative paths, so it runs from any folder.

Hand-written code is kept for things no well-tested library does. When code is hand-written, this document says why.
