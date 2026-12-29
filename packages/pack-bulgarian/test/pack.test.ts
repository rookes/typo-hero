import {
  applyEdit,
  buildSession,
  candidates,
  checkRule,
  createRandom,
  type Cue,
  DIFFICULTIES,
  gradeMarks,
  judgeEdit,
  loadPack,
  markTypos,
  markUnitOf,
  missingNeeds,
  prepareTrack,
  spotsOf,
  type Standard,
} from "@typo-hero/core";
import { beforeAll, describe, expect, it } from "vitest";
import bulgarian, { netflixBulgarian } from "../src/index";
import { segmentBulgarian } from "../src/language";
import counts from "../data/counts.json";
import wiktionary from "../data/wiktionary.json";
import words from "../data/words.json";

let ctx: ReturnType<typeof prepareTrack>;
let setup: Awaited<ReturnType<typeof loadPack>>;
beforeAll(async () => {
  setup = await loadPack(bulgarian);
  ctx = prepareTrack(setup, []);
});

const cue = (text: string): Cue => ({ text, start: 0, end: 4 });
const shown = (text: string, rule?: string) =>
  candidates(cue(text), ctx, createRandom(1), {
    rules: rule ? bulgarian.rules.filter((r) => r.id === rule) : undefined,
  }).map((e) => applyEdit(text, e));
const shownUnder = async (standard: Standard | null, text: string) => {
  const under = prepareTrack(await loadPack(bulgarian, { standard }), []);
  return candidates(cue(text), under, createRandom(1)).map((e) => applyEdit(text, e));
};

describe("the Bulgarian pack", () => {
  it("every rule does what its examples say", () => {
    for (const rule of bulgarian.rules) expect.soft(checkRule(rule, ctx), rule.id).toEqual([]);
  });

  it("has the measures it needs", () => {
    expect(missingNeeds(bulgarian, ctx.measures)).toEqual([]);
  });

  it("plants every kind of typo in ordinary subtitles, and quickly", async () => {
    const lines = [
      "Учителят дойде в училището с една нова книга.",
      "Знам, че си тук, но не мога да те видя.",
      "Така е по-добре, защото утре ще ходим на море.",
      "Може би трябва да се обадиш на Мария.",
      "Ела в понеделник, когато се върна от София.",
      "Не знам къде е отишла странната жена.",
    ];
    const cues = lines.concat(lines).map((text, i) => ({ text, start: i * 4, end: i * 4 + 3 }));
    const kinds = new Set<string>();
    const all = bulgarian.kinds.map((k) => k.id).filter((id) => id !== "style");
    for (let seed = 1; seed <= 20 && kinds.size < all.length; seed++) {
      const started = Date.now();
      const session = await buildSession([{ id: "t", cues }], bulgarian, {
        difficulty: DIFFICULTIES[2]!,
        typoRate: 1,
        seed,
      });
      for (const { edit } of session.clips.flatMap((c) => c.lines)) if (edit) kinds.add(edit.kind);
      expect(Date.now() - started).toBeLessThan(2000);
    }
    expect([...kinds].sort()).toEqual(all.sort());
  });

  it("offers no rude word that was not there", () => {
    const rude = /^(курв|кур|пут|шиб|еб|педераст|мангал)/;
    for (const text of ["Кура е болен.", "Пътят е дълъг.", "Още един курс.", "Шивачката е тук."])
      for (const line of shown(text, "same-sound"))
        for (const word of line.toLowerCase().split(/[^а-я]+/))
          if (!text.toLowerCase().includes(word)) expect(word).not.toMatch(rude);
  });
});

describe("the Bulgarian dictionary", () => {
  it("has files that line up word by word", () => {
    const own = words.words.split(" ");
    const more = wiktionary.words.split(" ");
    expect(own.length).toBeGreaterThan(150_000);
    expect(words.tags).toHaveLength(own.length);
    expect(wiktionary.stress).toHaveLength(own.length + more.length);
    expect(counts.counts.split(" ")).toHaveLength(own.length + more.length);
  });

  it("knows everyday words, and which are names", () => {
    const lex = ctx.lexicon;
    for (const word of ["не", "ѝ", "къде", "правим", "г-н", "по-добре", "България"])
      expect(lex.has(word), word).toBe(true);
    for (const word of ["незнам", "каде", "българия", "учителътя"])
      expect(lex.has(word), word).toBe(false);
    expect(lex.freq("не")).toBeGreaterThan(lex.freq("учител"));
  });

  it("knows full articles from short ones, and both from verbs, names and other words", () => {
    const { lexicon } = ctx;
    for (const word of ["учителят", "градът", "мъжът", "старият", "светът"])
      expect(lexicon.hasTag(word, "full-article"), word).toBe(true);
    for (const word of ["учителя", "града", "мъжа", "стария"])
      expect(lexicon.hasTag(word, "short-article"), word).toBe(true);
    for (const word of ["правят", "стоят", "познаят", "пият", "път", "лакът", "плът", "Германия"])
      expect(lexicon.hasTag(word, "full-article"), word).toBe(false);
    for (const word of ["кола", "моя", "жена", "Германия"])
      expect(lexicon.hasTag(word, "short-article"), word).toBe(false);
  });

  it("knows how people misspell words", () => {
    const wrong = (word: string) => ctx.lexicon.misspellingsOf(word).map((m) => m.text);
    expect(wrong("къде")).toContain("каде");
    expect(wrong("не знам")).toContain("незнам");
  });

  it("reads a hyphenated word as one word only when the dictionary has it", () => {
    const pieces = (text: string) => segmentBulgarian(text, ctx.lexicon).map((p) => p.text);
    expect(pieces("Г-н Петров е по-добре.")).toEqual(
      expect.arrayContaining(["Г-н", "Петров", "по-добре"]),
    );
    expect(pieces("София-Варна")).toEqual(["София", "-", "Варна"]);
  });
});

