// Finding the words of a text by how common they are, and the dictionary players look words up in.
import { describe, expect, it, vi } from "vitest";
import {
  API_VERSION,
  chars,
  defineLanguage,
  type Glossary,
  type Language,
  likeliestWords,
  loadGlossary,
  type Script,
} from "../src/index";

describe("the likeliest words", () => {
  const counts: Record<string, number> = {
    你: 5000,
    好: 5000,
    醜: 50,
    你好: 800,
    好好: 900,
    好醜: 5,
    好好醜: 5,
    生日: 300,
    生日快樂: 0,
  };
  const split = likeliestWords({ has: (w) => w in counts, count: (w) => counts[w] ?? 0 });
  const words = (text: string) => split(text).map((p) => p.text);

  it("are the most common together, not the longest from the left", () => {
    expect(words("你好好醜")).toEqual(["你", "好好醜"]);
  });

  it("can be words that nobody counted, and characters no dictionary has", () => {
    expect(words("祝你生日快樂")).toEqual(["祝", "你", "生日快樂"]);
  });

  it("keep the runs between, and say where each stands", () => {
    expect(split("你好, OK喇")).toEqual([
      { text: "你好", start: 0, end: 2 },
      { text: ",", start: 2, end: 3 },
      { text: "OK", start: 4, end: 6 },
      { text: "喇", start: 6, end: 7 },
    ]);
    expect(split("")).toEqual([]);
  });

  it("cover a long line whole", () => {
    const line = "你好好醜生日快樂".repeat(20);
    expect(words(line).join("")).toBe(line);
  });
});

describe("a language's glossary", () => {
  const glossary: Glossary = {
    source: "test",
    lookUp: (text, at) => ({
      text: chars(text)[at]!,
      start: at,
      end: at + 1,
      reading: null,
      readings: [],
    }),
  };
  const simplified: Script = {
    id: "hans",
    name: "Simplified",
    share: (text) => (text.includes("说") ? 1 : 0),
    toLexicon: (text) => text.replaceAll("说", "説").replaceAll("X", "twice"),
    fromLexicon: (text) => text.replaceAll("説", "说"),
  };
  const language = (loadGlossary?: Language["loadGlossary"]) =>
    defineLanguage({
      apiVersion: API_VERSION,
      id: "l",
      name: "L",
      code: "yue",
      script: "hant",
      wordBreaks: "segmenter",
      clauseBreaks: /[\s\p{P}]/u,
      loadScripts: () => [simplified],
      ...(loadGlossary && { loadGlossary }),
    });

  it("is null for a language without one", async () => {
    expect(await loadGlossary(language())).toBeNull();
  });

  it("loads once, and again after it failed", async () => {
    const load = vi.fn(async () => glossary);
    load.mockRejectedValueOnce(new Error("offline"));
    const own = language(load);
    await expect(loadGlossary(own)).rejects.toThrow("offline");
    await loadGlossary(own);
    await loadGlossary(own);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("is asked in the dictionary's script, and answers in the text's own", async () => {
    const lookUp = vi.fn(glossary.lookUp);
    const found = await loadGlossary(language(() => ({ ...glossary, lookUp })));
    expect(found!.lookUp("小说", 1)).toMatchObject({ text: "说", start: 1, end: 2 });
    expect(lookUp).toHaveBeenLastCalledWith("小説", 1);
    // One that would change the text's length would point at the wrong characters.
    found!.lookUp("说X", 0);
    expect(lookUp).toHaveBeenLastCalledWith("说X", 0);
  });
});
