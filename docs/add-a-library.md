# Add a content library

A content library gives players something to play: tracks of audio or video, each with its subtitles. This guide uses the English sample library (`packages/library-english-samples`) as the example. Read [architecture.md](architecture.md) first for how the parts fit together.

## What a library is

A library is one object made with `defineLibrary`. It has an id, a name, the language of its subtitles as a BCP 47 code (such as `"en"`), credits, and a `tracks()` function. The app uses the language code to pick a language pack.

Each track has:

- an `id`, unique within the library, and a `title`, with an optional `byline` such as the author;
- `media`: `{ kind: "url", url, type: "audio" }` (or `"video"`); `{ kind: "hosted", site: "youtube", id }` for a video on a site, played by that site's own player, which needs a connection; or `{ kind: "none" }` for subtitles that play on a timer;
- `subtitles()`, which loads the subtitle text, and an optional `subtitleFormat` such as `"srt"`;
- an optional `subtitleLink(seconds)`, the web address of a line in the subtitle file it came from, which a player's report of a wrong line includes (the Cantonese samples point to GitHub);
- an optional `scenes` list, for a track cut from several shows (see below);
- an optional `names` list: the people and places in the subtitles, written as they are there. The game changes nothing in them, since no one could tell which spelling is right, and Proof tints them;
- an optional `hardToHear`, from 0 for clear speech (the default) to 1 for the hardest there is, such as an old recording of people talking over each other. Proof and the daily climb then ask less at a time: shorter segments, with fewer and easier typos;
- an optional `playWhole`, for a track cut to the length of one game: Proof and the daily climb then play every line of it, in as many scenes as it has, and Last Word plays each scene through;
- an optional `askAt`, for a track whose endings were picked by hand: when each line Last Word may ask about starts, in seconds. Give at least ten for a whole round;
- `credits`: who made it, with a link and a licence where there is one.

A library imports only `@typo-hero/core`. A check in CI enforces this.

## A track cut from several shows

One track may hold scenes from several shows, joined into one file. List them, so each is played whole and named:

```ts
scenes: [
  { start: 0, title: "The Open Window", byline: "Saki" },
  { start: 41.5, title: "The Gift of the Magi", byline: "O. Henry" },
],
```

A scene lasts until the next one starts. `start` is in seconds of the track; `title` and `byline` replace the track's own on the title card, in the results and in reports. The game then keeps each clip and page inside one scene where it is long enough. A Rush plays 24 lines, then 16 more, and asks the player to go on wherever a new scene starts. Two scenes that long give it one break; shorter ones give each of its five stages a scene of eight lines. Last Word asks about the last ending of each scene first, so end a scene on the line to ask about.

## Where the files live

A library ships its media inside its own package. The English samples keep theirs in `media/` and find them with the standard `new URL("../media/open-window.mp3", import.meta.url)`. The app's build copies files found this way and gives them their final addresses, so the library needs no settings of its own.

Large or private media do not belong in the repository. A library may instead list addresses on the web, as long as the files may be shared and played from another site, or videos on a site such as YouTube. YouTube may show ads before and during a video, and the app cannot turn them off, so prefer a stored copy where the licence allows one. Check that a browser can skip to the middle of a file on the web: Chrome cannot, or takes many seconds, with those on Wikimedia Commons. The Cantonese samples (`packages/library-cantocaptions-samples`) ship only subtitles, timed to the CantoCaptions project's YouTube uploads. The Bulgarian ones (`packages/library-bulgarian-samples`) show how to store small copies of videos, clean subtitles and list the corrections.

## Credits and licences

Every track must say where it came from and under what terms. Use only material you may share: your own, public domain, or under an open licence that allows copying. Put each source's notice in the library's folder, and list the credits in the tracks, so the app can show them: setup lists the chosen track's credits.

The English samples are public domain. The recordings are by LibriVox volunteers, and the texts come from Project Gutenberg.

## Building tracks from an audiobook

A recording and its text can become a track with timed subtitles. `tools/build_sample.py` does this for the English samples, and can be copied for other stories. Run it with [uv](https://docs.astral.sh/uv/), which installs what it needs:

```sh
uv run tools/build_sample.py --only open-window
```

It reads the library's `samples.json`, which lists each story's recording and text with their checksums, and where the story starts and ends in the text. For each story it:

1. downloads the recording and the text once, into `tools/.cache/`;
2. times every word of the text against the recording with [stable-ts](https://github.com/jianfch/stable-ts), which aligns known text using a Whisper speech model;
3. groups the words into lines of at most 42 characters and 6 seconds, choosing each paragraph's breaks together so lines end at sentences and commas where they can;
4. trims the spoken LibriVox introduction and closing, and saves mono MP3 audio at 48 kbps;
5. checks the timing: it transcribes a sample of lines by their times and reports the share of each line's words that it heard.

Whisper misses words at the edges of short clips and writes "one dollar" as "$1", so a few lines in the check score low while timed well. Listen to those before trusting or fixing them.

## Testing

Test that every track loads, that its subtitle lines fit the screen and stay in order, and that they end within the recording. The English samples do this in `test/library.test.ts`. `tools/samples.test.ts` also checks that the English pack can plant a typo in nearly every line, since a line with nothing to change makes a dull game.
