# Media player

This player plays audio and video with the browser's own media element, so it plays any file the browser can. It has no controls of its own, because the app draws them.

It plays any track whose media is a URL (`{ kind: "url" }`). The app turns a player's own file into an object URL before handing it over. A track's clips share one file, so moving to the next clip only seeks. Audio adds a hidden element; video fills the stage's media area. `setRate` plays faster for higher levels, with the pitch kept.

The app lists it in `apps/web/src/plugins.ts`; see [docs/write-a-player.md](../../docs/write-a-player.md).

## Tests

The tests run in Chromium (Vitest browser mode), because playback cannot be faked faithfully. They play two five-second files in `test/fixtures/`, made with ffmpeg:

```sh
ffmpeg -f lavfi -i "sine=frequency=440:duration=5" -af volume=0.1 -ac 1 -b:a 32k tone.mp3
ffmpeg -f lavfi -i "color=c=gray:s=64x36:d=5:r=10" -f lavfi -i "sine=frequency=440:duration=5" \
  -af volume=0.1 -c:v libvpx -b:v 20k -c:a libopus -b:a 16k -ac 1 -shortest clip.webm
```
