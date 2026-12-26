// The way to the street at night and back, with real animations in Chromium.
import type { SceneTrip } from "@typo-hero/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { decorations } from "../src/style";
import { tokenCss } from "../src/tokens";
import { enterScene, leaveScene } from "../src/trip";

const trip: SceneTrip = {
  scene: "last-word",
  name: "Last Word",
  sights: [..."啦𠸎喇嗱哩嚹"].map((text, i) => ({ text, tone: i + 1 })),
  lang: "yue-Hant-HK",
};
const night = () => document.querySelector<HTMLElement>('[data-trip="night"]');
const sheet = document.createElement("style");
sheet.textContent = `${tokenCss()}\n${decorations}`;

const reduceMotion = (on: boolean) =>
  vi
    .spyOn(window, "matchMedia")
    .mockImplementation((query) => ({ matches: on && query.includes("reduce") }) as MediaQueryList);

beforeEach(() => {
  document.head.append(sheet);
  document.documentElement.dataset.sound = "off";
});
afterEach(() => {
  vi.restoreAllMocks();
  sheet.remove();
  delete document.documentElement.dataset.sound;
  night()?.remove();
});

describe("the way to the street", () => {
  it("covers the page before it changes, and arrives within three seconds", async () => {
    const start = performance.now();
    const seen: number[] = [];
    await enterScene(document.body, trip, () => {
      seen.push(performance.now() - start);
      expect(Number(getComputedStyle(night()!).opacity)).toBeGreaterThan(0.98);
      expect(night()!.getBoundingClientRect().width).toBe(innerWidth);
      // Every particle hangs on the way, in its tone's color, and the place has its name.
      const signs = [...night()!.querySelectorAll<HTMLElement>('[data-trip="sign"]')];
      expect(signs.map((s) => s.textContent)).toEqual(trip.sights.map((s) => s.text));
      expect(signs.map((s) => s.dataset.tone)).toEqual(["1", "2", "3", "4", "5", "6"]);
      expect(night()!.querySelector('[data-trip="name"]')!.textContent).toBe("Last Word");
      expect(night()!.getAttribute("aria-hidden")).toBe("true");
    });
    expect(seen).toHaveLength(1);
    expect(seen[0]).toBeLessThan(900);
    expect(performance.now() - start).toBeLessThan(3400);
    expect(night()).toBeNull();
  });

  it("is cut short by a tap or a key, which goes no further", async () => {
    for (const skip of [
      () => night()!.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })),
      () =>
        document.body.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }),
        ),
    ]) {
      const heard = vi.fn();
      window.addEventListener("keydown", heard);
      const change = vi.fn();
      const start = performance.now();
      const going = enterScene(document.body, trip, change);
      skip();
      await going;
      window.removeEventListener("keydown", heard);
      expect(performance.now() - start).toBeLessThan(1300);
      expect(change).toHaveBeenCalledTimes(1);
      expect(heard).not.toHaveBeenCalled();
      expect(night()).toBeNull();
    }
  });

  it("only fades with reduced motion, and shows where it leads", async () => {
    reduceMotion(true);
    const change = vi.fn(() => {
      expect(night()!.querySelector('[data-trip="sign"]')).toBeNull();
      expect(night()!.textContent).toBe("Last Word");
      const moving = document
        .getAnimations()
        .flatMap((a) => (a.effect as KeyframeEffect).getKeyframes())
        .filter((k) => "transform" in k);
      expect(moving).toEqual([]);
    });
    await enterScene(document.body, trip, change);
    expect(change).toHaveBeenCalledTimes(1);
  });

  it("clears away when the change fails", async () => {
    await expect(
      enterScene(document.body, trip, () => {
        throw new Error("no game");
      }),
    ).rejects.toThrow("no game");
    expect(night()).toBeNull();
  });

  it("covers the page fully even when the device draws too slowly to finish the fade", async () => {
    const animate = Element.prototype.animate;
    vi.spyOn(Element.prototype, "animate").mockImplementation(function (this: Element, ...args) {
      const stuck = animate.apply(this, args);
      stuck.pause();
      return stuck;
    });
    const covered: string[] = [];
    const look = () => covered.push(getComputedStyle(night()!).opacity);
    await enterScene(document.body, trip, look);
    await leaveScene(document.body, "last-word", look);
    expect(covered).toEqual(["1", "1"]);
    expect(night()).toBeNull();
  });

  it("is quick on the way back", async () => {
    const start = performance.now();
    const change = vi.fn();
    await leaveScene(document.body, "last-word", change);
    expect(change).toHaveBeenCalledTimes(1);
    expect(performance.now() - start).toBeLessThan(1000);
    expect(night()).toBeNull();
  });
});

describe("a gate to the street", () => {
  it("lights, and dusk falls on the rest of the page, once it is pressed", () => {
    document.documentElement.dataset.theme = "plain";
    const page = document.createElement("main");
    page.dataset.part = "screen";
    page.innerHTML = `<button data-part="gate" data-to="last-word">Go</button>`;
    document.body.append(page);
    const gate = page.querySelector("button")!;
    const dusk = () => getComputedStyle(page, "::after");
    expect(dusk().opacity).toBe("0");
    expect(dusk().pointerEvents).toBe("none");
    expect(getComputedStyle(gate).textShadow).toBe("none");
    gate.dataset.going = "true";
    for (const a of document.getAnimations()) a.finish();
    expect(Number(dusk().opacity)).toBeGreaterThan(0.5);
    expect(getComputedStyle(gate).textShadow).not.toBe("none");
    page.remove();
    delete document.documentElement.dataset.theme;
  });
});
