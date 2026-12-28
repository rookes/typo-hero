# Cantonese sample library

This library holds the tracks Cantonese players see first: 23 Doraemon stories dubbed in Cantonese, with the human-made subtitles of the [CantoCaptions](https://github.com/notHulK11/CantoCaptions) project, played from the project's [YouTube uploads](https://www.youtube.com/@CantoCaptions). The subtitles follow the CantoCaptions conventions, so they suit the CantoCaptions house style.

Only the subtitles are stored here. The videos stay on YouTube, so these samples need a connection.

## Files

- `samples.json` lists each video: its subtitle file in the CantoCaptions repository, its YouTube id and length, and the title card that starts each of its stories. Most videos hold two stories. It also lists the characters' names, which the game never writes as others that sound the same.
- `media/` holds one subtitle file a story (SRT), cut by `scripts/build.ts`.
- `first-lines.json`, also written by the script, says where each story starts in its original file. A reported line links to its place in that file on GitHub.
- `src/index.ts` defines the library.

## Building the subtitles

Put a copy of the CantoCaptions repository beside this one, then run:

```sh
npm run build -w @typo-hero/library-cantocaptions-samples
```

`--repo` gives another path. For each video, the script finds each story's title card, such as "［詩歌舞鞋］", and keeps the lines from there to the next story's card. It leaves out the title cards and the theme song, which opens each two-story video and closes the last story. Times are kept, so each story plays against the whole video. One upload (episodes 521 and 522) starts 83.4 seconds into the episode, past the theme song, so `offset` moves its subtitles to match. The YouTube uploads carry the same subtitles as a caption track, which is how the timing was checked; the player turns that track off.

## Credits

The subtitles are by the CantoCaptions project and used under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), as the project allows. They were cut into stories, and the title cards and theme song lyrics were left out. The videos are the CantoCaptions channel's uploads, played with YouTube's own player. Doraemon belongs to its rights holders.
