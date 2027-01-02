# Design

This is the single outline of Typo Hero. Update it before changing how the app behaves, and keep each section to 300 words or fewer.

**Where things stand.** The first release is live at [rookes.github.io/typo-hero](https://rookes.github.io/typo-hero/): English, two sample stories, the player's own files, and offline play. Six modes are built (see Modes). Cantonese, the real test of the language interfaces, is in the app too: its pack, the CantoCaptions standard, and samples played from YouTube. So is Bulgarian, the first language in Cyrillic. Sections marked **Later** describe planned work. The earlier prototype ([snap-sub-trainer](https://github.com/rookes/snap-sub-trainer)) tested the game itself; its lessons are written in here.

## Overview

Typo Hero turns subtitle proofreading into a game. It plays clips with their subtitles and quietly plants realistic typos in some lines, and the player finds them. The main game, Proof, is about care: mark every wrong character, then lock it in. The others are about speed.

The app is open and moddable. The core knows nothing about any one language or any one source of videos. Everything specific lives in a plug-in:

- a **language pack** knows which mistakes are realistic in one language;
- a **content library** supplies clips and subtitles;
- a **player** plays one kind of media;
- a **theme** decides how the game looks and sounds.

The app is a static web app with no server. Everything runs on the player's device, and their own files never leave it. It installs on phones and works offline.

## Architecture

The code is one repository of small packages, and the dependencies flow one way.

- `packages/core` holds the logic: subtitles, typo rules, sessions, the rules of play, judging and stats. It uses no browser or Node features.
- `packages/pack-*`, `library-*`, `player-*` and `theme-*` are plug-ins. Each depends only on the core.
- `packages/ui` holds the screens any app needs: playing each mode, the trial, the results, and all the app text. It uses only the core.
- `apps/web` is the app: the title, setup and settings screens, and offline play. It is the only place plug-ins meet: `apps/web/src/plugins.ts` lists them, and the app hands them to the shared screens as it starts.

**Other apps** can use the same screens with plug-ins of their own. An app may also decide where a report goes and what the player is told of it, how results are shared, and the address a shared image shows. It may let a player leave a game and carry on later: the same moves made again on the same game bring it back, with the points and the bonuses that were left.

A check (dependency-cruiser) runs on every change and fails if the core uses a plug-in, if a plug-in uses another or the screens, or if any package uses the app. Inside a language pack, the check also keeps its three layers in order (see Language packs).

Plug-ins are added when the app is built, not downloaded at run time, which would raise security questions. Every plug-in states its interface version (`apiVersion`), and a mismatch is refused.

The tools are TypeScript, Svelte 5 for the screens, Vite to build, Vitest for unit tests and Playwright for browser tests.

**The game** lives in the core with no screen attached. The screens call it with the media's time on every frame and with each thing the player does; it decides what that means and announces events. The frame loop and the editable subtitle line are plain TypeScript, for exact control of timing and the cursor.

## Plug-in interfaces

The interfaces live in `packages/core/src/api/`, and each is documented where it is defined. A guide in `docs/` walks through each one.

- **Language pack**, in three layers: a **Language** (dictionary, parser and measures), any number of **Standards** (house styles), and a **GamePack** (kinds of typo, rules and ratings). See Language packs.
- **ContentLibrary:** a name, a language, credits, and a list of tracks. A track has a title, its media, its subtitle text and, if it has them, its scenes and the names in it.
- **Player:** loads one kind of media, then plays, pauses, seeks and reports the time. The app hands a player's own files over as object URLs, so the core needs no browser types.
- **Settings a tool can show:** `packSettings` describes every plain number in a pack (`reading`, `density`, `segments`, `material`), with its default and range. A number added to one of these without a description fails the type check.
- **Theme:** a style sheet that sets every design token, and a function that listens to game events. The screens mark the parts a theme may decorate (`data-part`).

**Events.** The game announces what happens on a typed event bus (mitt): session start, clip start, stop, resume, catch, fix, wrong spot, false alarm, too late, nothing chosen, idle stop, miss, clip end and session end. Rush and Hunt, which show several lines, announce hits, wrong taps and missed lines by line number, and Rush each new stage. Proof announces each mark, and the answer once it is judged. Each line on screen is marked `data-line`. The theme and the screens each listen independently, so neither calls the other. Each typo event carries its kind, difficulty and rule, so results can be logged for tuning.

## Content libraries

A library is a set of tracks to play. The app ships with samples for each language and also plays the player's own files. The title screen's language choice picks the libraries shown.

**Sample library.** The English samples are public-domain short stories read aloud by LibriVox volunteers, with the text from Project Gutenberg: Saki's "The Open Window" and O. Henry's "The Gift of the Magi". A script (`tools/build_sample.py`) times the text against the recording with stable-ts, groups the words into lines and checks a sample by transcribing it. The audio (7 MB) and subtitles are stored. A story's title card shows behind its subtitles.

**Cantonese samples.** Doraemon stories dubbed in Cantonese, with the human-made subtitles of the [CantoCaptions](https://github.com/notHulK11/CantoCaptions) project (Creative Commons), played from the project's YouTube uploads. A script splits each video at its title cards; only the subtitles are stored.

**Bulgarian samples.** Openly licensed, with subtitles written by people: three in Bulgarian, by the studio NO BLINK, then five in English, from Wikimedia Commons. NO BLINK's play from YouTube; small copies of the others (27 MB) are stored, so they have no ads. A script drops what nobody says and corrects mistakes. NO BLINK's transcripts give only start times, in whole seconds, so the script works out the ends.

**Tracks made of scenes.** One track may be cut from several shows. It lists its **scenes**: where each starts, and its own title. Clips, pages and runs stay inside scenes long enough for them, and the screens and reports name its show.

**Own files.** The player can load subtitles (`.srt`, `.vtt` and others, read by the media-captions library) with an optional audio or video file. Without media, subtitles play on a timer. They are read in the title screen's language.

**Later:** remembering the player's files, and pairing many by name.

## Session builder

A session is a run of clips picked at random from a track, each of whole lines within set lengths. The builder asks the typo engine for a typo in each line at the typo rate. A clip that drew fewer than its minimum (three with seven lines or more, else one) gets more.

**Pacing.** A line's pause follows the player's difficulty. At Normal, a line that goes by faster than their reading speed gets the time it is short of, from 1 to 6 seconds; one short of under half a second is left alone. At Easy a pause lasts until the player goes on. Pacing never changes which typos are planted. Media runs on a little after it is told to pause, so each pause is measured and the next asked for that much sooner; meanwhile the line stays on screen. During the pause it goes back to 0.2 seconds before the next line, so no line starts midway. In Rush it also plays 0.2 seconds past a line, where there is room.

**Settings.** Setup offers the mode (Proof to start), what to play (a sample, with its credits, or own files, each with its clip rating), the difficulty, Normal's reading speed, the clips (3, 5 or 10) and the house style. More options holds a seed.

**Speed:** a 10-clip session must be ready within 2 seconds of Start on a CPU slowed four times, in every language, which a browser test checks. The pack loads during setup, which also tries its rules on a few of their own examples (`warmUp`), as rules build some lists on first use. The engine asks the standard only about the edit it picks. The builder is async, so it can move to a worker.

## Modes

Each mode is a core state machine with its own screen.

- **Clips:** the stop-and-edit game described under Editing.
- **Proof:** mark everything that is wrong, with no hurry (see Proof).
- **Rush:** five stages of a story play in order, and nobody can fail. The player taps a typo, or the gap where a word is missing, before its line leaves. A miss or a wrong tap ends the streak. Each stage is harder than the last and has a fruit's color, easiest to hardest (see Fruit).
- **Hunt:** a page of seven lines with three to four typos, one a line, against a clock. The narration loops; a click on a line edits it, and on its time plays from there. Fixes earn time; wrong edits cost it.
- **Daily climb:** a longer Proof (scenes of 24 lines and 16, or all of a track cut to size) on the chosen language's samples, the same for everyone: its seed hashes the date (FNV-1a, hand-written). Each language's first play counts; later ones are practice.
- **Trial:** a short Rush that suggests a difficulty.
- **Last Word:** name the particles that end a line, by ear.

**Scenes.** Jumps are jarring, so a run has at most two scenes; in Rush, three stages, then the frenzy. A scene is lines in a row, with no silence over five seconds and few lines too short for a typo, or as near as the story allows. At its end Rush waits on a **Next scene** button.

**Several typos a line.** In the last two stages of a Rush, a line with a typo may get a second or a third, a whole word apart. The first opens with a **frenzy**: a shake and drifting embers (a hand-written canvas).

**Later:** rank titles for streaks of daily climbs, and history across days.

## Proof

A few lines play and stop. The player marks **every wrong character**, and locks in.

**Segments.** Twelve lines make about three, each with several typos. A short line alone plays by.

**One gesture marks everything.** A tap marks a character, or the gap between two, and a second clears it. A space and its sides are one gap. Dragging marks a stretch, and a lens shows what a finger is on.

**Hearing it again.** Replaying it all, or one line, gives up the ear.

**Looking a word up.** With a glossary, a magnifying glass shows how a word reads and what it means. The first gives up the eye. After locking in it is free.

**Names,** lightly tinted, are not checked: a mark on one is hollow and counts for nothing.

**Judging** goes by words in languages written with spaces, else by characters. Where several answers explain a typo ("the the"), any counts: 早上 for 朝早 is two wrong characters, or a gap before 早 and an extra 上.

**Score.** Every segment is worth 100, shared between its typos, or in Chinese its wrong characters. One marked in part earns half. A miss costs half a share and a mistake 0.35, or enough that marking everything earns nothing. Mistakes that touch a typo are forgiven. Hearing it once (the ear) and looking nothing up (the eye) each earn a fifth more, and a perfect segment ×1.4, which makes 200 at most. Time earns nothing.

**A fruit is a whole segment.** Harder lines get subtler typos, so games have several fruits.

A perfect one is the player's to keep (see Fruit).

**The reveal** puts the text right: right characters pop in, and wrong ones shrink away above, in gray. Mistakes get a scribble, missed typos a dashed outline. A flag then reports lines.

## Last Word

Last Word trains the ear for sentence-final particles, with no typos, clock or difficulty. It needs a standard with a particle chart (see Standards).

**A line.** Up to three lines lead up to it, and play stops where it ends, with a blank for each ending. The player can replay it, slow it, reach further back, or press any line to hear it from there. The same line, the picture or a button stops it. A track cut to size plays its scenes through.

**Endings.** An ending is the particles that close a clause: perhaps several (㗎喇). A clause of only particles (啊！) has none. Spellings that sound the same (㗎呢 and 嘅呢) are one. When last, 喇 and 嘞 sound the same, as 嗄 and 啊吓 mean the same: either is right and turns into the one said. The chart can say one counts only in questions, or never after some words: 做咩 ends in a noun.

**Answering.** Typing a reading lists the matches, commonest first: `laa` gives every tone, `laa3` gives 喇, and `gaalaa` gives 㗎喇, 㗎啦. A chart does it by tapping. Each wrong guess, of three, gives clues.

**On a phone** the game docks its own keyboard, so the line stays in view, with only the keys that lead somewhere. A key swaps it for the chart.

**A round** is ten lines of one story, in story order. Each is chosen by its particle, favoring those never named or missed last time, and no ending comes up a third time while others remain. A track made of scenes gives the last ending of each first, and a track can name the lines to ask.

**The final particle daily** is one round a day, picked by the date.

**The chart** is the collection: a sign lights once its particle is named on a first guess. The results show the mix-ups.

## Neon

Last Word is a street at night, and each particle a neon sign. Particles have no difficulty, so they wear no fruit's color: **a sign's color is its tone**, over a tube bent to the way the tone's pitch moves.

- **Nothing gives the answer away.** A blank is dark. Color shows only on what the player typed, and on lines already finished.
- **A clue lights the half that was right:** the character for the syllable, the tube for the tone.
- **Named at once, a sign lights** character by character, with a glow. Named later it is dim; missed, it stays dark. The finished lines hang along the top, each as its last particle alone, so all ten fit a phone.
- **The page takes the color** of the sign lit last, as it takes a fruit's in the other modes. It is night whatever the device's scheme.
- **The share image's colors mean nothing,** since everyone's daily has the same answers.

**The way in.** Night is far from the rest of the app, so the player travels there. A button that leads there is a gate: under the pointer dusk falls on the page and the button lights as a sign. Pressing it walks the player down a street, between passing signs, to one with the mode's name, which opens on the game. It takes under three seconds, a tap or key skips it, and the video loads meanwhile. Leaving is a short dawn. With reduced motion both are fades.

**Sound.** Picking a particle hums the way its tone moves. Right answers are a quiet note or two of struck glass, never climbing with a streak, a wrong one a dull knock. The way in and the end of a round are fuller chords.

## Typo engine

The typo engine decides what mistakes to plant. Every typo is one **edit** to the original line: a start, an end, the replacement text, a kind, a difficulty from 1 to 5, a note, and the rule that made it.

For each line, the engine:

1. **Reads** the line with the pack's parser.
2. **Gathers** every edit the pack's rules suggest, trimmed to the characters that actually change. Subtitles record speech, so any change to what was said is a typo, even one that leaves correct grammar.
3. **Rates** each edit by adding up its difficulty parts (see Typo ratings).
4. **Picks** a kind first, so a kind with many suggestions cannot crowd out the rest, then one edit of that kind, favoring ratings near the one the stage aims at. The game pack's level mix, if it has one, sets the share of each kind at that rating. An edit the standard counts as the same line is set aside, and the pick is made again.

**Names** have no one right spelling, so a track may list its own, and nothing in one is changed. In a language written without spaces, each is read as one word. Proof shows them (see Proof).

**Particles** that end a clause are left alone too, where the standard has a chart of them: no typo changes one, adds one or takes one away. They are hard enough to have a mode of their own, Last Word.

**Variety.** A run remembers its last 40 typos. It repeats a change only when nothing else is left, seldom changes a word twice, and favors kinds that have had less than their share.

The **hit zone** is what counts as a correct tap: the new text, or for dropped text the characters either side of the gap. Text added as a copy of the text beside it ("我我", "the the") counts on either copy. In Rush, a word dropped at a line's edge also counts on the nearest word of the line beside it.

**Tuning:** `npm run typos -- <file.srt> --pack english` prints sample typos for any subtitle file. `--explain` shows how each was rated, and `--rule` tries one rule.

## Rules

A rule describes one mistake in plain terms, so anyone can add one. Each has:

- **where:** the places it applies.
- **when:** optional extra conditions, such as "never split a dictionary word".
- **change:** what it does there: replace, swap within a set, insert, drop, or a sound-alike.
- **weight:** how often it is chosen.
- **difficulty** (optional): a rating of its own, not its kind's.
- **upToLevel** (optional): the hardest fruit its typos are planted in, however they are rated, for all of them or only some.
- **examples** and **never:** lines it must and must not change, checked by the tests.

A helper kit covers common cases. Rules see each line through a **parser**, which splits it into tagged words, and a **lexicon** of words, readings, tags, frequencies, variant spellings, misspellings people really make, and how words are used. They compare words through **measures**, check forms against the **standard**, and can use the **corpus**: statistics from the subtitles being played.

**Parsing.** The default parser is the browser's word segmenter; a language can supply its own, given the dictionary. Clauses end at punctuation and line breaks, sentences at `. ! ?`; a language can change either. A language written without spaces sets `wordBreaks`, so the words a player taps come from its segmenter. Commas are tied to words by hand.

**Character variants**, such as straight and curly apostrophes, are one to the lexicon. A typo keeps its line's style, unless its rule plants the other form (`asWritten`) or the standard tells the two apart (嘅 and 𠸏). How words are used is counted for each form on its own, so that an added word is spelled as people write it there.

**Scripts.** A language may be written in scripts other than its dictionary's, such as Simplified Chinese. Rules see the dictionary's script; each typo is converted back with its whole line, and one that disappears there (髮 and 發 are both 发) is dropped.

The syllable sound search is hand-written: no library takes pack-defined costs.

## How naturally a line reads

Most slips of words are only worth planting where the line still makes sense, so one test decides, with no lists of words that may be dropped or swapped. A pack may count how often its language's words stand side by side, or at the start or end of a phrase. `R.reads` scores a change by the weakest link between the new words and their neighbors, from 0 (nobody says it) to 1, where 0.5 is chance. A pair seldom counted is judged by words used alike: 佢哋 goes where 我哋 does. A line that read oddly before the change is compared with itself. The same score makes a typo harder to spot the better it reads. How much the words used alike count was chosen on shows left out of the counts.

**Two typos in a line.** An added word `keeps` the one it goes with: beside an added 陽, 太 stays. In Proof, two never share a word, nor stand in words written together, such as 垃圾 and 股, unless each is one character: two slips in one word only show each other up.

## Difficulty

Three things can be hard, and each has one owner.

|                       | What it says                                | Where it lives                                                 |
| --------------------- | ------------------------------------------- | -------------------------------------------------------------- |
| **Typo rating**       | how hard one typo is to spot, as a fruit    | the game pack (see Typo ratings)                               |
| **Clip rating**       | how hard a clip is to read, before any typo | worked out in the core from its subtitles                      |
| **Player difficulty** | what this player asked for                  | data in the core; its names and the player's choice in the app |

**Clip rating.** From 1 to 5, never set by hand, so it works for own files. It is 1 plus the mean reading load at normal speed, up to 1.5 for **variety** (different words in every hundred) and up to 0.75 for **rare words**. A pack's `material` tunes these. Peppa Pig rates about 2.4.

**Player difficulty.** Proof and both dailies have none. The rest offer three choices, set apart by what follows each line:

- **Easy** holds it until the player goes on, with a prompt.
- **Normal** pauses by itself after a line too fast for the player's **reading speed**.
- **Hard** plays in real time, with no pauses.

No game plays faster than speech. The typos are nearly the same at each. A difficulty is data: its `pace` (`"wait"`, `"realtime"` or a reading speed) and its **stages**, each with the typo rating to aim at and how crowded its lines are.

**Reading speed** is Normal's own setting, in steps, shown in the language's units. It is a place on the pack's scale: 0 its easy speed, 1 its hard one. In Hunt, difficulty changes only the typos.

**The trial.** The first game that needs a difficulty offers a short Rush, a section per difficulty, easiest first. It suggests the hardest passed (60% of typos caught, less wrong taps) along with every easier one.

## Typo ratings

Every typo is rated from 1 (obvious) to 5 (subtle) by adding up **parts**: its kind's (or its rule's own) and the pack's `adjust` list, then its reading. Players see a rating as a fruit (see Fruit). A Rush's stages and Proof's segments are fruits too; the player's difficulty never is.

A part is a number (the start), a function, or a **factor**: a named reason a typo is easier or harder to spot. It **reads** a number from the typo (a distance, a length), then **rates** it by its **settings**. The core's work in any language:

- **stillAWord**, **muchRarer**: is the result a word, and a much rarer one?
- **looksAlike**, **soundsAlike**: how close is it?
- **wordLength**, **wordEdge**: how long is the word; is its first or last letter wrong?
- **commonWord**, **familiarForm**, **rarerText**: how common the word and the form written are; is the new text rarer than the old?
- **everydayWord**: is the right word one that everyone knows by sight?
- **lineStart**, **lineEnd**: is it at an edge of the line, where eyes rest?
- **phraseStart**, **shortPhrase**: does it come right after punctuation, or with hardly anything around it?
- **readsNaturally**: how well does the line still read (see How naturally a line reads)?
- **biggerChange**: does the change cover more than one character?
- **acrossLineBreak**, **longLine**, **fastLine**: what is its line like?

## A pack's own factors

A pack may add its own with `defineFactor`. A factor's `formula` writes it out for the lab to show; a test checks it.

**Cantonese rates every kind by the same facts.** People compared 169 typos in pairs, and these explain most of their answers, whatever the kind:

- **everydayCharacter**: everyone knows a common character by sight, so a slip in it is plain. 瞓 is known to all, though 瞓咗 is no common word. A character that readers know only from one word, such as 垃, is not common when it stands alone.
- **characterLooksAlike** and **characterSoundsAlike** compare the characters alone, however long their word. Looks count for more.
- **wholeWord**: one character put in or left out changes the count that a reader hears, so it is easier to spot, and two or more hardly ever pass.
- **lineLength**: the more there is to read, the longer a typo takes to find.

English borrowed from the line and a word said twice have a start of their own, as the comparisons had none.

**Tests compare typos, and never hold one to a number.** `comparisons.ts` lists pairs, the harder first: a few that must always hold, and the rest, of which three in four must.

## Several kinds, and reading

**One typo, several kinds.** Rules of two kinds may make the same typo: 系 for 係 is a slip by sound and a Simplified form, and 賣 for 買 looks and sounds right. It keeps its first kind. With a pack's `severalKinds`, it takes the hardest of the kinds' ratings, and that much more for each further kind. A rule with a rating of its own keeps it, and gains only the extra. No pack here sets it now: for Cantonese, one list of facts counts both the sound and the look.

**Reading** makes up most of a rating, except in Proof. The typo's own rating counts for two fifths (up to 1.6 above 1). Added to it are the **reading load**, from nothing at the pack's easy speed to 3.5 at its hard one, and the clip's **reading level**: half of what variety and rare words add to its clip rating. Speeds are taken at normal speed, so a typo's fruit is the same for every player. Proof and Hunt use the typo's own rating. A pack's `reading` tunes all of this.

**Later:** ratings that follow a set distribution, and how likely a person is to make each typo: see [docs/rating-plan.md](docs/rating-plan.md).

## Fruit

Players see the five levels of difficulty as five fruits. **The two hardest are larger**, so they stand out, and the first three are about the same size. Colors only have to be far apart, so they come in any order. Where all five show, they stand easiest first.

**A pack picks its fruits** (`fruits`), ones known where its language is spoken, which grow dearer, roughly, and end with large ones:

|           | 1       | 2      | 3          | 4      | 5          |
| --------- | ------- | ------ | ---------- | ------ | ---------- |
| Default   | Cherry  | Plum   | Lemon      | Orange | Watermelon |
| Cantonese | Kumquat | Lychee | Mangosteen | Mango  | Durian     |

The screens hold a drawing of every fruit, and a theme a color for each. The app points the page's level colors at the five in use (`useFruits`).

**The drawings** (`fruit-art.ts`) share one style, which [docs/draw-a-fruit.md](docs/draw-a-fruit.md) sets out: a thick outline that swells in the shade, one light from the upper left, and a shadow on every fruit. Paints are mixed from the theme's color. A mangosteen's skin is far darker than its color on the page, which has to carry dark text.

**Collecting.** A perfect segment of Proof gives the player its fruit, however often they listened or looked words up. A daily's practice gives none, since its answers are known. Only a game that reaches its results counts.

**Gaining one is the best moment in the game,** so it may take two seconds. Juice sprays from the segment's typos as fine specks and swirls into the middle of the screen, where the fruit bursts out, then shrinks into its place in the row at the top. It takes no taps and holds nothing up: going on only makes it hurry. Collected fruits sway there on a glowing disc. With reduced motion the fruit is just there.

**Counts** are kept for each language, on the device (`loadFruit`), or wherever another app likes: it hands `proofReport` what the player had. The results show them all, with what is new, and the title screen shows one when its fruit is pointed at or tapped.

## Lab

The lab (`apps/lab`) is a workbench for people building a language or game pack, published at `/lab/`. It is not for players: the game never links to it, and it shows formulas and names as in code.

It uses the game's own plug-ins and the real engine, and names nothing in any pack. Kinds, rules, factors and measures come from the pack, and the other settings from the core's `packSettings`, so changing a pack needs no change here. Its tests take exact numbers from a small made-up pack, and check real packs only for what holds under any tuning.

- **Typo** takes a line, and the same line with a typo. Every kind rates it, step by step. It names the rules that make it, and every measure's distance.
- **Lines** counts every typo some lines can get, by kind and level, with the chance that one lands there (`pickChances`), variety aside. Bars are one color, since some fruit colors are too alike.
- **Story** shows a file's own rating, how its typos' ratings spread against the pack's own, and sample games.
- **Play** runs the game's own screens on the settings.
- **Spot test** times a person on typos of every level, to set beside the ratings.
- **Settings** change every rating (a factor can be made from any measure), the kind mix and the pack's other numbers. They are kept on the device, apart from the game's, and copied out as JSON or code.

**How it works.** What a factor reads does not depend on settings, so the lab reads each typo once, then adds its parts up again as settings change. Tests check that this matches the engine exactly.

Its text is in its components, since it will not be translated.

**Later:** picking CantoCaptions subtitles.

## Segment ratings

A segment of Proof is rated from 1 to 5, and that is its fruit. No clock hurries the player, so its **typos** are most of it: their mean rating adds up to 3.5. Of typos side by side, with at most one character between them, the hardest counts half a fruit more, since each hides the others.

What is said adds the rest:

- **Speed**, up to 1.4, and in full only where there is much text, since a few quick words can be held in mind: the text over the time in which someone is **speaking**. Silences do not count, nor the 0.2 seconds a subtitle lingers before one. Ordinary speech adds nothing.
- **Talking at once**, up to 1: the share of the text said while someone else speaks, whether in one subtitle, with a dash for each voice, or in two that overlap. Such lines are fast as well, so nothing else is about two fruits harder.
- **Length**, up to 0.7: how much text there is to check. Cantonese takes 0.5, as the length of a line counts in its typos too.
- **Rare words**, up to 0.5.
- **Hearing**, up to 0.8, where a track says how hard its speech is to make out (`hardToHear`). Such lines take longer, so segments there are also up to a fifth shorter, with up to a fifth fewer typos for their length.

**Names** count a fifth as much as other text in all of these, once a line says where they are: the player reads past them, as nothing in one is ever wrong.

**Hard lines are never made easy.** Harder lines get subtler typos, and a segment aims for at least one and a half times what reading its lines adds. Plain typos in hard lines only look out of place, so a climb of hard lines may hold no fruit of the easiest kind.

A pack's `segments` tunes every one of these numbers. Cantonese asks for subtler typos than the default at every fruit, and rates them to match, so the fruit is as varied but takes more care.

**A chorus** is one line. Where several voices say the same thing ("-Hooray!" twice), it is written once as the subtitles are read, so it is no harder to read, and a typo in it is one typo.

## Language packs

A language pack teaches the engine which mistakes are realistic in one language, in three layers:

1. **Language:** the facts: the dictionary, the parser and any measures.
2. **Standards:** subtitle house styles, such as American spelling or the CantoCaptions conventions.
3. **Game pack:** the choices: kinds of typo, rules, ratings and the mix of kinds at each rating.

**English pack.** The reference pack (see `docs/write-a-language-pack.md`). Kinds:

- **Spelling:** a neighbouring key, swapped, doubled or dropped letters.
- **Sound-alike:** a word that sounds the same (their/there) or is often confused (then/than).
- **Dropped:** a short word left out. **Added:** a short word typed twice.
- **Capitals:** a word's capital dropped (i, monday).

Its 127,000 words are from SCOWL, whose size levels stand in for frequency; sounds are CMU's. It has American and British standards.

**Cantonese pack.** It reads written Cantonese and standard Chinese, in either script, with English mixed in. Words and Jyutping come from words.hk (non-commercial use only) and rime-cantonese; OpenCC converts Simplified. Frequencies are counted in CantoCaptions subtitles. For looking words up, it has words.hk's English meanings, and to-jyutping reads each word by its whole line. Its kinds: same-sound characters (係 as 系), mishearings, lookalikes, dropped words, English slips, and:

- **Added words:** any short word where it would naturally fall (嘅, 都, 返), likelier the more often people say it there and harder to spot the better the line reads. Words are dropped by the same test.
- **Simplified characters:** 来 for 來, the harder the more alike they look. Most stand out in a Traditional line, so they start low.
- **Careless slips:** a common word as another used in the same places (就 as 都), a longer or shorter one (我哋 as 我), a wrong digit (三十二 as 三十四), or a meaning turned round (有 as 冇, 唔 added or left out). Only the ear can tell.
- **Written Chinese:** the formal word for the one spoken (一齊 as 一起).
- **Standardization:** a form the standard rejects (噉 as 咁).

Every level holds every kind. Far rarer characters (禁 for 噉) are never planted. The CantoCaptions standard prefers 而家 over 宜家, and 噉 over 咁. Characters that map one to one (揾, 搵) may be either.

## Bulgarian pack

The Bulgarian pack was the first in another alphabet. Its mistakes are the ones Bulgarians make most: the language is spelled almost as it sounds, except where unstressed vowels blur and final consonants harden.

**Data.** Words come from the Hunspell dictionary (bgOffice), kept when OpenSubtitles has them five times or more. FrequencyWords has the counts, which also show real misspellings: незнам 6,958 times. Stress and meanings are Wiktionary's. Each source has a file of its own, since their licenses differ.

**Kinds:**

- **Grammar slips:** the full article for the short one and back (учителят, учителя), в for във, с for със, кой for кого, и for ѝ, and правиме for правим.
- **Sound-alikes:** unstressed vowels, voiced and voiceless pairs (град, грат), single and double letters, words often confused, and misspellings people really make.
- **Joined and split words:** незнам, по добре.
- **Commas:** left out before че, който and но, or added inside въпреки че.
- **Capital letters:** a name's dropped, or a day given one.
- **House style:** a form the standard does not use.
- **Spelling slips, dropped and repeated words:** as in English, with keys from both Bulgarian layouts.

**Article.** Which form is right depends on whether the word is the subject, which the pack cannot tell. It takes the line as correct, so any swap is a mistake. The short form is left alone after a number, where it is a count (два стола). The dictionary says which words are articles, so the verb правят is never taken for one.

**Left out:** Latin letters that look the same as Cyrillic ones, which no player could see.

**Standard.** Short titles, after Netflix's Bulgarian guide: г-н, г-жа and д-р, not the full words. Numbers with two forms (единайсет, единадесет) always count as the same.

## Measures

A measure says how alike two texts are, from 0 (the same) to 1 (nothing alike). It turns each text into its own form, such as phonemes, then compares the two. The core supplies two:

- **Spelling:** edit distance, where swapping two neighbours counts as one change. It is hand-written: `fastest-levenshtein` ignores swaps, and `damerau-levenshtein` gives up past four differences.
- **Rarity:** from 0 (the commonest word) to 1 (unknown). A longer text averages its words. By default it goes by rank, which suits English's rough size levels. Languages with real counts go by `count`, on a log scale, which tells everyday words apart.

A language may replace either or add its own.

For alphabets, the core has a **sight** measure, `sightMeasure`, where lookalike letters, doubles and swaps cost less. A language gives it the lookalikes.

English adds a **sound key** (Double Metaphone plus a vowel count), which reads made-up words. Bulgarian adds a **sound** measure that turns any spelling into sounds by rule; unstressed vowels that blur (а and ъ, о and у) count as close.

Cantonese adds a sound measure and a sight measure (see the next section).

A game pack asks for a measure by id (`cmu-phonemes`) or role (`sound`). Without one, spelling stands in, with a warning.

**Reverse lookups.** `similar(text, { sound: 0, rarity: 0.3 })` finds dictionary words within the distance given for each measure. A measure may offer `near` to list candidates quickly. The core builds two: equal forms, and forms one change away.

## Cantonese measures

**Sound** compares Jyutping, with syllable confusion costs from cantocaptions-proofread (n and l; tones 3 and 6 sound the same).

**Sight** counts how alike characters look. Most of it is found when the data is built, by what two characters have in common:

- **A large part** in the same place, from cjk-decomp's table of how characters are built: 喎 and 禍 share 咼, but 言 is on different sides of 計 and 信. A radical alone is not enough: 飲 and 飽 share 食.
- **Their ink**, for close pairs that share no part (貴 and 責).
- **Their shape at a glance,** once blurred (鍾 and 鐘). Simplified forms are compared so too. Their strokes must also run the same way, or 正 would pass for 王.

**Where people have judged a pair, that decides** (`scripts/judged.ts`), since no measure tells 貴 and 買, which are mixed up, from 負 and 買, which are not. A pair may also be alike only somewhat, such as 果 and 男: it is planted only in the two easiest fruits.

**Rarity** goes by how often the subtitles say a word, but no show counts for more than twice what the others would say. One show that names a monster a thousand times does not make its name an everyday word. This foretells the counts in other shows better than plain ones do.

The sound and sight measures are hand-written, since no library does them.

## Standards

A standard is a subtitle house style. It decides which forms count as correct, so a change that only swaps one accepted form for another, or corrects a rejected one ("colour" to "color" under American spelling), is never planted, and a fix in any accepted form counts.

The language marks each group of variant spellings by speech:

- **Written-only:** sounds the same, spelled differently. Color and colour, 帶 and 带, and 喇 and 啦 in general Cantonese.
- **Spoken:** an accepted rewrite that sounds different. Toward and towards, learned and learnt, 嚟 and 來.

Data states the class where known; otherwise a pack's build uses `classifySpeech` and a sound measure.

With no standard, written-only forms count as the same, spoken ones as different words, and every script as the same. A standard can:

- **prefer** forms, so others in their group become mistakes; a preferred character works inside every word (説 makes 說 a mistake);
- **accept** spoken variants as the same (toward and towards);
- **distinguish** forms the language counts as one (CantoCaptions gives 啦 and 喇 a tone each);
- add **variants** the dictionary does not group, for `prefer` to choose among (而家 over 宜家);
- accept only some **scripts**: lines in another play converted to the dictionary's;
- **normalize** text it treats as the same;
- give a **particle chart**, for Last Word: each particle's syllable and tone, the tones' pitch, and how common endings are. It can `respell` endings that sound the same (嘅啫 as 㗎啫): every mode then shows only the standard's. `alikeAtEnd` pairs those that count as the same when last.

A game pack can plant the forms a standard rejects (`formsOf`).

**Choosing.** A track may suggest a standard; setup lists the language's standards, plus none, starting on the one marked `byDefault`.

**Later:** checks that depend on context (架 is the particle 㗎 only at a sentence's end), and no false alarm for fixing a line that already broke the standard.

## Player

The app draws the subtitles, so it can edit them. Each player says which tracks it can play:

- **Media** plays audio and video from a URL, including the player's own files. A track's clips share one loaded file.
- **YouTube** plays a video on YouTube through its iframe API. The iframe takes no clicks or keys, and YouTube's captions stay off. Playing the video muted for a moment loads it, so it starts at once later. YouTube may show ads, which the app must not block and is not told about. So when a video asked to play stands still, its picture comes to the front and takes taps, so Skip works. The game waits until the video moves.
- **Timer** plays subtitles with no media.

**Starting.** A video can take many seconds to load, so a cover hides it while lines of a subtitle fill in. Then the cover offers a start button, which gives browsers the tap they want before playing sound. Audio starts by itself, except in Last Word. When it stops part-way to load more, every mode waits with it.

**Show, don't tell.** Screens use little text: a look or an icon before a label. The rest waits behind a small "i". Progress is a row of dots, one per clip. Only Proof shows a number, its score.

**Clips.** A clip stops at its end and shows a Next button. It can be skipped.

**Lines.** The player can jump between lines. A typo counts as missed once playback has passed its line by a second.

**Going on.** When a line waits for the player (Easy), or a scene ends, a button or Enter goes on.

**Speed.** A player may offer `setRate`, for Last Word's slow replays.

**Later:** a choice of audio tracks, automatic advance, and a fullscreen layout.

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

Only Proof has points, for care alone (see Proof). Each session records simple counts and times.

- **Caught** and **missed** typos, and the **percent caught** (caught ÷ typos that played).
- **Time spent** playing (stopped time included, loading and waiting between clips left out), and **time per character**: time spent ÷ characters in the lines that played.
- **Wrong spots**, **false alarms**, **stops with no edit** and **correct fixes**, shown in less detail.

**Time per line.** Time spent is split among the lines. Each line gets the time while it is on screen or stopped on, plus any gap after it, so the parts add up to the total.

**Accuracy** in Rush is caught ÷ (typos + wrong taps), so tapping everything does not pay. **Reaction** is the time a typo's line was on screen before its catch, pauses included.

A **rare find** is a catch rated the full 5.

Every event is logged with its typo's kind, difficulty, rule and the reaction time. These logs are how difficulty ratings will be tuned.

**Later:** session history on the device (IndexedDB), to show progress over time.

## Results

Every mode ends on the same results screen. It leads with the headline (typos caught, pages cleared, or Proof's score) and a verdict, colored by the hardest fruit caught.

**Report.** Subtitles can be reported here, during Last Word and after each segment of Proof. A pop-up offers the lines around the one chosen (in Proof, all that were heard), to hear again and pick whole or in part. A tap picks a word, or a character where those are counted; a drag, just what it passes. Confirming copies the source, times, text and links for the player to paste, as it says first. An app may send them elsewhere, with a note of its own.

**Highlights.** Cards show the quickest and hardest catch, and the easiest typo that got away. Bars compare the kinds.

**The typos.** A row of juice splotches per clip (Clips) or fruit (Rush, Hunt), one per typo (in Proof, one per segment): full of its fruit's color when caught, half full when found but not fixed, a dry dashed outline when missed. Under them, a card per typo shows the line as it should read, with what the player saw small and gray above. Opened, it adds the typo's kind and their answer. Proof's cards show a segment's start and typos, and open to its text, which scrolls when long, over its points, a star if perfect, the ear and the eye.

**Share.** A small image: the mode, the headline on a big splotch, the verdict, counts, rows of splotches, difficulty and mistakes, and the app's address. Phones share it; elsewhere it is copied. **Copy as text** gives the same rows as plain marks (● ◐ ○); it is also the image's description.

Clips also shows wrong spots, stops with no edit and correct fixes under Details, with the seed and **Export JSON** for the full log.

## Look and feel

Typo Hero should feel like a game: few things on screen, one main action, large type. Controls rise under the pointer and sink like keys.

**Title screen.** The title plays its own typo: "Tyop" swaps its letters. Tapping a fruit plays a soft note, tints the page for a while and shows how many the player has.

**The way home.** A Home button sits at the top left of every game and its results. In a game it opens a menu, as Esc does: resume, end and see the results, or go home without saving. Before anything has played, it leads straight home.

**Plain** is the first theme (see Plug-in interfaces), with bright fruit colors, Bricolage Grotesque for titles, Atkinson Hyperlegible Next for text, Sofia Sans for Cyrillic and Chiron Hei HK for Chinese. Subtitles are bold, on a solid dark plate that hides any text in the picture, over a stage lit by a fruit: the segment's in Proof, the stage's in Rush, else the last caught. A catch splats juice on the typo's words, which hop. Mistakes are cold slate, never fruit: a scribble, a head-shake, a grey sag. Last Word has a look of its own (see Neon). `#/gallery` shows every control and effect.

**Sound.** The theme makes short sounds with Web Audio, with no files: a pop for a catch (climbing with a streak), a buzz for a mistake, a falling note for a miss, an arpeggio for a new stage, a rumble for a frenzy, a warm chord for a perfect segment. Marking a character is a soft drop. Controls make small taps. A speaker button turns sound off (`data-sound="off"`).

**Motion.** Feedback never blocks input and ends within 400 ms (a splash fades within a second, and only a gained fruit takes longer). Reduced motion keeps the colors and drops the movement.

**Later:** an **Ink** theme with brush strokes.

## Phones, offline and accessibility

The game must be fully playable on a phone. Browser tests also run on an emulated Android phone, except those tagged `@once`.

**Layout.** Screens are designed for a phone in portrait first: progress, then the media, then thumb-sized controls. While editing, the subtitle stays visible above the keyboard.

**Held sideways,** a game fills the screen exactly. The picture takes the full height, and the controls stand beside it, under the thumbs. Rush's two lines sit at the picture's foot. Last Word has the picture and lines on one side and the keys on the other; Hunt and Proof have the picture beside the text, and Proof its buttons under the picture.

**Touch.** In Clips, tapping the subtitle stops play and selects that character. This is hand-written: once Chrome on Android misses the end of a touch, it sends no pointer events, so touch events and clicks stand in.

**Offline.** The app is a progressive web app (vite-plugin-pwa), so it installs and plays with no connection. The first visit saves the app, pack data and sample subtitles. Sample audio is saved once a game with it ends, and the Chinese font (2 MB) and the glossaries (about 1 MB each) when first used; YouTube videos and the player's own files are never saved. Fonts load before a game starts.

Saving audio is hand-written, because a media element asks for a file in pieces: the app fetches it whole once, and cuts pieces from that copy.

**Updates.** A new version downloads in the background; the title screen then offers an Update button, so no game is reloaded halfway.

**Accessibility.** Text contrast is at least 4.5:1, every control has a label and a visible focus ring, screen readers hear feedback, and keyboard-only play works. The browser tests run axe.

**Later:** a fullscreen layout, swipes to jump lines, and testing on iPhone.

## App text and settings

App text is kept apart from language packs. Language packs describe the subtitles' language; app text is the app's own buttons and messages.

**App text.** Every message lives in one catalog (Paraglide, in `packages/ui/messages`), not in the code, so the app can be translated later without hunting for strings. The core returns data, never sentences, so a typo's change ("their → there") is worded by the app. The first release ships English only.

**Subtitle language.** Subtitles, and lines quoted on the results screen, carry the pack's language code (`lang`), so the browser picks fonts and glyph shapes that suit the script, such as Hong Kong forms for Cantonese.

**Settings screen.** It opens from the title and setup screens, and goes back to where it was opened. It holds what lasts from game to game: the language, that language's difficulty, reading speed and house style, the trial, to take at any time, and sound. Each change is kept at once. The version is at its foot. Setup shows the difficulty (for modes that have one) and the house style too; they are the same settings, not copies.

**Saving.** Choices such as the language, the mode, each language's difficulty and the number of clips are remembered on the device in local storage (which does a cookie's job on a site with no server). The stored settings carry a version number, so a later release can update old settings instead of losing them.

## Quality

Every change goes through a pull request, and CI must pass before it merges. CI runs:

- type checks, lint and formatting, and the module-boundary check;
- unit tests, including every rule's examples in every pack; the players' and themes' tests run in a real browser (Vitest browser mode), because playback and animation cannot be faked faithfully;
- browser tests on a desktop browser and an emulated Android phone, with the accessibility check and a game played offline. They run beside the other checks, and where a test would only wait for a game to go on, Playwright's clock runs its time faster;
- the session-building speed budget, on a CPU slowed four times.

Main deploys to GitHub Pages once its checks pass, publishing the same build the browser tests used. The app uses relative paths, so it runs from any folder.

**Versions.** The app's version is the one in `apps/web/package.json`. A pull request that players would notice raises it: the last number for a fix, the middle one for anything more. Once that is live, CI tags it (`v0.2.0`) and writes a GitHub release, with notes from its pull requests. The settings screen shows the version and links to the releases. The site also serves `version.json`, with the version and the commit it was built from, so other apps built from these packages can tell whether they are behind.

Hand-written code is kept for things no well-tested library does. When code is hand-written, this document says why.