describe("the Bulgarian sound measure", () => {
  const sound = (a: string, b: string) => ctx.measures.distance("sound", a, b);

  it("hears the same word in spellings that are said the same", () => {
    const pairs = [
      ["град", "грат"],
      ["сграда", "зграда"],
      ["нощ", "ношт"],
      ["Щом", "штом"],
      ["шофьор", "шофйор"],
    ] as const;
    for (const [a, b] of pairs) expect(sound(a, b), `${a} ${b}`).toBe(0);
  });

  it("hears unstressed vowels blur, but not stressed ones", () => {
    expect(sound("отивам", "утивам")).toBeLessThan(0.1);
    expect(sound("хора", "хура")).toBeGreaterThan(0.2);
    expect(sound("рана", "ранна")).toBeLessThan(0.05);
    expect(sound("честно", "чесно")).toBeLessThan(0.05);
  });

  it("hears different words apart", () => {
    expect(sound("вода", "вота")).toBeGreaterThan(0.1);
    expect(sound("куче", "маса")).toBeGreaterThan(0.6);
  });

  it("finds words that sound alike", () => {
    const near = ctx.measures.similar("странна", { sound: 0.2 }).map((s) => s.word);
    expect(near).toContain("страна");
  });
});

describe("Bulgarian typos", () => {
  it("does not lengthen the article of a name or a counted noun", () => {
    expect(shown("Мелиса е тук.", "full-article")).toEqual([]);
    expect(shown("Купих три стола.", "full-article")).toEqual([]);
    expect(shown("Седна до стола.", "full-article")).toEqual(["Седна до столът."]);
  });

  it("changes nothing in a name the track lists", () => {
    const named = prepareTrack(setup, [], ["Невена"]);
    const lines = candidates(cue("Невена е там."), named, createRandom(1)).map((e) =>
      applyEdit("Невена е там.", e),
    );
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) expect(line).toMatch(/Невена/);
  });

  it("counts two forms of a number as right, with or without a standard", async () => {
    for (const standard of [null, netflixBulgarian])
      expect(await shownUnder(standard, "Имам единадесет книги.")).not.toContain(
        "Имам единайсет книги.",
      );
  });

  it("minds a title written in full only under the short titles standard", async () => {
    const text = "Тук е г-н Петров.";
    expect(await shownUnder(null, text)).not.toContain("Тук е господин Петров.");
    expect(await shownUnder(netflixBulgarian, text)).toContain("Тук е господин Петров.");
  });

  it("lets a player answer a lost space or comma, by editing the line or marking the gap", () => {
    const lines = [
      ["Не знам къде е.", "Незнам къде е."],
      ["Така е по-добре.", "Така е по добре."],
      ["Знам, че си тук.", "Знам че си тук."],
      ["Дойде, но въпреки че валеше.", "Дойде, но въпреки, че валеше."],
    ] as const;
    for (const [original, wrong] of lines) {
      const edit = candidates(cue(original), ctx, createRandom(1)).find(
        (e) => applyEdit(original, e) === wrong,
      )!;
      expect(edit, wrong).toBeTruthy();
      const line = { original, shown: wrong, edit };
      expect(judgeEdit(line, original), wrong).toEqual({ result: "catch", fixed: true });

      const { text, typos } = markTypos(original, [edit]);
      expect(text).toBe(wrong);
      for (const { need } of typos[0]!.answers) {
        const marks = new Set(need);
        const grade = gradeMarks(spotsOf(text), typos, marks, markUnitOf(bulgarian.language));
        expect(grade.perfect, wrong).toBe(true);
      }
    }
  });
});
