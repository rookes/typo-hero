# YouTube player

This player plays YouTube videos through YouTube's own iframe player. It plays any track whose media is `{ kind: "hosted", site: "youtube", id }`, where `id` is the video's id from its address.

The app draws every control and handles every tap and key, so the iframe shows no controls, sits in an inert layer that takes no taps, keys or focus while the video plays, and has YouTube's own captions turned off: the game shows the subtitles. It uses YouTube's privacy-enhanced address (`youtube-nocookie.com`). YouTube has no way to load a video ahead, so the player plays it muted until the first moment arrives, then pauses and goes back; pressing play then starts it at once. When a video stops part-way to load more, the player says it is waiting, so the game waits too. If it stands still for four seconds with the next part already loaded, it is stuck, and the player loads it again from the same place. Loading the same video again only seeks, and `setRate` slows a line down for Last Word.

YouTube may show an ad before a video or part-way through, and its API does not say so. The player goes by what it can see: it asked for the video, and the video's time has stood still for a second and a half. It then lets YouTube's iframe take taps and marks its host with `data-front`, so the app shows it in front of everything else. The ad and its Skip button work as on YouTube, and the game waits. Once the video moves, the iframe goes back behind the app's controls. A slow connection looks the same, and then YouTube's own loading picture shows. The player never hides or blocks ads, which YouTube's terms forbid. To avoid them, store openly licensed videos in a library instead.

YouTube reports the time a few times a second. Between reports, the player counts on from the last one, up to a second, so subtitles change on time; while playing, the time never runs backwards.

Videos from YouTube need a connection, and YouTube's terms apply. Its player must stay visible, at least 200 by 200 pixels, so the app shows the video wherever one plays.

The app lists it in `apps/web/src/plugins.ts`; see [docs/write-a-player.md](../../docs/write-a-player.md).

## Tests

The tests run in Chromium (Vitest browser mode) against `test/fake-youtube.js`, a stand-in for YouTube's API with a clock in place of a video, so they need no connection. The app's browser tests serve the same stand-in in place of YouTube's script.
