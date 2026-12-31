import {
  API_VERSION,
  DIFFICULTIES,
  defineGamePack,
  defineLanguage,
  defineLibrary,
  defineStandard,
} from "@typo-hero/core";
import realCantonese, { cantoneseStandards } from "@typo-hero/pack-cantonese";
import english, { englishStandards } from "@typo-hero/pack-english";
import { describe, expect, it, vi } from "vitest";
import {
  chosenPack,
  namedAt,
  prepare,
  prepareDaily,
  prepareParticleDaily,
  prepareTrial,
  rateSource,
  type Source,
  defaultStandardFor,
  hasParticleDaily,
  languagePacks,
  librariesFor,
  needsConnection,
  showsPicture,
  startingStandard,
  trackSource,
  warmUp,
} from "../src/lib/prepare";
import { setUpApp, type AppSetup } from "../src/lib/app";

setUpApp({
  packs: [english, realCantonese],
  standards: [...englishStandards, ...cantoneseStandards],
  libraries: [],
  players: [],
  themes: [{ id: "plain" } as AppSetup["themes"][number]],
});

describe("warming up", () => {
  it("tries the rules on a few of their own examples, once, and never fails", async () => {
    const lines: string[] = [];
    const [rule] = english.rules;
    const examples = Object.fromEntries([..."abcdefghij"].map((ch) => [`${ch} line`, []]));
    const pack = (change: () => never[]) =>
      defineGamePack({
        ...english,
        language: defineLanguage({ ...english.language, id: `warm-${lines.length}` }),
        rules: [{ ...rule!, examples, change }],
      });
    const counted = pack(() => (lines.push("tried"), []));
    await warmUp(counted, null);
    const first = lines.length;
    expect(first).toBeGreaterThan(0);
    await warmUp(counted, null);
    expect(lines).toHaveLength(first);
    const broken = pack(() => {
      throw new Error("no good");
    });
    await expect(warmUp(broken, null)).resolves.toBeUndefined();
  });
});

const cantonese = defineGamePack({
  ...english,
  id: "cantonese",
  name: "Cantonese",
  language: defineLanguage({
    ...english.language,
    id: "cantonese",
    name: "Cantonese",
    code: "yue-Hant-HK",
  }),
});

describe("the languages offered", () => {
  const samples = (language: string) =>
    defineLibrary({
      apiVersion: API_VERSION,
      id: `samples-${language}`,
      name: "Samples",
      language,
      credits: [],
      tracks: async () => [],
    });

  it("are the packs with samples, in the order they are listed", () => {
    const both = [samples("yue-Hant-HK"), samples("en")];
    expect(languagePacks([english, cantonese], both)).toEqual([english, cantonese]);
    expect(languagePacks([english, cantonese], [samples("en")])).toEqual([english]);
    // With no samples at all, every pack, for the player's own files.
    expect(languagePacks([english, cantonese], [])).toEqual([english, cantonese]);
    expect(librariesFor(cantonese, [english, cantonese], both)).toEqual([both[0]]);
  });

  it("start from the one the player chose, or the first", () => {
    expect(chosenPack("cantonese", [english, cantonese])).toBe(cantonese);
    expect(chosenPack(undefined, [english, cantonese])).toBe(english);
    expect(chosenPack("cantonese", [english])).toBe(english);
    expect(chosenPack(undefined, [])).toBeNull();
  });
});

describe("media", () => {
  it("shows a picture for videos and video sites, and needs a connection for sites", () => {
    expect(showsPicture({ kind: "hosted", site: "youtube", id: "x" })).toBe(true);
    expect(showsPicture({ kind: "url", url: "a.mp4", type: "video" })).toBe(true);
    expect(showsPicture({ kind: "url", url: "a.mp3", type: "audio" })).toBe(false);
    expect(needsConnection({ kind: "hosted", site: "youtube", id: "x" })).toBe(true);
    expect(needsConnection({ kind: "url", url: "a.mp3", type: "audio" })).toBe(false);
  });
});

