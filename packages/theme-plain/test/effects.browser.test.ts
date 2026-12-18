// These tests run in Chromium (Vitest browser mode), because they draw real animations.
import { createGameEvents, type GameEventMap, type GameEvents } from "@typo-hero/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { attachEffects, LONGEST } from "../src/effects";

let host: HTMLElement;
let events: GameEvents;
let detach: () => void;

// The tests check what is drawn, not the details the game fills in.
const emit = <K extends keyof GameEventMap>(name: K, event: Partial<GameEventMap[K]> = {}) =>
  events.emit(name, event as GameEventMap[K]);

const part = (name: string) => host.querySelector<HTMLElement>(`[data-part="${name}"]`)!;
const animationsOf = (element: Element) => element.getAnimations({ subtree: true });
const transforms = (element: Element) =>
  element
    .getAnimations()
    .filter((a) => (a.effect as KeyframeEffect).getKeyframes().some((k) => "transform" in k));

function reduceMotion(on: boolean) {
  vi.spyOn(window, "matchMedia").mockImplementation(
    (query) => ({ matches: on && query.includes("reduce") }) as MediaQueryList,
  );
}

beforeEach(() => {
  host = document.createElement("div");
  host.dataset.part = "stage";
  host.innerHTML = `
    <div data-part="progress"><span data-clip="0"></span><span data-clip="1"></span></div>
    <div data-part="media" style="height: 120px"></div>
    <p data-part="subtitle" style="width: 300px">${[..."Thier house"]
      .map((c, i) => `<span data-i="${i}">${c}</span>`)
      .join("")}</p>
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

describe("the Plain theme's feedback", () => {
  it("bursts in the level's color on a catch, then tidies up", async () => {
    emit("catch", { level: 3, rare: false });
    const layer = host.querySelector<HTMLElement>('[data-effect="burst"]')!;
    expect(layer).not.toBeNull();
    expect(layer.style.pointerEvents).toBe("none");
    expect(layer.getAttribute("aria-hidden")).toBe("true");
    const bits = [...layer.children] as HTMLElement[];
    expect(bits).toHaveLength(12);
    expect(new Set(bits.map((b) => b.style.background))).toEqual(new Set(["var(--th-level-3)"]));
    expect(transforms(part("subtitle"))).toHaveLength(1);

    await Promise.all(animationsOf(host).map((a) => a.finished));
    await Promise.resolve();
    expect(host.querySelector('[data-effect="burst"]')).toBeNull();
  });

  it("bursts in every fruit's color on a rare find", () => {
    emit("catch", { level: 5, rare: true });
    const bits = [...host.querySelector('[data-effect="burst"]')!.children] as HTMLElement[];
    expect(bits).toHaveLength(24);
    expect(new Set(bits.map((b) => b.style.background)).size).toBe(5);
  });

  it("shakes the line on each kind of mistake", () => {
    for (const name of ["wrong-spot", "false-alarm", "too-late"] as const) {
      emit(name);
      expect(transforms(part("subtitle")).length, name).toBeGreaterThan(0);
      for (const a of part("subtitle").getAnimations()) a.cancel();
    }
  });

  it("marks a correct fix, a stop, a miss and the end of a clip", () => {
    emit("fix", { correct: true });
    expect(animationsOf(part("subtitle"))).toHaveLength(1);
    emit("fix", { correct: false });
    expect(animationsOf(part("subtitle"))).toHaveLength(1);

    emit("stop");
    emit("miss");
    expect(animationsOf(part("media"))).toHaveLength(2);

    emit("clip-end", { clip: 1 });
    expect(host.querySelector('[data-clip="1"]')!.getAnimations()).toHaveLength(1);
    expect(host.querySelector('[data-clip="0"]')!.getAnimations()).toHaveLength(0);
  });

  it("never lasts longer than 400 ms", () => {
    emit("catch", { level: 1, rare: true });
    emit("fix", { correct: true });
    emit("wrong-spot");
    emit("nothing-chosen");
    emit("stop");
    emit("miss");
    emit("clip-end", { clip: 0 });
    const all = animationsOf(host);
    expect(all.length).toBeGreaterThan(20);
    for (const a of all) {
      const timing = (a.effect as KeyframeEffect).getComputedTiming();
      expect(Number(timing.endTime)).toBeLessThanOrEqual(LONGEST);
    }
  });

  it("moves nothing with reduced motion, but still shows color", () => {
    reduceMotion(true);
    emit("catch", { level: 2, rare: true });
    emit("wrong-spot");
    emit("nothing-chosen");
    emit("clip-end", { clip: 0 });
    expect(host.querySelector('[data-effect="burst"]')).toBeNull();
    for (const a of animationsOf(host))
      for (const k of (a.effect as KeyframeEffect).getKeyframes())
        expect(k, "a moving keyframe").not.toHaveProperty("transform");
    expect(animationsOf(part("subtitle")).length).toBe(2); // the two rings
  });

  it("stops drawing, and clears what it drew, once detached", () => {
    emit("catch", { level: 4, rare: false });
    detach();
    expect(host.querySelector('[data-effect="burst"]')).toBeNull();
    expect(animationsOf(host)).toHaveLength(0);
    emit("catch", { level: 4, rare: false });
    emit("miss");
    expect(animationsOf(host)).toHaveLength(0);
  });
});
