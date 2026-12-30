/// <reference types="node" />
// The tests read the subtitle files from disk, so they use Node; the library itself does not.
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { parseSubtitles } from "@typo-hero/core";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { spokenCues, toSrt } from "../scripts/clean";
import { breakLong, parseTranscript } from "../scripts/transcript";
import { films } from "../src/films";
import bulgarianSamples from "../src/index";

// In the app, subtitles load with fetch. Node's fetch cannot read files, so read them here.
beforeAll(() => {
  vi.stubGlobal("fetch", async (url: string) => new Response(await readFile(fileURLToPath(url))));
});
afterAll(() => vi.unstubAllGlobals());

describe("the Bulgarian sample library", () => {
  it("lists a track a film, each a video that credits its makers and its translator", async () => {
    const tracks = await bulgarianSamples.tracks();
    expect(tracks).toHaveLength(films.length);
    expect(new Set(tracks.map((t) => t.id)).size).toBe(tracks.length);
    for (const track of tracks) {
      expect(track.credits).toHaveLength(2);
      for (const credit of track.credits!) {
        expect(credit.url).toMatch(/^https:\/\/(commons\.wikimedia\.org\/wiki|youtu\.be)\/\S+$/);
        expect(credit.licence).toMatch(/^(CC BY|Public domain)/);
      }
    }
  });

  it("stores the videos that may be copied, and plays the others from YouTube", async () => {
    for (const { media } of await bulgarianSamples.tracks())
      if (media.kind === "url")
        expect((await readFile(fileURLToPath(media.url))).length).toBeGreaterThan(1e6);
      else expect(media).toMatchObject({ kind: "hosted", site: "youtube" });
  });

  it("has speech alone, in order and within each video", async () => {
    for (const [i, track] of (await bulgarianSamples.tracks()).entries()) {
      const cues = await parseSubtitles(await track.subtitles(), track.subtitleFormat);
      expect(cues.length, track.id).toBeGreaterThan(25);
      cues.forEach((cue, k) => {
        expect(cue.text, track.id).not.toMatch(/[[\]()]|https?:/);
        expect(cue.text, track.id).toMatch(/\p{Script=Cyrillic}/u);
        // Some captions have a Latin letter that looks like a Cyrillic one: "Кaк".
        expect(cue.text, track.id).not.toMatch(
          /\p{Script=Cyrillic}\p{Script=Latin}|\p{Script=Latin}\p{Script=Cyrillic}|\bA\b/u,
        );
        expect(cue.end, cue.text).toBeGreaterThan(cue.start);
        expect(cue.end, cue.text).toBeLessThanOrEqual(films[i]!.seconds);
        if (k) expect(cue.start, cue.text).toBeGreaterThanOrEqual(cues[k - 1]!.start);
      });
      for (const name of track.names ?? [])
        expect(cues.map((c) => c.text).join("\n"), track.id).toContain(name);
    }
  });
});

describe("reading a YouTube transcript", () => {
  it("fills in the times a transcript leaves out", () => {
    const cues = parseTranscript("[0:03] Ало?\n\n[0:04] [звънец]\n\n[1:02:10] Довиждане.\n");
    expect(cues).toEqual([
      { start: 3.5, end: 4.5, text: "Ало?" },
      { start: 4.5, end: 6.5, text: "[звънец]" },
      { start: 3730.5, end: 3732.5, text: "Довиждане." },
    ]);
  });

  it("gives each of two speakers a line", () => {
    const text = (t: string) => spokenCues(parseTranscript(`[0:01] ${t}`), {})[0]?.text;
    expect(text("Нали така? - [Жени] Точно така, да.")).toBe("- Нали така?\n- Точно така, да.");
    expect(text("[Попов] Окей ли сме? [всички] Да.")).toBe("- Окей ли сме?\n- Да.");
    expect(text("[будилник] - Изглежда млада")).toBe("Изглежда млада");
    expect(text("[скърцане] - [не се чува говор]")).toBeUndefined();
  });

  it("breaks a long caption near its middle, after punctuation if it can", () => {
    expect(breakLong("Да не си шушукаме.")).toBe("Да не си шушукаме.");
    expect(breakLong("никога с мъж, или с майка си, или с баща си...")).toBe(
      "никога с мъж, или с майка си,\nили с баща си...",
    );
    expect(breakLong("Един Господ знае какви последствия можеше да има")).toBe(
      "Един Господ знае какви\nпоследствия можеше да има",
    );
  });
});

describe("cleaning captions", () => {
  const cue = (start: number, text: string) => ({ start, end: start + 1, text });

  it("keeps what is said, without sounds, speakers' names or credits", () => {
    const cues = [
      cue(0, "[звънец]"),
      cue(1, "ИВАН: Ало? [пауза]"),
      cue(2, "- МАРИЯ: Кой е?\n- (шепне) Аз съм."),
      cue(3, "Край"),
    ];
    expect(spokenCues(cues, { skip: ["Край"] }).map((c) => c.text)).toEqual([
      "Ало?",
      "- Кой е?\n- Аз съм.",
    ]);
  });

  it("joins a caption that comes twice", () => {
    expect(spokenCues([cue(0, "Ела."), cue(1, "Ела. [смях]"), cue(9, "Ела.")], {})).toEqual([
      { start: 0, end: 2, text: "Ела." },
      { start: 9, end: 10, text: "Ела." },
    ]);
  });

  it("leaves out the closing credits", () => {
    expect(spokenCues([cue(0, "Ела."), cue(5, "Автор")], { until: 5 })).toHaveLength(1);
  });

  it("evens out badly cut lines, but not two speakers'", () => {
    const text = (t: string) => spokenCues([cue(0, t)], {})[0]!.text;
    expect(text("Една от идеите, изразена от френския държавник Жан\nМоне")).toBe(
      "Една от идеите, изразена от\nфренския държавник Жан Моне",
    );
    expect(text("Казвам ти,\nЕмо...")).toBe("Казвам ти,\nЕмо...");
    const both = "- Какво виждаш отляво, когато стоиш до мен тук?\n- Нищо.";
    expect(text(both)).toBe(both);
  });

  it("applies corrections, and says when one no longer fits", () => {
    const corrections = [{ wrong: "до ги", right: "да ги" }];
    expect(spokenCues([cue(0, "до ги видиш")], { corrections })[0]!.text).toBe("да ги видиш");
    expect(() => spokenCues([cue(0, "Ела.")], { corrections })).toThrow("до ги");
  });

  it("writes SRT", () => {
    expect(toSrt([cue(3661.5, "Ела.")])).toBe("1\n01:01:01,500 --> 01:01:02,500\nЕла.\n");
  });
});
