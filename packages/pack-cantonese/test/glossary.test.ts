// The dictionary players look words up in: its words, readings and meanings.
import { chars, type Glossary, loadGlossary } from "@typo-hero/core";
import { beforeAll, describe, expect, it } from "vitest";
import data from "../data/glossary.json";
import { cantoneseLanguage } from "../src/language";

let glossary: Glossary;
beforeAll(async () => {
  glossary = (await loadGlossary(cantoneseLanguage))!;
}, 30_000);

/** The word at a character of a line. */
const at = (line: string, ch: string) => glossary.lookUp(line, chars(line).indexOf(ch));

describe("the Cantonese glossary", () => {
  it("is well formed, and says whose it is", () => {
    expect(data.source).toBe("words.hk");
    const lines = data.words.split("\n");
    expect(lines.length).toBeGreaterThan(20_000);
    const wrong = lines.filter(
      (line) => !/^[^\t]+(\t=[a-z]+\d?[^\t|]*(\t[^\t|]*\|[^\t]+)+)+$/.test(line),
    );
    expect(wrong.slice(0, 5)).toEqual([]);
  });

  it("reads a character by the word it is in", () => {
    expect(at("我哋去行街", "行")).toMatchObject({ text: "行街", start: 3, end: 5 });
    expect(at("我哋去行街", "行")!.reading).toMatch(/^haang4 gaai1$/);
    expect(at("佢喺銀行做嘢", "行")!.reading).toBe("ngan4 hong4");
  });

  it("gives what a word means, the reading in the line first", () => {
    const gloss = at("我哋去行街", "街")!;
    expect(gloss.readings[0]!.reading).toContain("haang4 gaai1");
    expect(gloss.readings[0]!.senses.map((s) => s.text).join()).toMatch(/shop|stroll/);
  });

  it("finds a word however its characters are written", () => {
    expect(at("我聽佢説話", "説")!.readings.length).toBeGreaterThan(0);
    // Simplified text is read as Traditional, and shown as it stands.
    const novel = at("你说这本小说", "小")!;
    expect(novel).toMatchObject({ text: "小说", start: 4, end: 6 });
    expect(novel.readings.length).toBeGreaterThan(0);
  });

  it("has nothing to say about a comma, or a word of English it does not know", () => {
    expect(at("好,走啦", ",")).toBeNull();
    expect(at("我叫Zxqv", "Z")).toBeNull();
  });
});
