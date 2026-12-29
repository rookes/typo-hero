# Bulgarian sample library

This library holds the tracks Bulgarian players see first: openly licensed films with Bulgarian subtitles written by people. The films are in English. Four play from their makers' own YouTube uploads, so they need a connection. The fifth is only on Wikimedia Commons, so its video is stored here.

| Film                                                                                                                                           | By                    | Plays from | Length     |
| ---------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- | ---------- | ---------- |
| [Elephants Dream](https://youtu.be/ePVe9FzuFfQ)                                                                                                | Blender Foundation    | YouTube    | 11 minutes |
| [Уики обича Земята](https://commons.wikimedia.org/wiki/File:Katherine_Maher_video_message_Wiki_Loves_Earth_Bulgaria_awards_ceremony_2016.webm) | Wikimedia Foundation  | `media/`   | 2 minutes  |
| [Влиянието на Уикипедия](https://youtu.be/3Knv6D6Thi0)                                                                                         | Wikimedia Foundation  | YouTube    | 4 minutes  |
| [Историята на Европейската централна банка](https://youtu.be/Aijn_4TFF_8)                                                                      | European Central Bank | YouTube    | 8 minutes  |
| [Кратка история на геодезията](https://youtu.be/_Cj1vgmXr5M)                                                                                   | NASA Goddard          | YouTube    | 2 minutes  |

## Files

- `samples.json` lists each film, its sources and licences, the names in it, and what we changed in its subtitles.
- `media/` holds each film's subtitles (SRT) and the stored video.
- `src/index.ts` defines the library.

## Building the files

The subtitles come from Wikimedia Commons, always the same version of each page. To build `media/` again, run:

```sh
npm run build -w @typo-hero/library-bulgarian-samples
```

The script leaves out what nobody says: sound descriptions, speakers' names, place names on screen and closing credits. It applies the corrections in `samples.json`, and stops if one no longer fits. It also breaks a subtitle's lines again where they were cut badly. Times are kept, as each YouTube upload is as long as the Commons copy the subtitles were timed to.

## Credits

| Film                                      | Film's licence                                                                  | Subtitles by                                                                                                                                      | Subtitles' licence                                              |
| ----------------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| Elephants Dream                           | [CC BY 2.5](https://creativecommons.org/licenses/by/2.5/)                       | [Wikimedia Commons volunteers](https://commons.wikimedia.org/wiki/TimedText:Elephants_Dream.ogv.bg.srt)                                           | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| Уики обича Земята                         | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/), by SLien (WMF) | [Spiritia](https://commons.wikimedia.org/wiki/TimedText:Katherine_Maher_video_message_Wiki_Loves_Earth_Bulgaria_awards_ceremony_2016.webm.bg.srt) | CC BY-SA 4.0                                                    |
| Влиянието на Уикипедия                    | CC BY-SA 3.0, by Victor Grigas                                                  | [Vladimir Penov](https://commons.wikimedia.org/wiki/TimedText:The_Impact_Of_Wikipedia.webm.bg.srt)                                                | CC BY-SA 4.0                                                    |
| Историята на Европейската централна банка | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)                       | [European Central Bank](https://commons.wikimedia.org/wiki/TimedText:The_History_of_the_European_Central_Bank.webm.bg.srt)                        | CC BY 3.0                                                       |
| Кратка история на геодезията              | Public domain                                                                   | [Цветелина Борджукова](https://commons.wikimedia.org/wiki/TimedText:A_Brief_History_of_Geodesy.ogv.bg.srt)                                        | CC BY-SA 4.0                                                    |

The subtitle files in `media/` are changed as described above, and stay under the licences in this table, not the MIT licence of the code.
