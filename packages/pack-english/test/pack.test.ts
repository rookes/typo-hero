import {
  applyEdit,
  buildSession,
  DIFFICULTIES,
  candidates,
  checkRule,
  createRandom,
  factors,
  judgeEdit,
  loadPack,
  missingNeeds,
  prepareTrack,
  R,
  rateChange,
  type Cue,
  type Standard,
} from "@typo-hero/core";
import { beforeAll, describe, expect, it } from "vitest";
import english, { americanSpelling, britishSpelling, englishLanguage } from "../src/index";

let setup: Awaited<ReturnType<typeof loadPack>>;
let ctx: ReturnType<typeof prepareTrack>;
beforeAll(async () => {
  setup = await loadPack(english);
  ctx = prepareTrack(setup, []);
});

/** Every line the pack could show for `text`, playing by a standard. */
const shownUnder = async (standard: Standard | null, text: string) => {
  const under = prepareTrack(await loadPack(english, { standard }), []);
  return candidates(cue(text), under, createRandom(1)).map((e) => applyEdit(text, e));
};

const cue = (text: string): Cue => ({ text, start: 0, end: 4 });
const shown = (text: string, rule?: string) =>
  candidates(cue(text), ctx, createRandom(1), {
    rules: rule ? english.rules.filter((r) => r.id === rule) : undefined,
  }).map((e) => applyEdit(text, e));

