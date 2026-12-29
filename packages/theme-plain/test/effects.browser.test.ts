// These tests run in Chromium (Vitest browser mode), because they draw real animations.
import {
  createGameEvents,
  type Edit,
  type GameEventMap,
  type GameEvents,
  type PlayLine,
} from "@typo-hero/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { attachEffects, LINGER, MOTION } from "../src/effects";
import { decorations } from "../src/style";

// "presently" shown as "presnetly": the typo is the letters "ne", at 25 and 26.
const original = "My aunt will be down presently,";
const shown = "My aunt will be down presnetly,";
const line = { original, shown } as PlayLine;
const edit = { start: 25, end: 27, replacement: "ne" } as Edit;
const aunt = { from: 3, to: 7 };

let host: HTMLElement;
let events: GameEvents;
let detach: () => void;

const emit = <K extends keyof GameEventMap>(name: K, event: Partial<GameEventMap[K]> = {}) =>
  events.emit(name, { line, edit, ...event } as GameEventMap[K]);

const part = (name: string) => host.querySelector<HTMLElement>(`[data-part="${name}"]`)!;
const letter = (i: number) => part("subtitle").querySelector<HTMLElement>(`[data-i="${i}"]`)!;
const wordOf = (i: number) => letter(i).closest<HTMLElement>("[data-word]")!;

/** A line as the app draws it: a span per character, each word's characters in a span. */
function lineHtml(text: string) {
  let html = "";
  let word = "";
  [...text].forEach((c, i) => {
    const span = `<span data-i="${i}">${c}</span>`;
    if (c === " ") {
      if (word) html += `<span data-word>${word}</span>`;
      word = "";
      html += span;
    } else word += span;
  });
  return html + (word ? `<span data-word>${word}</span>` : "");
}
const animationsOf = (element: Element) => element.getAnimations({ subtree: true });
const centerX = (box: DOMRect) => box.left + box.width / 2;

/** The properties an animation changes. */
const changes = (a: Animation) =>
  new Set(
    (a.effect as KeyframeEffect)
      .getKeyframes()
      .flatMap((k) => Object.keys(k))
      .filter((key) => !["offset", "computedOffset", "easing", "composite"].includes(key)),
  );
const MOVING = ["transform", "top", "left", "strokeDashoffset"];
const moves = (a: Animation) => MOVING.some((p) => changes(a).has(p));

/** Every color an effect used: in the elements it drew, and in its animations. */
function colorsUsed(): string {
  const drawn = [...host.querySelectorAll("[data-effect] *")].map(
    (e) => `${(e as SVGElement).style.fill} ${(e as SVGElement).style.stroke}`,
  );
  const animated = animationsOf(host).map((a) =>
    JSON.stringify((a.effect as KeyframeEffect).getKeyframes()),
  );
  return [...drawn, ...animated].join(" ");
}

function reduceMotion(on: boolean) {
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query) => ({ matches: on && query.includes("reduce") }) as MediaQueryList,
  );
}

const style = document.createElement("style");
style.textContent = decorations;
document.head.append(style);

beforeEach(() => {
  host = document.createElement("div");
  host.dataset.part = "stage";
  host.innerHTML = `
    <div data-part="progress"><span data-clip="0"></span><span data-clip="1"></span></div>
    <div data-part="media" style="position: relative; height: 120px"></div>
    <p data-part="subtitle" data-line="0" style="display: inline-block; font-size: 24px; padding: 4px 12px">${lineHtml(shown)}</p>
    <div data-part="controls"></div>`;
  document.body.append(host);
  events = createGameEvents();
  reduceMotion(false);
  detach = attachEffects(events, host);
});

afterEach(() => {
  detach();
  host.remove();
  vi.restoreAllMocks();
});

