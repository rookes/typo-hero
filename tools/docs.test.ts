// The guides quote real code. These tests fail if a quote drifts from the code it shows.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) =>
  readFileSync(new URL(`../${path}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

/** The code blocks of a markdown file. */
const blocks = (markdown: string) =>
  [...markdown.matchAll(/```ts\n([\s\S]*?)```/g)].map((m) => m[1]!.trimEnd());

describe("docs/write-a-language-pack.md", () => {
  const guide = blocks(read("docs/write-a-language-pack.md"));

  it("quotes the dropped-word rule exactly", () => {
    const quote = guide.find((b) => b.startsWith("export const droppedWord"))!;
    expect(read("packages/pack-english/src/game/rules/words.ts")).toContain(quote);
  });

  it("quotes the spelling-slip difficulty exactly", () => {
    const quote = guide.find((b) => b.startsWith("export const spellingDifficulty"))!;
    expect(read("packages/pack-english/src/game/rules/spelling.ts")).toContain(quote);
  });

  it("quotes the English factor exactly", () => {
    const quote = guide.find((b) => b.startsWith("export const soundsTheSame"))!;
    expect(read("packages/pack-english/src/game/factors.ts")).toContain(quote);
  });

  it("quotes the English language exactly", () => {
    const quote = guide.find((b) => b.startsWith("export const englishLanguage"))!;
    expect(read("packages/pack-english/src/language/index.ts")).toContain(quote);
  });
});
