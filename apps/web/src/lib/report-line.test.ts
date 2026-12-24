import { describe, expect, it } from "vitest";
import { reportText, stamp } from "./report-line";

describe("reporting a line", () => {
  const line = { text: "你唔好再講喇", at: { start: 83.4, end: 85 } };

  it("writes times as subtitle files do", () => {
    expect(stamp(83.4)).toBe("00:01:23,400");
    expect(stamp(3725.0456)).toBe("01:02:05,046");
    expect(stamp(59.9999)).toBe("00:01:00,000");
  });

  it("gives what is needed to find the line", () => {
    const source = { id: "doraemon-004", title: "慢慢嚟", byline: "多啦A夢 第4集" };
    expect(reportText(source, line, "https://youtu.be/abc?t=83").split("\n")).toEqual([
      "Subtitle report from Typo Hero",
      "Source: 慢慢嚟 · 多啦A夢 第4集",
      "ID: doraemon-004",
      "Link: https://youtu.be/abc?t=83",
      "Time: 00:01:23,400 --> 00:01:25,000",
      "Line: 你唔好再講喇",
    ]);
  });

  it("leaves out a link nobody else could open", () => {
    expect(reportText({ id: "own", title: "my file" }, line)).not.toContain("Link");
  });
});