describe("good moments: juice in the typo's color", () => {
  it("splats juice on the typo's word, which hops, and the stage glows", () => {
    // Each splat has a shape of its own. This is the middle one.
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    emit("catch", { level: 3, rare: false });
    const splat = part("subtitle").querySelector<SVGSVGElement>('[data-effect="splat"]')!;
    expect(splat).not.toBeNull();
    // Behind the words and ignoring the pointer.
    expect(splat.style.zIndex).toBe("-1");
    expect(splat.style.pointerEvents).toBe("none");
    // The juice covers the typo's word, and only about that much of the line.
    for (const a of splat.getAnimations({ subtree: true })) a.finish();
    const blob = splat.querySelector("path")!.getBoundingClientRect();
    const word = wordOf(25).getBoundingClientRect();
    expect(blob.left).toBeLessThan(word.left);
    expect(blob.right).toBeGreaterThan(word.right);
    expect(blob.width).toBeLessThan(part("subtitle").getBoundingClientRect().width / 2);
    expect(colorsUsed()).toContain("var(--th-level-3)");
    // The typo's word hops as one; the others stay put.
    expect(wordOf(25).getAnimations().some(moves)).toBe(true);
    expect(wordOf(3).getAnimations()).toHaveLength(0);
    // The stage's glow flares.
    expect(
      part("media")
        .getAnimations({ subtree: true })
        .some((a) => changes(a).has("filter")),
    ).toBe(true);
  });

  it("turns the words dark while the juice is behind them", () => {
    emit("catch", { level: 2, rare: false });
    const tint = wordOf(25)
      .getAnimations()
      .find((a) => changes(a).has("color"))!;
    expect(JSON.stringify((tint.effect as KeyframeEffect).getKeyframes())).toContain(
      "var(--th-on-level-2)",
    );
  });

  it("splats several fruits, with glints along the line, on a rare find", () => {
    emit("catch", { level: 5, rare: true });
    const fills = [...part("subtitle").querySelectorAll('[data-effect="splat"] path')].map(
      (p) => (p as SVGElement).style.fill,
    );
    expect(new Set(fills.filter(Boolean)).size).toBeGreaterThanOrEqual(3);
    const stars = [...part("subtitle").querySelectorAll('[data-effect="glints"] path')];
    const xs = stars.map((s) => centerX(s.getBoundingClientRect()));
    const box = part("subtitle").getBoundingClientRect();
    expect(Math.min(...xs)).toBeLessThan(box.left + box.width * 0.25);
    expect(Math.max(...xs)).toBeGreaterThan(box.left + box.width * 0.75);
  });

  it("pops a check mark over the fixed letters on a correct fix", () => {
    emit("fix", { correct: true });
    const mark = part("subtitle").querySelector('[data-effect="check"] circle')!;
    const end = letter(26).getBoundingClientRect().right;
    expect(centerX(mark.getBoundingClientRect())).toBeCloseTo(end, -1);
    emit("fix", { correct: false });
    expect(part("subtitle").querySelectorAll('[data-effect="check"]')).toHaveLength(1);
  });

  it("never uses the color for mistakes", () => {
    emit("catch", { level: 1, rare: true });
    emit("fix", { correct: true });
    expect(colorsUsed()).not.toMatch(/th-bad|#9fb2d8/i);
  });
});

describe("mistakes: cold slate, never fruit", () => {
  it("strikes through the wrong word, and shakes only that word", () => {
    emit("wrong-spot", { range: aunt });
    const strike = part("subtitle").querySelector('[data-effect="strike"]')!;
    const box = strike.querySelector("path")!.getBoundingClientRect();
    expect(box.left).toBeLessThan(letter(3).getBoundingClientRect().left + 2);
    expect(box.right).toBeGreaterThan(letter(6).getBoundingClientRect().right - 2);
    expect(wordOf(4).getAnimations().some(moves)).toBe(true);
    expect(wordOf(25).getAnimations()).toHaveLength(0);
  });

  it("aims at the words either side of a gap", () => {
    emit("wrong-spot", { range: { from: 7, to: 8 } });
    expect(wordOf(4).getAnimations().some(moves)).toBe(true);
    expect(wordOf(9).getAnimations().some(moves)).toBe(true);
    expect(wordOf(25).getAnimations()).toHaveLength(0);
  });

  it("shakes its head on a false alarm, and sags when it is too late", () => {
    emit("false-alarm");
    expect(part("subtitle").getAnimations().some(moves)).toBe(true);
    for (const a of animationsOf(host)) a.cancel();
    emit("too-late");
    expect(
      part("subtitle")
        .getAnimations()
        .some((a) => changes(a).has("filter")),
    ).toBe(true);
    // The missed typo is struck out.
    expect(part("subtitle").querySelector('[data-effect="strike"]')).not.toBeNull();
  });

  it("never uses a fruit color", () => {
    emit("wrong-spot", { range: aunt });
    emit("false-alarm");
    emit("too-late");
    emit("miss");
    expect(colorsUsed()).not.toMatch(/th-level|th-accent/);
  });
});

describe("modes with several lines", () => {
  // Rush and Hunt name a line by number; the plain line here is line 7.
  beforeEach(() => (part("subtitle").dataset.line = "7"));

  it("splats a hit on its numbered line, and strikes a wrong tap there", () => {
    events.emit("hit", { line: 7, range: { from: 25, to: 27 }, level: 3, rare: false });
    expect(part("subtitle").querySelector('[data-effect="splat"]')).not.toBeNull();
    events.emit("wrong-tap", { line: 7, range: aunt });
    events.emit("line-missed", { line: 7, ranges: [aunt] });
    expect(part("subtitle").querySelectorAll('[data-effect="strike"]').length).toBe(2);
    // A line that is not on screen is left alone.
    events.emit("hit", { line: 8, range: aunt, level: 3, rare: false });
    expect(part("subtitle").querySelectorAll('[data-effect="splat"]').length).toBe(1);
  });

  describe("in Last Word", () => {
    let blank: HTMLElement;
    const shine = () => part("subtitle").querySelector<SVGElement>('[data-effect="shine"]');
    const glyphs = () => [...blank.querySelectorAll<HTMLElement>("[data-tone]")];
    beforeEach(() => {
      blank = document.createElement("button");
      blank.dataset.blank = "0";
      blank.dataset.tone = "4";
      blank.innerHTML = `<span data-tone="3">㗎</span><span data-tone="4">嗱</span>`;
      part("subtitle").append(blank);
    });

    it("lights a named sign character by character, in its tone's color", () => {
      events.emit("named", { line: 7, blank: 0, first: true });
      expect(shine()!.style.pointerEvents).toBe("none");
      expect(colorsUsed()).toContain("--th-tone-4");
      // Particles have no difficulty, so no fruit and no juice.
      expect(colorsUsed()).not.toMatch(/th-level/);
      expect(part("subtitle").querySelector('[data-effect="splat"]')).toBeNull();
      const lights = glyphs().map((g) => g.getAnimations()[0]!);
      const timing = lights.map((a) => a.effect!.getComputedTiming());
      expect(timing[1]!.delay).toBeGreaterThan(timing[0]!.delay!);
      for (const { endTime } of timing) expect(endTime).toBeLessThanOrEqual(MOTION);
      // It dips once on the way up, and never flashes.
      for (const light of lights) {
        const levels = (light.effect as KeyframeEffect)
          .getKeyframes()
          .map((k) => Number(k.opacity));
        const dips = levels.filter((o, i) => i && o < levels[i - 1]!);
        expect(dips).toHaveLength(1);
      }
    });

    it("lights one named later without the glow, and dims a wrong one", () => {
      events.emit("named", { line: 7, blank: 0, first: false });
      expect(shine()).toBeNull();
      events.emit("misheard", { line: 7, blank: 0 });
      expect(blank.getAnimations().some((a) => changes(a).has("opacity"))).toBe(true);
      expect(colorsUsed()).not.toMatch(/th-level/);
    });

    it("settles only what was just picked", () => {
      events.emit("picked", { line: 7, blank: 0, contours: [[2, 1]] });
      expect(glyphs().map((g) => g.getAnimations().length)).toEqual([0, 1]);
      expect(shine()).toBeNull();
    });

    it("moves nothing with reduced motion", () => {
      reduceMotion(true);
      events.emit("picked", { line: 7, blank: 0, contours: [[2, 1]] });
      events.emit("named", { line: 7, blank: 0, first: true });
      events.emit("misheard", { line: 7, blank: 0 });
      expect(animationsOf(host).filter(moves)).toEqual([]);
      expect(shine()).not.toBeNull();
    });
  });

  it("throws embers at the spike, keeps a few while hot, and stops at the end", () => {
    events.emit("stage", { stage: 4, of: 5, spike: true, hot: true });
    expect(host.querySelector('canvas[data-effect="embers"]')).not.toBeNull();
    events.emit("run-end", {});
    detach();
    expect(host.querySelector("canvas")).toBeNull();
  });

  it("throws no embers with reduced motion", () => {
    reduceMotion(true);
    events.emit("stage", { stage: 4, of: 5, spike: true, hot: true });
    expect(host.querySelector("canvas")).toBeNull();
  });
});

describe("marks the app asks for", () => {
  it("puts a found word on a splotch of juice, and leaves a missed word dry", () => {
    document.documentElement.dataset.level = "4";
    wordOf(25).dataset.mark = "found";
    wordOf(3).dataset.mark = "missed";
    const juice = getComputedStyle(wordOf(25), "::before");
    expect(juice.maskImage).toContain("data:image/svg+xml");
    expect(juice.backgroundColor).not.toBe("rgba(0, 0, 0, 0)");
    expect(getComputedStyle(wordOf(3)).textDecorationStyle).toBe("wavy");
    delete document.documentElement.dataset.level;
  });
});

describe("sound", () => {
  it("plays only while sound is on", () => {
    const tones = vi.spyOn(AudioContext.prototype, "createOscillator");
    document.documentElement.dataset.sound = "off";
    emit("catch", { level: 1, rare: false });
    events.emit("page-clear", { page: 1 });
    expect(tones).not.toHaveBeenCalled();
    delete document.documentElement.dataset.sound;
    emit("catch", { level: 1, rare: false });
    expect(tones).toHaveBeenCalled();
  });
});

describe("Proof: a segment's marks, judged one after another", () => {
  type Answer = GameEventMap["answer"];
  const right = { line: 0, range: { from: 25, to: 27 }, outcome: "caught" } as const;
  const gone = { line: 0, range: { from: 12, to: 12 }, outcome: "missed" } as const;
  const answer = (event: Partial<Answer>) =>
    events.emit("answer", { level: 3, typos: [], wrong: [], perfect: false, points: 0, ...event });
  const later = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  const drawn = (name: string) => host.querySelectorAll(`[data-effect="${name}"]`).length;

  it("sprays juice from what was right, and shakes what was wrong", async () => {
    answer({ typos: [right, gone], wrong: [{ line: 0, range: aunt }] });
    await vi.waitFor(() => expect(drawn("spray")).toBe(1));
    const spray = host.querySelector('[data-effect="spray"]')!;
    for (const a of spray.getAnimations({ subtree: true })) a.finish();
    const word = wordOf(25).getBoundingClientRect();
    const drops = spray.querySelector("circle")!.getBoundingClientRect();
    expect(Math.abs(drops.left - centerX(word))).toBeLessThan(120);
    expect(colorsUsed()).toContain("var(--th-level-");
    // The wrong one comes after both typos.
    expect(wordOf(3).getAnimations()).toHaveLength(0);
    await vi.waitFor(() => expect(wordOf(3).getAnimations().some(moves)).toBe(true));
    expect(drawn("wave")).toBe(0);
  });

  it("draws at a gap, even at the ends of a line", async () => {
    const ends = [0, shown.length].map((at) => ({ ...right, range: { from: at, to: at } }));
    answer({ typos: ends });
    await vi.waitFor(() => expect(drawn("spray")).toBe(2));
  });

  it("plays a note, and draws nothing, when a fruit reaches its place", () => {
    const before = colorsUsed();
    events.emit("fruit", { level: 4 });
    expect(colorsUsed()).toBe(before);
  });

  it("sends a wave through a perfect segment, in good time", async () => {
    answer({ typos: [right], perfect: true });
    await vi.waitFor(() => expect(drawn("wave")).toBe(1));
    expect(drawn("glints")).toBe(1);
    for (const i of [0, 3, 25]) expect(wordOf(i).getAnimations().some(moves)).toBe(true);
    for (const a of animationsOf(host)) {
      const end = Number((a.effect as KeyframeEffect).getComputedTiming().endTime);
      expect(end, [...changes(a)].join()).toBeLessThanOrEqual(moves(a) ? MOTION : LINGER);
    }
  });

  it("moves nothing with reduced motion, but still shows what happened", async () => {
    reduceMotion(true);
    answer({ typos: [right], perfect: true });
    await vi.waitFor(() => expect(drawn("wave")).toBe(1));
    expect(drawn("spray")).toBe(1);
    for (const a of animationsOf(host)) expect(moves(a), [...changes(a)].join()).toBe(false);
  });

  it("shows nothing more once detached", async () => {
    answer({ typos: [right, right, right], perfect: true });
    detach();
    await later(500);
    expect(host.querySelector("[data-effect]")).toBeNull();
  });
});

describe("timing and manners", () => {
  it("stops moving within 400 ms, and fades within 900 ms", () => {
    emit("catch", { level: 1, rare: true });
    emit("fix", { correct: true });
    emit("wrong-spot", { range: aunt });
    emit("false-alarm");
    emit("too-late");
    emit("nothing-chosen");
    emit("stop");
    emit("miss");
    emit("clip-end", { clip: 0 });
    events.emit("stage", { stage: 4, of: 5, spike: true, hot: false });
    events.emit("page-clear", { page: 1 });
    const all = animationsOf(host);
    expect(all.length).toBeGreaterThan(20);
    for (const a of all) {
      const end = Number((a.effect as KeyframeEffect).getComputedTiming().endTime);
      expect(end, [...changes(a)].join()).toBeLessThanOrEqual(moves(a) ? MOTION : LINGER);
    }
  });

  it("moves nothing with reduced motion, but still shows the juice", () => {
    reduceMotion(true);
    emit("catch", { level: 2, rare: true });
    emit("fix", { correct: true });
    emit("wrong-spot", { range: aunt });
    emit("false-alarm");
    emit("too-late");
    emit("nothing-chosen");
    emit("clip-end", { clip: 0 });
    expect(part("subtitle").querySelector('[data-effect="splat"]')).not.toBeNull();
    for (const a of animationsOf(host)) expect(moves(a), [...changes(a)].join()).toBe(false);
  });

  it("clears its drawings once they fade", async () => {
    emit("catch", { level: 4, rare: true });
    emit("wrong-spot", { range: aunt });
    await Promise.all(animationsOf(host).map((a) => a.finished));
    await new Promise((resolve) => setTimeout(resolve));
    expect(host.querySelector("[data-effect]")).toBeNull();
  });

  it("stops drawing, and clears what it drew, once detached", () => {
    emit("catch", { level: 4, rare: false });
    detach();
    expect(host.querySelector("[data-effect]")).toBeNull();
    expect(animationsOf(host)).toHaveLength(0);
    emit("catch", { level: 4, rare: false });
    emit("miss");
    expect(animationsOf(host)).toHaveLength(0);
  });
});
