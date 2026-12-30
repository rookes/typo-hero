# Bulgarian sample library

This library holds the tracks Bulgarian players see first: openly licensed films with Bulgarian subtitles written by people. The first three are in Bulgarian, by the studio NO BLINK; the others are in English. NO BLINK's films play from its own YouTube uploads, so they need a connection, and YouTube may show ads. The others are on Wikimedia Commons under licences that allow copies, so small copies are stored here: they play with no ads, and offline once played. Щастие is for older players: it deals with drinking and a man who arranges his own death.

| Film                                                                                                                                           | By                    | Plays from | Length     |
| ---------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- | ---------- | ---------- |
| [Извинявайте](https://youtu.be/gb0AgngusXM)                                                                                                    | NO BLINK              | YouTube    | 11 minutes |
| [Решения](https://youtu.be/TpXklpT0GFU)                                                                                                        | NO BLINK              | YouTube    | 7 minutes  |
| [Щастие](https://youtu.be/_v0TK25rDbw)                                                                                                         | NO BLINK              | YouTube    | 6 minutes  |
| [Elephants Dream](https://commons.wikimedia.org/wiki/File:Elephants_Dream.ogv)                                                                 | Blender Foundation    | `media/`   | 11 minutes |
| [Уики обича Земята](https://commons.wikimedia.org/wiki/File:Katherine_Maher_video_message_Wiki_Loves_Earth_Bulgaria_awards_ceremony_2016.webm) | Wikimedia Foundation  | `media/`   | 2 minutes  |
| [Влиянието на Уикипедия](https://commons.wikimedia.org/wiki/File:The_Impact_Of_Wikipedia.webm)                                                 | Wikimedia Foundation  | `media/`   | 4 minutes  |
| [Историята на Европейската централна банка](https://commons.wikimedia.org/wiki/File:The_History_of_the_European_Central_Bank.webm)             | European Central Bank | `media/`   | 8 minutes  |
| [Кратка история на геодезията](https://commons.wikimedia.org/wiki/File:A_Brief_History_of_Geodesy.ogv)                                         | NASA Goddard          | `media/`   | 2 minutes  |

## Files

- `samples.json` lists each film, its sources and licences, the names in it, and what we changed in its subtitles.
- `captions/` holds the transcripts of NO BLINK's captions, as copied from YouTube.
- `media/` holds each film's subtitles (SRT) and the stored videos.
- `src/index.ts` defines the library.

## Building the files

The English films' subtitles come from Wikimedia Commons, always the same version of each page. The Bulgarian films' come from `captions/`. To build `media/` again, run:

```sh
npm run build -w @typo-hero/library-bulgarian-samples
```

This also makes the small copies of the videos, 240 lines high, which needs [ffmpeg](https://ffmpeg.org) and takes several minutes. Add `-- --subtitles` to skip that.

The script leaves out what nobody says: sound descriptions, speakers' names, place names on screen and closing credits. It applies the corrections in `samples.json`, and stops if one no longer fits. It also breaks a subtitle's lines again where they were cut badly. Times from Commons are kept, as the videos come from there too.

A YouTube transcript gives only the second each caption starts. The script adds half a second, to make up for the part cut off, and ends a caption when the next one starts or once there has been time to say it. So these subtitles can be about half a second early or late. An SRT file of the same captions would be exact.

## Credits

| Film                                      | Film's licence                                                                  | Subtitles by                                                                                                                                      | Subtitles' licence                                              |
| ----------------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Извинявайте, Решения, Щастие              | CC BY, by NO BLINK                                                              | NO BLINK, in the videos' own captions                                                                                                             | CC BY                                                           |
| Elephants Dream                           | [CC BY 2.5](https://creativecommons.org/licenses/by/2.5/)                       | [Wikimedia Commons volunteers](https://commons.wikimedia.org/wiki/TimedText:Elephants_Dream.ogv.bg.srt)                                           | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| Уики обича Земята                         | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/), by SLien (WMF) | [Spiritia](https://commons.wikimedia.org/wiki/TimedText:Katherine_Maher_video_message_Wiki_Loves_Earth_Bulgaria_awards_ceremony_2016.webm.bg.srt) | CC BY-SA 4.0                                                    |
| Влиянието на Уикипедия                    | CC BY-SA 3.0, by Victor Grigas                                                  | [Vladimir Penov](https://commons.wikimedia.org/wiki/TimedText:The_Impact_Of_Wikipedia.webm.bg.srt)                                                | CC BY-SA 4.0                                                    |
| Историята на Европейската централна банка | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)                       | [European Central Bank](https://commons.wikimedia.org/wiki/TimedText:The_History_of_the_European_Central_Bank.webm.bg.srt)                        | CC BY 3.0                                                       |
| Кратка история на геодезията              | Public domain                                                                   | [Цветелина Борджукова](https://commons.wikimedia.org/wiki/TimedText:A_Brief_History_of_Geodesy.ogv.bg.srt)                                        | CC BY-SA 4.0                                                    |

NO BLINK marks its three films Creative Commons Attribution on YouTube, which [YouTube explains here](https://support.google.com/youtube/answer/2797468). We go by that mark, checked in December 2026.

The subtitle files and videos in `media/` are changed as described above, and stay under the licences in this table, not the MIT licence of the code.
