import { afterEach, describe, expect, it, vi } from "vitest";
import type { LineReport, WrongLine } from "../src/lib/app";
import { linesAround, reportLines, reportText, stamp, stretchesOf } from "../src/lib/report-line";

describe("reporting lines", () => {
  const line: WrongLine = { text: "你唔好再講喇", at: { start: 83.4, end: 85 }, parts: [] };

  it("writes times as subtitle files do", () => {
    expect(stamp(83.4)).toBe("00:01:23,400");
    expect(stamp(3725.0456)).toBe("01:02:05,046");
    expect(stamp(59.9999)).toBe("00:01:00,000");
  });

  it("gives what is needed to find the line", () => {
    const source = { id: "doraemon-004", title: "慢慢嚟", byline: "多啦A夢 第4集" };
    const links = { moment: "https://youtu.be/abc?t=83", file: "https://github.com/a/b#L5-L6" };
    expect(reportText(source, [line], links).split("\n")).toEqual([
      "Subtitle report from Typo Hero",
      "Source: 慢慢嚟 · 多啦A夢 第4集",
      "ID: doraemon-004",
      "Link: https://youtu.be/abc?t=83",
      "File: https://github.com/a/b#L5-L6",
      "Time: 00:01:23,400 --> 00:01:25,000",
      "Line: 你唔好再講喇",
    ]);
  });

  it("gives every line, and the parts of each that look wrong", () => {
    const parts = [
      { from: 1, to: 3 },
      { from: 5, to: 6 },
    ];
    const next = { text: "好呀", at: { start: 86, end: 87 }, parts: [] };
    const text = reportText({ id: "a", title: "A" }, [{ ...line, parts }, next]);
    expect(text.split("\n").slice(3)).toEqual([
      "Time: 00:01:23,400 --> 00:01:25,000",
      "Line: 你唔好再講喇",
      "Wrong part: 唔好 · 喇",
      "Time: 00:01:26,000 --> 00:01:27,000",
      "Line: 好呀",
    ]);
  });

  it("turns picked characters into stretches, in whatever order they were picked", () => {
    expect(stretchesOf(new Set([4, 1, 2, 0, 6]))).toEqual([
      { from: 0, to: 3 },
      { from: 4, to: 5 },
      { from: 6, to: 7 },
    ]);
    expect(stretchesOf([])).toEqual([]);
  });

  it("offers the lines around one, from its own scene", () => {
    const cues = Array.from({ length: 12 }, (_, i) => ({ text: `${i}`, start: i, end: i + 1 }));
    const around = (start: number, scenes?: { start: number }[]) =>
      linesAround({ cues, source: { scenes } } as never, { start, end: start + 1 });
    expect(around(6).map((l) => l.text)).toEqual(["3", "4", "5", "6", "7", "8", "9"]);
    expect(around(0).map((l) => l.text)).toEqual(["0", "1", "2", "3"]);
    const scenes = [{ start: 0 }, { start: 5 }, { start: 8 }];
    expect(around(6, scenes).map((l) => l.text)).toEqual(["5", "6", "7"]);
    expect(around(6)[3]).toEqual({ text: "6", at: { start: 6, end: 7 } });
    expect(around(40)).toEqual([]);
  });

  it("names the show a line comes from, on a track cut from several", () => {
    const scenes = [{ start: 0 }, { start: 80, title: "慢慢嚟", byline: "第4集" }, { start: 90 }];
    const source = { id: "reel", title: "Today", byline: "Five scenes", scenes };
    expect(reportText(source, [line])).toContain("Source: 慢慢嚟 · 第4集\nID: reel");
    const later = { ...line, at: { start: 95, end: 97 } };
    expect(reportText(source, [later])).toContain("Source: Today · Five scenes\n");
  });

  it("leaves out a link nobody else could open", () => {
    expect(reportText({ id: "own", title: "my file" }, [line])).not.toMatch(/Link|File/);
  });

  describe("copying it", () => {
    afterEach(() => vi.unstubAllGlobals());
    const source = {
      id: "one",
      title: "one",
      language: "yue",
      media: { kind: "hosted" as const, site: "tv", id: "9" },
      subtitles: async () => "",
      subtitleLink: (seconds: number) => `https://github.com/a/b#${seconds}`,
    };
    const players = [
      {
        apiVersion: 3 as const,
        id: "tv",
        canPlay: () => true,
        create: () => ({}) as never,
        link: (_: unknown, seconds: number) => `https://tv.example/9?t=${seconds}`,
      },
    ];

    it("copies both links, and gives the file's to open", async () => {
      const writeText = vi.fn(async (_: string) => undefined);
      vi.stubGlobal("navigator", { clipboard: { writeText } });
      const reported = await reportLines(source, [line], { players });
      expect(reported).toMatchObject({ how: "copied", file: "https://github.com/a/b#83.4" });
      expect(writeText.mock.calls[0]![0]).toContain("Link: https://tv.example/9?t=83.4");
      expect(writeText.mock.calls[0]![0]).toContain("File: https://github.com/a/b#83.4");
    });

    it("gives the text to copy by hand when the browser refuses", async () => {
      vi.stubGlobal("navigator", { clipboard: { writeText: () => Promise.reject(new Error()) } });
      const own = { ...source, subtitleLink: undefined };
      const { how, text } = await reportLines(own, [line], { players });
      expect(how).toBe("blocked");
      expect(text).toContain("Line: 你唔好再講喇");
      expect(text).not.toContain("File");
    });

    it("goes to the app instead when it takes reports, with nothing copied", async () => {
      const writeText = vi.fn(async (_: string) => undefined);
      vi.stubGlobal("navigator", { clipboard: { writeText } });
      const send = vi.fn(async (_: LineReport) => undefined);
      const report = { note: "", send };
      const reel = { ...source, scenes: [{ start: 80, title: "慢慢嚟", byline: "第4集" }] };
      const reported = await reportLines(reel, [line], { players, report });
      expect(reported.how).toBe("sent");
      expect(writeText).not.toHaveBeenCalled();
      expect(send.mock.calls[0]![0]).toEqual({
        id: "one",
        title: "慢慢嚟",
        byline: "第4集",
        lines: [line],
        links: { moment: "https://tv.example/9?t=83.4", file: "https://github.com/a/b#83.4" },
        text: reported.text,
      });
    });

    it("is copied after all when the app could not send it", async () => {
      const writeText = vi.fn(async (_: string) => undefined);
      vi.stubGlobal("navigator", { clipboard: { writeText } });
      const report = { note: "", send: () => Promise.reject(new Error("offline")) };
      expect((await reportLines(source, [line], { players, report })).how).toBe("copied");
      expect(writeText).toHaveBeenCalledOnce();
    });
  });
});