describe("the standard to start on", () => {
  const style = (id: string, byDefault = false) =>
    defineStandard({
      apiVersion: API_VERSION,
      id,
      name: id,
      language: "cantonese",
      about: "A style.",
      ...(byDefault && { byDefault }),
    });
  const [main, other] = [style("main", true), style("other")];
  const list = [other, main, { ...main, id: "english-us", language: "english", byDefault: false }];

  it("is the language's default until the player chooses", () => {
    expect(defaultStandardFor(cantonese, list)).toBe(main);
    expect(defaultStandardFor(english, list)).toBeNull();
    expect(startingStandard(cantonese, undefined, list)).toBe(main);
  });

  it("is what they chose, including none", () => {
    expect(startingStandard(cantonese, "other", list)).toBe(other);
    expect(startingStandard(cantonese, null, list)).toBeNull();
    // A choice that has gone starts over on the default.
    expect(startingStandard(cantonese, "gone", list)).toBe(main);
  });
});

describe("getting a game ready", () => {
  // Sixty lines of ten words, spoken at about three words a second.
  const words = "the old house stood by the river where nobody went after dark".split(" ");
  const time = (s: number) => new Date(s * 1000).toISOString().slice(11, 23).replace(".", ",");
  const srt = Array.from({ length: 60 }, (_, i) => {
    const text = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
      .map((k) => words[(i * 5 + k) % words.length])
      .join(" ");
    return `${i + 1}\n${time(i * 4)} --> ${time(i * 4 + 3.2)}\n${text}.\n`;
  }).join("\n");
  const source: Source = {
    id: "story",
    title: "A story",
    language: "en",
    media: { kind: "none" },
    subtitles: async () => srt,
    format: "srt",
  };
  const day = {
    daily: "climb",
    language: "english",
    key: "2026-12-20",
    number: 2,
    seed: 77,
    practice: false,
  } as const;

  it("plays with the pack a source names, or its language's own", async () => {
    // One that only ever drops words, so its typos show whose rules were used.
    const only = { dropped: 100 };
    const own = defineGamePack({ ...english, levelMix: [only, only, only, only, only] });
    const kinds = async (from: Source) => {
      const difficulty = DIFFICULTIES[0];
      const choices = { mode: "proof", difficulty, clips: 0, standard: null, seed: 1 } as const;
      const game = await prepare(from, choices);
      if (game.mode !== "proof") throw new Error("not a Proof");
      const typos = game.proof.segments.flatMap((s) => s.lines.flatMap((line) => line.typos));
      return { pack: game.pack, kinds: new Set(typos.map((t) => t.kind)) };
    };
    expect(await kinds({ ...source, pack: own })).toEqual({
      pack: own,
      kinds: new Set(["dropped"]),
    });
    const usual = await kinds(source);
    expect(usual.pack).toBe(english);
    expect(usual.kinds.size).toBeGreaterThan(1);
  });

  it("gives everyone the same daily climb: a few segments, each with something to find", async () => {
    const climb = async (seed: number) => {
      const game = await prepareDaily([source], { ...day, seed });
      if (game.mode !== "proof") throw new Error("not a Proof");
      return game;
    };
    const [first, again, other] = [await climb(77), await climb(77), await climb(78)];
    const plan = ({ proof }: typeof first) => proof.segments.map((s) => [s.text, s.level]);
    expect(first.daily).toMatchObject({ number: 2 });
    expect(first.proof.segments.length).toBeGreaterThanOrEqual(7);
    expect(first.proof.segments.length).toBeLessThanOrEqual(12);
    expect(first.proof.segments.every((s) => s.typos.length > 0)).toBe(true);
    expect(plan(again)).toEqual(plan(first));
    expect(plan(other)).not.toEqual(plan(first));
  });

  it("gives everyone the same final particle daily, whatever they have named", async () => {
    const endings = ["啦", "喇", "㗎", "呀", "啊", "嘅", "咩", "囉", "喎", "吖", "呢", "㗎喇"];
    const said = Array.from(
      { length: 60 },
      (_, i) =>
        `${i + 1}\n${time(i * 3)} --> ${time(i * 3 + 2)}\n${"一二三四五"[i % 5]}佢返屋企${endings[i % endings.length]}\n`,
    ).join("\n");
    const story = (id: string): Source => ({
      ...source,
      id,
      title: id,
      language: "yue-Hant-HK",
      media: { kind: "hosted", site: "youtube", id },
      subtitles: async () => said,
    });
    const stories = ["a", "b", "c", "d"].map(story);
    const daily = (seed: number, number = 1) =>
      prepareParticleDaily(stories, {
        ...day,
        daily: "particles",
        language: "cantonese",
        seed,
        number,
      });
    const round = async (seed: number) => {
      const game = await daily(seed);
      if (game.mode !== "last-word") throw new Error("not a round of Last Word");
      return { game, plan: [game.source.id, ...game.round.lines.map((l) => l.index)] };
    };
    const first = await round(77);
    expect(first.game.round.lines).toHaveLength(10);
    expect(first.game.daily?.daily).toBe("particles");

    const named = Object.fromEntries(
      endings.slice(0, 8).map((p) => [p, { named: 5, missed: false }]),
    );
    const stored = JSON.stringify({
      version: 1,
      standards: { [first.game.choices.standard!]: named },
    });
    vi.stubGlobal("localStorage", { getItem: () => stored, setItem: () => undefined });
    try {
      const second = await round(77);
      expect(second.plan).toEqual(first.plan);
      // The history is still there, for the round to add to.
      expect(second.game.history).toEqual(named);
    } finally {
      vi.unstubAllGlobals();
    }
    expect((await round(123456789)).plan).not.toEqual(first.plan);

    // The stories take turns.
    const turns = [1, 2, 3, 4, 5, 0].map(async (number) => (await daily(77, number)).source.id);
    expect(await Promise.all(turns)).toEqual(["a", "b", "c", "d", "a", "d"]);
  });

  it("asks about the lines a track names, from the library to the game", async () => {
    const at = (s: number) => `00:0${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")},000`;
    const text = Array.from(
      { length: 20 },
      (_, i) => `${i + 1}\n${at(i * 3)} --> ${at(i * 3 + 2)}\n佢第${i + 1}次返屋企啦\n`,
    ).join("\n");
    const { format, language: _, ...track } = source;
    const library = { language: "yue-Hant-HK" } as Parameters<typeof trackSource>[0];
    const own: Parameters<typeof trackSource>[1] = {
      ...track,
      media: { kind: "hosted", site: "youtube", id: "a" },
      subtitles: async () => text,
      subtitleFormat: format!,
    };
    expect(trackSource(library, own)).not.toHaveProperty("askAt");
    const asked = trackSource(library, { ...own, askAt: [9, 15, 48] });
    const game = await prepareParticleDaily([asked], { ...day, daily: "particles", number: 1 });
    if (game.mode !== "last-word") throw new Error("not a round of Last Word");
    expect(game.round.lines.map((l) => l.index)).toEqual([3, 5, 16]);
  });

  it("takes a track's names from the library to the game", async () => {
    const { format, language: _, ...track } = source;
    const library = { language: "yue" } as Parameters<typeof trackSource>[0];
    const text = Array.from({ length: 24 }, (_, i) => {
      const at = (s: number) => `00:0${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")},000`;
      return `${i + 1}\n${at(i * 3)} --> ${at(i * 3 + 2)}\n大雄大雄大雄大雄\n`;
    }).join("\n");
    const own = { ...track, subtitles: async () => text, subtitleFormat: format! };
    const typosWith = async (names?: string[]) => {
      const game = await prepareDaily(
        [trackSource(library, { ...own, ...(names && { names }) })],
        day,
      );
      if (game.mode !== "proof") throw new Error("not a Proof");
      const edits = game.proof.segments.flatMap((s) => s.lines.flatMap((l) => l.typos));
      // Every typo that writes one of its characters as another.
      return edits.filter((e) => e.end > e.start && e.replacement).length;
    };
    expect(await typosWith()).toBeGreaterThan(0);
    expect(await typosWith(["大雄"])).toBe(0);
  });

  it("takes how hard a track is to hear from the library to the game", async () => {
    const { format: _format, language: _, ...track } = source;
    const library = { language: "yue" } as Parameters<typeof trackSource>[0];
    expect(trackSource(library, track)).not.toHaveProperty("hardToHear");
    expect(trackSource(library, { ...track, hardToHear: 0.5 }).hardToHear).toBe(0.5);
    // A track cut to size goes the same way.
    expect(trackSource(library, { ...track, playWhole: true }).playWhole).toBe(true);
    const ratings = async (hardToHear: number) => {
      const game = await prepareDaily([{ ...source, hardToHear }], day);
      if (game.mode !== "proof") throw new Error("not a Proof");
      return game.proof.segments.map((s) => s.rating);
    };
    expect(await ratings(1)).not.toEqual(await ratings(0));
  });

  it("keeps to a track's scenes in every mode, from the library to the game", async () => {
    // Six scenes of ten lines.
    const scenes = Array.from({ length: 6 }, (_, i) => ({ start: i * 40, title: `Show ${i}` }));
    const library = { language: "en" } as Parameters<typeof trackSource>[0];
    const { format, language, ...track } = source;
    const reel = trackSource(library, { ...track, subtitleFormat: format!, scenes });
    expect(reel).toMatchObject({ language, scenes });
    const shows = (lines: readonly { start: number }[]) =>
      new Set(lines.map((l) => namedAt(reel, l.start).title)).size;

    const [easy, , hard] = DIFFICULTIES;
    const choices = { difficulty: hard, clips: 5, standard: null, seed: 3 };
    const runs = [await prepare(reel, { ...choices, mode: "rush" }), await prepareTrial(reel)];
    for (const game of runs) {
      if (game.mode !== "rush" && game.mode !== "trial") throw new Error("not a run");
      for (let i = 0; i < game.rush.sections; i++)
        expect(shows(game.rush.lines.filter((l) => l.section === i))).toBe(1);
    }
    const own = await prepare(reel, { ...choices, difficulty: easy, mode: "proof" });
    for (const game of [await prepareDaily([reel], day), own]) {
      if (game.mode !== "proof") throw new Error("not a Proof");
      for (const segment of game.proof.segments) expect(shows(segment.lines)).toBe(1);
    }
    const clips = await prepare(reel, { ...choices, mode: "clips" });
    if (clips.mode !== "clips") throw new Error("not Clips");
    for (const clip of clips.game.clips) expect(shows(clip.lines)).toBe(1);
    const hunt = await prepare(reel, { ...choices, mode: "hunt" });
    if (hunt.mode !== "hunt") throw new Error("not a Hunt");
    expect(shows(hunt.hunt.page.lines)).toBe(1);
  });

  it("offers the final particle daily where the house style has a particle chart", async () => {
    expect(await hasParticleDaily(chosenPack("cantonese")!)).toBe(true);
    expect(await hasParticleDaily(chosenPack("english")!)).toBe(false);
  });

  it("builds a trial with a section for each difficulty", async () => {
    const game = await prepareTrial(source);
    if (game.mode !== "trial") throw new Error("not a trial");
    expect(game.rush.sections).toBe(DIFFICULTIES.length);
    const { lines } = game.rush;
    expect(lines[0]!.pause).toBe(Infinity);
    expect(lines.at(-1)!.pause).toBe(0);
  });

  it("rates the clip the same before and during a game", async () => {
    const before = await rateSource(source);
    const choices = {
      mode: "rush",
      difficulty: DIFFICULTIES[0],
      clips: 5,
      standard: null,
      seed: 1,
    } as const;
    expect((await prepare(source, choices)).clip).toEqual(before);
    expect(before.rating).toBeGreaterThanOrEqual(1);
    expect(before.rating).toBeLessThanOrEqual(5);
  });
});
