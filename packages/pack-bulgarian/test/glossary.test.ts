// The dictionary players look words up in: its words, their stress and what they mean.
import { chars, type Glossary, loadGlossary } from "@typo-hero/core";
import { beforeAll, describe, expect, it } from "vitest";
import data from "../data/glossary.json";
import { bulgarianLanguage } from "../src/language";

let glossary: Glossary;
beforeAll(async () => {
  glossary = (await loadGlossary(bulgarianLanguage))!;
}, 30_000);

/** The word at the start of a piece of a line. */
const at = (line: string, piece: string) =>
  glossary.lookUp(line, chars(line.slice(0, line.indexOf(piece))).length);
const meaning = (line: string, piece: string) =>
  at(line, piece)!
    .readings.flatMap((r) => r.senses.map((s) => s.text))
    .join();

describe("the Bulgarian glossary", () => {
  it("is well formed, and says whose it is", () => {
    expect(data.source).toBe("Wiktionary");
    const lines = data.words.split("\n");
    expect(lines.length).toBeGreaterThan(10_000);
    const wrong = lines.filter((line) => !/^[^\t]+\t[^\t]*\t[a-z]+\.(\t[^\t]+)+$/.test(line));
    expect(wrong.slice(0, 5)).toEqual([]);
  });

  it("gives what a word means and where its stress falls", () => {
    expect(at("Имам вода.", "вода")).toMatchObject({ text: "вода", reading: "вода́" });
    expect(meaning("Имам вода.", "вода")).toMatch(/water/);
  });

  it("finds a word by any of its forms, and shows which word it is a form of", () => {
    expect(at("Учителят дойде.", "Учителят")!.reading).toMatch(/\(учи́тел\)$/);
    expect(meaning("Учителят дойде.", "Учителят")).toMatch(/teacher/);
  });

  it("has nothing to say about a comma, or a word it does not know", () => {
    expect(at("Да, ела.", ",")).toBeNull();
    expect(at("Казвам се Цвърчофил.", "Цвърчофил")?.readings ?? []).toEqual([]);
  });
});
