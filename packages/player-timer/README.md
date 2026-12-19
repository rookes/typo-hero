# Timer player

This player plays subtitles that have no audio or video. Its time is a clock that starts, stops and seeks like media, so the game treats a subtitle file on its own exactly like one with sound or pictures. Its clock can run faster for higher levels (`setRate`). It draws nothing on the page.

It plays any track whose media is `{ kind: "none" }`. The app lists it in `apps/web/src/plugins.ts`; see [docs/write-a-player.md](../../docs/write-a-player.md).

`createTimerPlayer({ now })` makes a timer on a clock of your own, which the tests use to move time by hand.
