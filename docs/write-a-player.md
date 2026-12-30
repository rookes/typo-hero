# Write a player

A player plays one kind of media for the game, such as audio files or a video site. This guide uses the built-in players as examples: `packages/player-media` for audio and video files, `packages/player-youtube` for YouTube videos, and `packages/player-timer` for subtitles with no media. Read [architecture.md](architecture.md) first for how the parts fit together.

## What a player is

A player plug-in is one object made with `definePlayer`. It has an `id`, a `canPlay(media)` function and a `create(host)` function. The app asks each player in turn, in the order `apps/web/src/plugins.ts` lists them, whether it can play a track's media (`MediaRef`). The first that says yes plays it.

`create(host)` attaches a running `Player` to the stage's media area, a page element the app gives it. The player may draw into that element, as video does, or leave it alone, as the timer does. A player imports only `@typo-hero/core`.

## What a running player does

The game never touches the player. The app reads the player's time on every frame and hands it to the game, and calls the player when the person stops, resumes or jumps. So a player only has to keep good time.

- `load(media, start)` gets the media ready and moves to `start` seconds. It resolves once the media can play at once, or as near to that as the player can tell, because the app then offers a button to start it. Until then a cover hides the player, so it may do what it needs to: YouTube has no way to load ahead, so its player plays the video muted for a moment and goes back. Reject only for a problem that will last, such as a video that was removed. The app calls `load` at the start of every clip, often with the same media, so loading the same media again should only seek.
- `play()`, `pause()` and `seek(seconds)` behave like a media element. `seek` resolves once the new time is showing. `play` resolves once the media plays, however long it loads; the app shows that it is loading meanwhile. It rejects when the media will not play, as when the browser wants a tap first, and the app then asks for one and calls `play` again.
- `time()` returns the current time in seconds, and `playing()` says whether time is moving. Both are called on every frame, so keep them cheap.
- `waiting()` is optional. It is true while the media is meant to play but has stopped to load more, and `playing()` is then false. The game holds still and goes on with the media. When both are false, the game takes it that the media ended or that something outside the game stopped it, and stops too. A player that streams, such as YouTube's, needs it.
- `destroy()` stops playback and removes everything the player added to its host.
- `setRate(rate)` is optional. It plays faster or slower from now on, keeping the pitch, and the rate holds across `load`. Last Word uses it to replay a line slowly; a player without it plays at normal speed.

The plug-in itself may also offer `link(media, seconds)`: a web address that opens the media at that time. The app puts it in a report about a line, so whoever reads the report can hear it. The YouTube player gives a `youtu.be` address; a player of files on one device leaves it out.

Report problems by rejecting with an `Error` whose message the player could read, such as "The media could not be played: the file was not found". The app shows it as it is.

## Controls and input

The app draws every control and handles every tap and key, so a player must not show controls of its own or take the keyboard. The media player turns its element's controls off. A player built on an embedded page, such as a video site, must also keep that page from catching taps and keys, and turn off any subtitles the site would show. The YouTube player sets `pointer-events: none` on its iframe and keeps it out of the tab order, so taps and keys reach the app, and unloads YouTube's captions.

A site may need the person for a moment, as when it shows an ad with a Skip button. The player then sets the attribute `data-front` on its host and lets its page take taps. The app shows the host in front of its cover, subtitles and tap layer until the player removes the attribute. Meanwhile `load` or `play` goes on waiting, or `waiting()` is true.

## Testing

Test each of the running player's functions, and that `destroy` leaves the host empty. The timer is tested in Node with a clock the test moves by hand (`test/timer.test.ts`). Playback cannot be faked faithfully, so the media player is tested in Chromium: test files named `*.browser.test.ts` run there with Vitest's browser mode. Its tests play two five-second files kept in `test/fixtures/`.
