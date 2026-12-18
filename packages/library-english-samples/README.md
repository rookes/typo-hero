# English sample library

This library holds the tracks new players see first: public-domain short stories read aloud by LibriVox volunteers, with timed subtitles. It is also the worked example in [docs/add-a-library.md](../../docs/add-a-library.md).

| Story                | Author   | Reader       | Length     |
| -------------------- | -------- | ------------ | ---------- |
| The Open Window      | Saki     | Justin Brett | 7 minutes  |
| The Gift of the Magi | O. Henry | Betsie Bush  | 13 minutes |

## Files

- `samples.json` lists each story and its sources.
- `media/` holds each story's audio (mono MP3, 48 kbps) and subtitles (SRT). `uv run tools/build_sample.py` builds them from the sources; see the guide.
- `src/index.ts` defines the library.

## Credits

The recordings are from [LibriVox](https://librivox.org/), whose recordings are in the public domain: "The Open Window" from [Beasts and Super-Beasts](https://librivox.org/beasts-and-super-beasts-by-saki/), read by Justin Brett, and [The Gift of the Magi](https://librivox.org/the-gift-of-the-magi-by-o-henry/), read by Betsie Bush. The texts are from Project Gutenberg ([Beasts and Super-Beasts](https://www.gutenberg.org/ebooks/269), [The Gift of the Magi](https://www.gutenberg.org/ebooks/7256)) and are in the public domain in the USA. The recordings were trimmed and re-encoded, and the subtitles were timed by machine.
