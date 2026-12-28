import { describe, expect, it } from "vitest";
import { cleanText, foldChorus, formatOf, parseSubtitles, voicesIn } from "../src/index";

describe("subtitles", () => {
  it("reads SRT with a byte-order mark, Windows line ends, styling and two-line text", async () => {
    const srt =
      "\uFEFF1\r\n00:00:01,500 --> 00:00:03,000\r\n<i>Hello</i>\r\nsecond line\r\n\r\n" +
      '2\r\n00:00:04,000 --> 00:00:05,250\r\n{\\an8}Bye <font color="red">now</font>\r\n';
    expect(await parseSubtitles(srt)).toEqual([
      { start: 1.5, end: 3, text: "Hello\nsecond line" },
      { start: 4, end: 5.25, text: "Bye now" },
    ]);
  });

  it("reads SRT without cue numbers", async () => {
    const srt = "00:00:01,000 --> 00:00:02,000\nOne\n\n00:00:03,000 --> 00:00:04,000\nTwo\n";
    expect((await parseSubtitles(srt, "srt")).map((c) => c.text)).toEqual(["One", "Two"]);
  });

  it("reads WebVTT with short times and cue settings", async () => {
    const vtt =
      "WEBVTT\n\nintro\n00:01.000 --> 00:02.500 align:start\nhey\n\n00:00:03.000 --> 00:00:04.000\nok\n";
    expect(await parseSubtitles(vtt)).toEqual([
      { start: 1, end: 2.5, text: "hey" },
      { start: 3, end: 4, text: "ok" },
    ]);
  });

  it("reads ASS, turning \\N into a line break and dropping styling", async () => {
    const ass =
      "[Script Info]\nScriptType: v4.00+\n\n[V4+ Styles]\nFormat: Name, Fontname\nStyle: Default,Arial\n\n" +
      "[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n" +
      "Dialogue: 0,0:00:01.00,0:00:02.00,Default,,0,0,0,,Hi {\\i1}there{\\i0}\\Nnext\n";
    expect(await parseSubtitles(ass)).toEqual([{ start: 1, end: 2, text: "Hi there\nnext" }]);
  });

  it("skips broken and empty lines, and sorts by start", async () => {
    const srt =
      "1\n00:00:09,000 --> 00:00:10,000\nlate\n\n2\n00:00:05,000 --> 00:00:04,000\nbackwards\n\n" +
      "3\n00:00:06,000 --> 00:00:07,000\n<i></i>\n\n4\n00:00:01,000 --> 00:00:02,000\nearly\n";
    expect((await parseSubtitles(srt)).map((c) => c.text)).toEqual(["early", "late"]);
  });

  it("writes what several voices say together once", async () => {
    const srt = "00:00:01,000 --> 00:00:02,000\n-Hooray!\n- <i>Hooray!</i>\n";
    expect((await parseSubtitles(srt, "srt")).map((c) => c.text)).toEqual(["Hooray!"]);
    expect(foldChorus("–Go!\n–Go!\n–Go!")).toBe("Go!");
    // An answer, a different line, and a line one person says twice are left alone.
    for (const text of ["-You?\n-You!", "-Come on\n-No", "Row\nRow", "-Hooray!", "-\n-"])
      expect(foldChorus(text)).toBe(text);
  });

  it("counts the voices in a subtitle", () => {
    expect(voicesIn("-Come on\n-No")).toBe(2);
    for (const text of ["Well-made", "-Come on", "Come on\n-No", "Come\non"])
      expect(voicesIn(text), text).toBe(1);
  });

  it("guesses formats from file names and cleans text", () => {
    expect(formatOf("Episode 1.en.SRT")).toBe("srt");
    expect(formatOf("notes.txt")).toBeNull();
    expect(cleanText("  <b>a</b>{\\pos(1,2)}b\r\nc ")).toBe("ab\nc");
  });
});