describe("the English pack", () => {
  it("every rule does what its examples say", () => {
    for (const rule of english.rules) expect(checkRule(rule, ctx), rule.id).toEqual([]);
  });

  it("knows common words and contractions", () => {
    const lex = ctx.lexicon;
    for (const word of ["the", "there", "running", "they're", "it’s", "I'm", "ain't", "dog's"])
      expect(lex.has(word), word).toBe(true);
    expect(lex.has("teh")).toBe(false);
    expect(lex.freq("the")).toBeGreaterThan(lex.freq("aardvark"));
  });

  it("changes nothing in a name, but may in words that hold it", () => {
    const withNames = (names: string[], text: string) =>
      candidates(cue(text), prepareTrack(setup, [], names), createRandom(1)).map((e) =>
        applyEdit(text, e),
      );
    const text = "I met Mary there.";
    const [before, after] = [withNames([], text), withNames(["Mary"], text)];
    const gone = before.filter((line) => !after.includes(line));
    expect(gone).toContain("I met Marry there.");
    for (const line of gone) expect(line).toMatch(/there\.$/);
    expect(after).toContain("I met Mary their.");
    // Neither its letters, nor the spaces that make it a word.
    expect(before).toContain("I met Mry there.");
    for (const line of after) expect(line).toMatch(/\bMary\b/);
    expect(withNames(["Ther"], text)).toEqual(before);
  });

  it("knows which words are written with a capital", () => {
    const lex = ctx.lexicon;
    for (const word of ["I", "English", "Monday", "John", "TV", "café"])
      expect(lex.has(word), word).toBe(true);
    for (const word of ["english", "monday"]) expect(lex.has(word), word).toBe(false);
    // "I" is among the commonest words, and so is "Will" starting a sentence.
    const rarity = (w: string) => ctx.measures.encode("rarity", w);
    expect(rarity("I")).toBe(0);
    expect(rarity("Will")).toBe(rarity("will"));
  });

  it("measures how alike words sound", () => {
    const { measures } = ctx;
    expect(measures.get("sound").id).toBe("cmu-phonemes");
    expect(measures.distance("sound", "there", "their")).toBe(0);
    expect(measures.distance("sound", "They’re", "there")).toBe(0);
    expect(measures.distance("sound", "then", "than")).toBeCloseTo(1 / 3);
    expect(measures.distance("sound", "there", "cat")).toBe(1);
    const sameAsWeek = measures.similar("week", { sound: 0 }).map((s) => s.word);
    expect(sameAsWeek).toContain("weak");
    const nearThen = measures.similar("then", { sound: 0.34 }).map((s) => s.word);
    expect(nearThen).toEqual(expect.arrayContaining(["than", "den", "ten"]));
  });

  it("measures how alike spellings look", () => {
    const sight = (a: string, b: string) => ctx.measures.distance("sight", a, b);
    expect(ctx.measures.get("sight").id).toBe("english-sight");
    // A doubled letter or a swap is cheaper than a new letter, and a lookalike than a stranger.
    expect(sight("but", "buut")).toBeLessThan(sight("but", "bust"));
    expect(sight("the", "teh")).toBeLessThan(sight("the", "tge"));
    expect(sight("once", "onee")).toBeLessThan(sight("once", "onze"));
    // The same change counts for more in a short word, but no more past four letters.
    expect(sight("but", "bdt")).toBeGreaterThan(sight("butterfly", "bdtterfly"));
    expect(sight("four", "fnur")).toBe(sight("beautiful", "beautmful"));
    expect(sight("same", "same")).toBe(0);
  });

  it("measures how alike any spellings would sound, made-up words included", () => {
    const key = (a: string, b: string) => ctx.measures.distance("sound-key", a, b);
    expect(key("but", "buut")).toBe(0);
    // A silent final "e" is no vowel sound, so homophones match.
    expect(key("there", "their")).toBe(0);
    expect(key("made", "maid")).toBe(0);
    expect(key("table", "tabel")).toBe(0);
    // Another reading counts too: "thier" can be read like "there".
    expect(key("there", "thier")).toBe(0);
    expect(key("but", "bust")).toBeGreaterThan(0);
    // "bdt" has the same consonants, but no vowel to read it with.
    expect(key("but", "bdt")).toBeGreaterThan(key("but", "bust"));
  });

  it("rates a spelling slip by how plausible it is and how alike it looks and sounds", () => {
    const rate = (now: string) =>
      rateChange(
        cue("But I said no."),
        { start: 0, end: 3, replacement: now, kind: "spelling" },
        ctx,
      );
    const reasons = (now: string) =>
      rate(now).difficultyParts.map((p) => [p.why, Math.sign(p.amount)]);
    // A real word that looks different; a non-word that looks and sounds alike; neither.
    expect(reasons("Bust")).toEqual(
      expect.arrayContaining([
        ["still a real word", 1],
        ["looks different", -1],
      ]),
    );
    expect(reasons("Buut")).toEqual(
      expect.arrayContaining([
        ["not a word", -1],
        ["looks alike", 1],
        ["sounds alike", 1],
      ]),
    );
    expect(reasons("Bdt")).toEqual(
      expect.arrayContaining([
        ["not a word", -1],
        ["looks different", -1],
        ["sounds different", -1],
      ]),
    );
    expect(rate("Buut").difficulty).toBeGreaterThan(rate("Bdt").difficulty);
  });

  it("rates spelling slips with factor settings that tools can change", async () => {
    const pack = {
      ...english,
      kinds: english.kinds.map((k) =>
        k.id === "spelling"
          ? { ...k, difficulty: [2.5, R.use(factors.stillAWord, { ifWord: 3 })] }
          : k,
      ),
    };
    const tuned = prepareTrack(await loadPack(pack), []);
    const change = { start: 0, end: 3, replacement: "Bust", kind: "spelling" };
    const before = rateChange(cue("But I said no."), change, ctx);
    const after = rateChange(cue("But I said no."), change, tuned);
    expect(before.difficultyParts).toContainEqual({ why: "still a real word", amount: 0.6 });
    expect(after.difficultyParts).toContainEqual({ why: "still a real word", amount: 3 });
    // Each typo carries what its factors read, so tools can re-rate it without reading again.
    expect(before.factorValues).toMatchObject({ stillAWord: 1, wordLength: 3 });
    expect(before.factorValues.looksAlike).toBeGreaterThan(0);
  });

  it("gives long words no extra likeness, and notices a word's first and last letters", () => {
    const rate = (text: string, was: string, now: string) =>
      rateChange(cue(text), { start: 0, end: was.length, replacement: now, kind: "spelling" }, ctx);
    expect(rate("beautiful day", "beautiful", "beautmful").difficulty).toBeLessThan(
      rate("But I said no.", "But", "Buut").difficulty,
    );
    const whys = (text: string, was: string, now: string) =>
      rate(text, was, now).difficultyParts.map((p) => p.why);
    expect(whys("hello there", "hello", "jello")).toContain("first letter");
    expect(whys("the end", "the", "teh")).toContain("last letter");
    expect(whys("hello there", "hello", "helo")).not.toContain("first letter");
  });

  it("rates short, common dropped words as harder", () => {
    const text = "I want a drink and that is all.";
    // "a" is the commonest word in these subtitles, and the shortest.
    const track = prepareTrack(setup, [cue(text), cue("A cat, a dog and a bird.")]);
    const drop = (word: string) => {
      const start = text.indexOf(` ${word} `) + 1;
      const change = { start, end: start + word.length + 1, replacement: "", kind: "dropped" };
      return rateChange(cue(text), change, track);
    };
    expect(drop("a").difficultyParts.map((p) => p.why)).toEqual(
      expect.arrayContaining(["shorter word", "common word"]),
    );
    expect(drop("a").difficulty).toBeGreaterThan(drop("that").difficulty);
  });

  it("rates sound-alikes that sound exactly the same as harder", () => {
    const rate = (text: string, start: number, end: number, now: string) =>
      rateChange(cue(text), { start, end, replacement: now, kind: "sound-alike" }, ctx).difficulty;
    expect(rate("Put it there.", 7, 12, "their")).toBeGreaterThan(
      rate("Bigger than me.", 7, 11, "then"),
    );
  });

  it("offers only common words that sound the same", () => {
    expect(shown("It was a long week.", "same-sound")).toEqual(["It was a long weak."]);
    expect(shown("I knew it.", "same-sound")).toContain("I new it.");
    expect(shown("I knew it.", "same-sound")).not.toContain("I gnu it.");
  });

  it("rates a slip that leaves a real word as harder", () => {
    const all = candidates(cue("I came from home."), ctx, createRandom(1), {
      rules: english.rules.filter((r) => r.id === "swapped-letters"),
    });
    const form = all.find((e) => applyEdit("I came from home.", e) === "I came form home.")!;
    const frmo = all.find((e) => applyEdit("I came from home.", e) === "I came frmo home.")!;
    expect(form.difficulty).toBeGreaterThan(frmo.difficulty);
    expect(form.difficultyParts.map((p) => p.why)).toContain("still a real word");
  });

  it("rates a slip that leaves a much rarer word as easier", () => {
    const all = candidates(cue("Around the world."), ctx, createRandom(1), {
      rules: english.rules.filter((r) => r.id === "dropped-letter"),
    });
    const wold = all.find((e) => applyEdit("Around the world.", e) === "Around the wold.")!;
    expect(wold.difficultyParts).toContainEqual({ why: "much rarer word", amount: -0.5 });
  });

  it("keeps the line's apostrophes and capitals", () => {
    expect(shown("They’re here.", "same-sound")).toContain("Their here.");
    expect(shown("Their dog’s bed.", "same-sound")).toContain("They’re dog’s bed.");
    expect(shown("THEN WHAT?", "confused-words")).toContain("THAN WHAT?");
  });

  it("plants any change to what was said, even one that leaves correct English", () => {
    // Subtitles record speech: "I think he's right" is a typo if the speaker said "that".
    expect(shown("I think that he's right.", "dropped-word")).toContain("I think he's right.");
    expect(shown("She knew that it was wrong.", "repeated-word")).toContain(
      "She knew that that it was wrong.",
    );
  });

  it("treats spellings that sound the same as one word, unless a standard says otherwise", async () => {
    // With no standard, color and colour are both right, so neither is planted as a typo.
    expect(await shownUnder(null, "The colour red.")).not.toContain("The color red.");
    expect(await shownUnder(britishSpelling, "The colour red.")).toContain("The color red.");
    expect(await shownUnder(null, "We traveled far.")).not.toContain("We travelled far.");
    expect(await shownUnder(americanSpelling, "We traveled far.")).toContain("We travelled far.");
    // Under American spelling, "colour" is already wrong: changing it to "color" fixes the
    // line, so it is not planted as a typo.
    expect(await shownUnder(americanSpelling, "The colour red.")).not.toContain("The color red.");
    // Toward and towards sound different, so dropping the s is a typo by default.
    expect(await shownUnder(null, "We walked towards the car.")).toContain(
      "We walked toward the car.",
    );
    // Straight and curly apostrophes write the same contraction, so swapping them is no typo.
    expect(await shownUnder(null, "It's here.")).not.toContain("It’s here.");
  });

  it("accepts a fix in any spelling the standard allows", async () => {
    const typo = {
      original: "The colour red.",
      shown: "The colpur red.",
      edit: { start: 7, end: 8, replacement: "p" },
    };
    const none = (await loadPack(english)).standard;
    const us = (await loadPack(english, { standard: americanSpelling })).standard;
    expect(judgeEdit(typo, "The color red.", null, none.same).fixed).toBe(true);
    expect(judgeEdit(typo, "The color red.", null, us.same).fixed).toBe(false);
    expect(us.rejects("colour") && !us.rejects("color")).toBe(true);
  });

  it("has every measure it needs, and its standards name its language", async () => {
    expect(missingNeeds(english, (await loadPack(english)).measures)).toEqual([]);
    for (const s of [americanSpelling, britishSpelling])
      expect(s.language).toBe(englishLanguage.id);
  });

  it("does not drop the first word of a sentence", () => {
    expect(shown("The cat sat. The end.", "dropped-word")).toEqual([]);
    expect(shown("Go to it.", "dropped-word")).toEqual(["Go it.", "Go to."]);
  });

  it("gives every typo a rating from 1 to 5 and a kind the pack lists", () => {
    const kinds = new Set(english.kinds.map((k) => k.id));
    for (const text of [
      "Well, I think they're right about it.",
      "Go to the shop on Monday, then come home!",
    ]) {
      const all = candidates(cue(text), ctx, createRandom(2));
      expect(new Set(all.map((e) => e.kind))).toEqual(kinds);
      for (const e of all) {
        expect(e.difficulty).toBeGreaterThanOrEqual(1);
        expect(e.difficulty).toBeLessThanOrEqual(5);
        expect(kinds.has(e.kind)).toBe(true);
      }
    }
  });

  it("builds a session quickly", async () => {
    const lines = [
      "Where are you going?",
      "I told you, I'm going to the shop.",
      "Then I'll come with you.",
      "It's too late for that now.",
      "Their car was parked over there.",
    ];
    const cues = Array.from({ length: 300 }, (_, i) => ({
      start: i * 3,
      end: i * 3 + 2.5,
      text: lines[i % lines.length]!,
    }));
    const started = Date.now();
    const session = await buildSession([{ id: "t", cues }], english, {
      difficulty: DIFFICULTIES[1],
      clips: 10,
      typoRate: 0.5,
      seed: 4,
    });
    expect(Date.now() - started).toBeLessThan(2000);
    const planted = session.clips.flatMap((c) => c.lines.filter((l) => l.edit));
    expect(planted.length).toBeGreaterThan(10);
  });
});
